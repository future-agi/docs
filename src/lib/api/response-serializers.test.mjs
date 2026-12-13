// Response serializer facts (response-serializers.mjs): the keys a serializer never sends (write_only)
// or sends only sometimes (conditional), read from its source, and what the gate does with them.
// Launch review (DOCS-API-SWEEP verify after ruling 105, 2026-10-23, finding 1, P2): six generated
// "Holds:" sentences listed write-only keys (PersonaSerializer, AnnotationQueueSerializer) and
// counts only an annotated queryset sets (AnnotationQueueSerializer, AnnotationsLabelsSerializer).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classResolver } from './python-calls.mjs';
import {
  applyResponseFacts, contractsWithResponseFacts, diffResponseSerializers, modelAttributes, resolveResponseSerializers, serializerResponseFacts,
} from './response-serializers.mjs';
import { wrapperOf, holdsSentence, maybeSentence } from './response-holds.mjs';
import { compareShape, comparePage } from './contract-compare.mjs';
import { committed, edited, pageSource } from './page-fixture.mjs';

const FILES = {
  'futureagi/core/__init__.py': '',
  'futureagi/core/base_model.py': [
    'from django.db import models',
    '',
    'class BaseModel(models.Model):',
    '    created_at = models.DateTimeField(auto_now_add=True)',
    '    deleted = models.BooleanField(default=False)',
    '',
    '    class Meta:',
    '        abstract = True',
    '',
  ].join('\n'),
  'futureagi/core/models.py': [
    'from core.base_model import BaseModel',
    'from django.db import models',
    '',
    'class Queue(BaseModel):',
    '    name = models.CharField(max_length=255)',
    '    project = models.ForeignKey("Project", null=True, on_delete=models.CASCADE)',
    '',
    '    @property',
    '    def display_name(self):',
    '        return self.name',
    '',
  ].join('\n'),
  'futureagi/core/serializers.py': [
    'from rest_framework import serializers',
    'from core.models import Queue',
    '',
    'class QueueLabelNestedSerializer(serializers.Serializer):',
    '    id = serializers.UUIDField()',
    '    secret = serializers.CharField(write_only=True)',
    '',
    'class QueueSerializer(serializers.ModelSerializer):',
    '    label_ids = serializers.ListField(child=serializers.UUIDField(), write_only=True, required=True)',
    '    labels = QueueLabelNestedSerializer(source="queue_labels", many=True, read_only=True)',
    '    label_count = serializers.IntegerField(read_only=True, required=False)',
    '    item_total = serializers.IntegerField(read_only=True)',
    '    display_name = serializers.CharField(read_only=True)',
    '    deleted = serializers.BooleanField(read_only=True, required=False)',
    '    owner_name = serializers.CharField(source="created_by.name", read_only=True, default=None, allow_null=True)',
    '    viewer_role = serializers.SerializerMethodField()',
    '    project = serializers.PrimaryKeyRelatedField(queryset=None, required=False)',
    '',
    '    class Meta:',
    '        model = Queue',
    '        fields = ["id", "name", "project", "labels", "label_ids", "label_count", "item_total", "display_name", "deleted", "owner_name", "viewer_role", "created_at", "token"]',
    '        extra_kwargs = {"token": {"write_only": True}}',
    '',
    'class QueueUsageResultSerializer(serializers.Serializer):',
    '    queue_id = serializers.UUIDField()',
    '    stats = serializers.JSONField(required=False)',
    '    error = serializers.CharField(required=False, allow_null=True)',
    '    status = serializers.BooleanField(default=True)',
    '',
    'class QueueCustomSerializer(serializers.Serializer):',
    '    hidden = serializers.CharField(write_only=True)',
    '',
    '    def to_representation(self, instance):',
    '        return {"hidden": instance.hidden}',
    '',
  ].join('\n'),
  'futureagi/core/views.py': [
    'from core.serializers import QueueSerializer, QueueUsageResultSerializer, QueueCustomSerializer',
    '',
    'class QueueViewSet:',
    '    serializer_class = QueueSerializer',
    '',
  ].join('\n'),
};
const readFile = (p) => { if (!(p in FILES)) throw new Error(`no ${p}`); return FILES[p]; };
const resolveClass = classResolver(readFile);
const found = (name) => resolveClass(name, 'futureagi/core/views.py', FILES['futureagi/core/views.py']);

