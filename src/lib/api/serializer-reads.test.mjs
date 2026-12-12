// The body contract of a handler without validated_request (serializer-reads.mjs, ruling 105 item 7).
// Fixtures are shaped like the eight pages that had none at 271c50d42.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savesWhole, serializerFor, unvalidatedBodyContract, writableFields } from './serializer-reads.mjs';
import { unreadFields } from './field-facts.mjs';

const SERIALIZERS = `from rest_framework import serializers


class QueueSerializer(serializers.ModelSerializer):
    label_ids = serializers.ListField(child=serializers.UUIDField(), write_only=True, required=False)
    viewer_role = serializers.SerializerMethodField()
    deleted = serializers.BooleanField(read_only=True)

    class Meta:
        model = Queue
        fields = [
            "id",
            "name",
            "label_ids",
            "viewer_role",
            "deleted",
            "organization",
        ]
        read_only_fields = ["id", "organization"]

    def create(self, validated_data):
        label_ids = validated_data.pop("label_ids", [])
        queue = Queue(**validated_data)
        return queue


class DropSerializer(serializers.ModelSerializer):
    class Meta:
        model = Queue
        fields = ["name", "notes"]

    def create(self, validated_data):
        return Queue.objects.create(name=validated_data["name"])


class AllSerializer(serializers.ModelSerializer):
    class Meta:
        model = Queue
        fields = "__all__"
`;
const VIEWS = `from x.serializers import QueueSerializer, DropSerializer, AllSerializer


class QueueViewSet(ModelViewSet):
    serializer_class = QueueSerializer

    def get_serializer_class(self):
        if self.action == "partial_update":
            return DropSerializer
        return QueueSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("requires_review"):
            pass
        self.perform_create(serializer)
        return Response(serializer.data)

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def check_exists(self, request, *args, **kwargs):
        name = request.data.get("project_name")
        tags = request.data.get("eval_tags")
        if "mapping" in request.data:
            pass
        return Response({})

    def leaks(self, request):
        helper(request.data)
        return Response({})


class AllView(ModelViewSet):
    serializer_class = AllSerializer
`;
const files = { 'futureagi/x/views.py': VIEWS, 'futureagi/x/serializers.py': SERIALIZERS, 'futureagi/x/__init__.py': '' };
const readFile = (p) => { if (!(p in files)) throw new Error(`no ${p}`); return files[p]; };
const view = (symbol, handler) => ({ file: 'futureagi/x/views.py', symbol, handler });

test('writable fields: Meta.fields less read-only ones; __all__ claims nothing', () => {
  const src = SERIALIZERS.slice(SERIALIZERS.indexOf('class QueueSerializer'), SERIALIZERS.indexOf('class DropSerializer'));
  assert.deepEqual(writableFields(src), ['name', 'label_ids']);
  assert.equal(writableFields(SERIALIZERS.slice(SERIALIZERS.indexOf('class AllSerializer'))), null);
  assert.equal(savesWhole(src, 'create'), true, '**validated_data');
  assert.equal(savesWhole(SERIALIZERS.slice(SERIALIZERS.indexOf('class DropSerializer'), SERIALIZERS.indexOf('class AllSerializer')), 'create'), null, 'a create that picks keys: not followed');
  assert.equal(serializerFor(VIEWS.slice(VIEWS.indexOf('class QueueViewSet')), 'partial_update'), 'DropSerializer');
  assert.equal(serializerFor(VIEWS.slice(VIEWS.indexOf('class QueueViewSet')), 'create'), 'QueueSerializer');
});

test('the contract: named reads, and every writable field of a serializer saved whole', () => {
  assert.deepEqual(unvalidatedBodyContract(readFile, view('QueueViewSet.create', 'create')), { complete: true, reads: ['label_ids', 'name', 'requires_review'], serializer: 'QueueSerializer' });
  assert.deepEqual(unvalidatedBodyContract(readFile, view('QueueViewSet.check_exists', 'check_exists')), { complete: true, reads: ['eval_tags', 'mapping', 'project_name'] });
  assert.equal(unvalidatedBodyContract(readFile, view('QueueViewSet.leaks', 'leaks')), null, 'the body handed to a helper: nothing claimed');
  // DRF's partial_update with DropSerializer: its own create picks keys, but update is ModelSerializer's,
  // which sets every validated field.
  assert.deepEqual(unvalidatedBodyContract(readFile, view('QueueViewSet', 'partial_update')), { complete: true, reads: ['name', 'notes'], serializer: 'DropSerializer' });
  assert.equal(unvalidatedBodyContract(readFile, view('AllView', 'create')), null, '__all__: the fields are the model\'s, not read here');
  // The never-read check then runs: a documented field outside the contract is unread.
  const contract = unvalidatedBodyContract(readFile, view('QueueViewSet.check_exists', 'check_exists'));
  assert.deepEqual([...unreadFields([{ path: 'project_name' }, { path: 'project_type' }], contract)], ['project_type']);
});