test('a ModelSerializer: write-only fields never sent; read-only values the model does not hold are conditional', () => {
  const f = serializerResponseFacts(found('QueueSerializer'), resolveClass);
  assert.deepEqual(f.writeOnly, ['label_ids', 'token']);
  // label_count: annotated only (explicit required=False, no model field). item_total lacks the marker
  // (a documenting serializer declares computed keys so), deleted is marked but a field of the backend
  // base, display_name a model property, owner_name has a default, viewer_role is a method field,
  // labels a nested serializer and project a writable relation: all sent.
  assert.deepEqual(f.conditional, ['label_count']);
  const attrs = modelAttributes(resolveClass('Queue', 'futureagi/core/serializers.py', FILES['futureagi/core/serializers.py']), resolveClass);
  for (const a of ['name', 'project', 'project_id', 'display_name', 'created_at', 'deleted', 'id']) assert.ok(attrs.has(a), a);
});

// Fix round 2 after ruling 105 (verify finding 1, P2): on a plain (documenting) Serializer required=False
// only sets the schema's required list; reading it as "may be missing" dropped keys handlers always send.
test('a plain Serializer: an explicit required=False key is marked for a decision, not made conditional', () => {
  assert.deepEqual(serializerResponseFacts(found('QueueUsageResultSerializer'), resolveClass), { writeOnly: [], conditional: [], marked: ['stats', 'error'] });
  assert.deepEqual(serializerResponseFacts(found('QueueCustomSerializer'), resolveClass), { writeOnly: [], conditional: [], ownRepresentation: true }, 'a to_representation of its own: no facts');
});

const obj = (ref, keys, extra = {}) => ({ kind: 'object', ref, props: Object.fromEntries(keys.map((k) => [k, extra[k] || { kind: 'string' }])), required: [] });
const queueShape = () => obj('Queue', ['id', 'name', 'project', 'labels', 'label_ids', 'label_count', 'item_total', 'display_name', 'deleted', 'owner_name', 'viewer_role', 'created_at', 'token'], { labels: { kind: 'array', items: obj('QueueLabelNested', ['id', 'secret']) } });

test('resolved from the view file, nested definitions from their parent serializer; the facts drive Holds', () => {
  const root = { kind: 'object', props: { status: { kind: 'boolean' }, result: queueShape() } };
  const r = resolveResponseSerializers([{ rel: 'src/pages/docs/api/q.mdx', shape: root, viewFile: 'futureagi/core/views.py' }], readFile);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.entries.Queue, { serializer: 'QueueSerializer', file: 'futureagi/core/serializers.py', writeOnly: ['label_ids', 'token'], conditional: ['label_count'], pages: ['src/pages/docs/api/q.mdx'] });
  assert.deepEqual(r.entries.QueueLabelNested, { serializer: 'QueueLabelNestedSerializer', file: 'futureagi/core/serializers.py', writeOnly: ['secret'], conditional: [], pages: ['src/pages/docs/api/q.mdx'] });
  const applied = applyResponseFacts(root, r.entries);
  const result = applied.props.result;
  // Ruling 138: every child is listed; the annotated (conditional) one is flagged, not dropped.
  assert.equal(holdsSentence(wrapperOf(result)), 'Holds: `id`, `name`, `project`, `labels`, `label_count`, `item_total`, `display_name`, `deleted`, `owner_name`, `viewer_role`, `created_at`');
  assert.equal(maybeSentence(wrapperOf(result)), '`label_count` may be absent or null');
  assert.equal(holdsSentence(wrapperOf(result.props.labels)), 'Each item holds: `id`');
  assert.equal(maybeSentence(wrapperOf(result.props.labels)), null);
  // A write-only key is no field of the response: an example or a Response section field with it fails.
  assert.match(compareShape({ id: 'x', label_ids: [] }, result).join(), /label_ids: not a field of the backend's response/);
  assert.deepEqual(compareShape({ id: 'x', label_count: '3' }, result), [], 'a conditional key may stand in an example');
  const page = { status: 200, example: { present: false }, bodies: [], query: [], sections: [{ status: null, fields: [{ path: 'result', name: 'result', type: 'object' }, { path: 'result.token', name: 'token', type: 'string' }] }] };
  const op = { method: 'GET', path: '/q/', query: new Map(), responses: new Map([[200, applied]]) };
  assert.match(comparePage(page, op).join(), /lists result\.token, which the backend's response does not have/);
  // An unresolvable definition is a problem, not a silent pass.
  const none = resolveResponseSerializers([{ rel: 'src/pages/docs/api/n.mdx', shape: obj('Nowhere', ['a']), viewFile: 'futureagi/core/views.py' }], readFile);
  assert.match(none.problems.join(), /the response definition Nowhere names no serializer class/);
});

test('the facts reach response shapes only; a fresh resolution that differs from the committed one is reported', () => {
  const contracts = new Map([['GET /q/', { method: 'GET', path: '/q/', query: new Map(), responses: new Map([[200, queueShape()]]) }]]);
  const lookup = () => queueShape();
  const facts = { Queue: { writeOnly: ['token'], conditional: ['label_count'] } };
  const out = contractsWithResponseFacts(contracts, lookup, facts);
  assert.ok(!('token' in out.contracts.get('GET /q/').responses.get(200).props));
  assert.ok(!('token' in out.lookup('Queue').props));
  assert.ok('token' in lookup('Queue').props, 'the declared lookup, which request bodies read, keeps it');
  assert.deepEqual(out.contracts.get('GET /q/').responses.get(200).optional, ['label_count']);
  assert.match(diffResponseSerializers({ Queue: { writeOnly: [] } }, { Queue: { writeOnly: ['token'] } }).join(), /responseSerializers Queue is .* the backend now resolves/);
  assert.match(diffResponseSerializers({ Gone: {} }, {}).join(), /responseSerializers Gone is behind no page's response now/);
});

// The verdict's pages, offline, with the committed facts: the old generated text fails, the new passes.
// Ruling 138: an annotated key (only an annotated queryset sets it) is listed and flagged, so the
// lists that dropped it, and the ones that list it without the flag, fail too.
test('the six verdict pages: write-only keys stay out; annotated keys are listed and flagged', () => {
  const counts = '`label_count`, `annotator_count`, `item_count` and `completed_count` may be absent or null.';
  const usage = '`trace_annotations_count` and `annotation_count` may be absent or null.';
  const cases = [
    ['personas/createpersona.mdx', '`updated_at`, `simulation_type`', '`updated_at`, `profession`, `language`, `custom_properties`, `simulation_type`'],
    ['personas/updatepersona.mdx', '`updated_at`, `simulation_type`', '`updated_at`, `profession`, `language`, `custom_properties`, `simulation_type`'],
    ['personas/duplicatepersona.mdx', '`updated_at`, `simulation_type`', '`updated_at`, `profession`, `language`, `custom_properties`, `simulation_type`'],
    ['annotations/queues/update-status.mdx', '`annotators`, `label_count`', '`annotators`, `label_ids`, `annotator_ids`, `annotator_roles`, `label_count`'],
    ['annotations/queues/update-status.mdx', '`annotators`, `label_count`, `annotator_count`, `item_count`, `completed_count`, `created_by`', '`annotators`, `created_by`'],
    ['annotations/labels/create-label.mdx', '`created_at`, `trace_annotations_count`, `annotation_count`, `archived`', '`created_at`, `archived`'],
    ['annotations/labels/restore-label.mdx', '`created_at`, `trace_annotations_count`, `annotation_count`, `archived`', '`created_at`, `archived`'],
    ['annotations/queues/update-status.mdx', ` ${counts}`, ''],
    ['annotations/labels/create-label.mdx', ` ${usage}`, ''],
  ];
  for (const [rel, now, old] of cases) {
    assert.equal(committed(rel), '', rel);
    assert.ok(pageSource(rel).includes(now), rel);
    assert.match(edited(rel, now, old), /generator renders "(?:Holds: |`)/, rel);
  }
  // list-items showed the write-only source_id in its example.
  assert.match(edited('annotations/items/list-items.mdx', '"source_type": "trace",', '"source_type": "trace",\n        "source_id": "550e8400-e29b-41d4-a716-446655440001",'), /results\[0\]\.source_id: not a field of the backend's response/);
});
