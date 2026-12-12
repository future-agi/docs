// Citation scope across files (cite-scope.mjs with cite-reach.mjs). Launch review (DOCS-API-SWEEP verify
// after ruling 105, 2026-10-23, P3): updatepersona's "Requires `language` when `true`" cited
// PersonaCreateSerializer.validate, which the update handler never runs, and passed because a citation
// outside the view file was always in scope; bulk-create-scores span_notes also cited a line of
// another action beside an in-reach one, and passed because one citation in reach was enough.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCiteScope, citeScopeDetails } from './cite-scope.mjs';
import { normaliseSentence, sentenceHash } from './page-text.mjs';

const FILES = {
  'futureagi/tfc/__init__.py': '',
  'futureagi/tfc/settings/settings.py': 'REST_FRAMEWORK = {\n    "DEFAULT_AUTHENTICATION_CLASSES": ("tfc.auth.KeyAuth",),\n    "DEFAULT_PAGINATION_CLASS": "tfc.paging.Pager",\n}\n',
  'futureagi/tfc/auth.py': 'class KeyAuth:\n    def authenticate(self, request):\n        if not request.headers.get("X-Api-Key"):\n            return None\n',
  'futureagi/tfc/paging.py': 'class Pager:\n    page_size = 10\n',
  'futureagi/tfc/general.py': 'class General:\n    def server_error(self):\n        return 500\n',
  'futureagi/app/__init__.py': '',
  'futureagi/app/serializers.py': [
    'class ItemCreateSerializer:',
    '    def validate(self, attrs):',
    '        if attrs.get("multi") and not attrs.get("langs"):',
    '            raise ValueError("langs required")',
    '        return attrs',
    '',
    'class ItemSerializer:',
    '    def validate(self, attrs):',
    '        return attrs',
    '',
  ].join('\n'),
  'futureagi/app/views.py': [
    'from app.serializers import ItemCreateSerializer, ItemSerializer',
    'from tfc.general import General',
    '',
    '_gm = General()',
    '',
    'class ItemViewSet:',
    '    def get_serializer_class(self):',
    '        if self.action == "create":',
    '            return ItemCreateSerializer',
    '        return ItemSerializer',
    '',
    '    def create(self, request):',
    '        s = self.get_serializer(data=request.data)',
    '        return s',
    '',
    '    def update(self, request):',
    '        s = ItemSerializer(data=request.data)',
    '        return _gm.server_error()',
    '',
    '    def other(self, request):',
    '        return 1',
    '',
  ].join('\n'),
};
const read = (p) => { if (!(p in FILES)) throw new Error(`no ${p}`); return FILES[p]; };
const views = {
  'src/pages/docs/api/items/create.mdx': { file: 'futureagi/app/views.py', symbol: 'ItemViewSet.create', handler: 'create' },
  'src/pages/docs/api/items/update.mdx': { file: 'futureagi/app/views.py', symbol: 'ItemViewSet.update', handler: 'update' },
};
const cite = (file, line, token) => ({ file, lines: [line, line], token });
const ledgerOf = (rows) => ({ sentences: Object.fromEntries(rows.map(([text, at, c]) => { const t = normaliseSentence(text); return [sentenceHash(t), { text: t, basis: 'reviewed', at, cite: c }]; })) });
const VALIDATE = cite('futureagi/app/serializers.py', 3, 'if attrs.get("multi") and not attrs.get("langs"):');

test('a citation into another file stands only in a block the handler reaches by name', () => {
  // The create serializer's validate proves the create page, not the update page (the plant).
  assert.deepEqual(checkCiteScope(ledgerOf([['Requires `langs` when `multi` is `true`', ['items/create.mdx#body.multi'], [VALIDATE]]]), views, read), []);
  const r = checkCiteScope(ledgerOf([['Requires `langs` when `multi` is `true`', ['items/update.mdx#body.multi'], [VALIDATE]]]), views, read).join();
  assert.match(r, /cites futureagi\/app\/serializers\.py line 3, which ItemViewSet\.update \(the page's handler\) does not reach/);
  // get_serializer_class: only the serializer it returns for the action is followed.
  assert.deepEqual(checkCiteScope(ledgerOf([['Checked', ['items/update.mdx#body.x'], [cite('futureagi/app/serializers.py', 8, 'def validate(self, attrs):')]]]), views, read), []);
  // A module-level instance (`_gm = General()`) is followed to its class; settings' classes are reached.
  assert.deepEqual(checkCiteScope(ledgerOf([['Unexpected server error', ['items/update.mdx#status.500'], [cite('futureagi/tfc/general.py', 3, 'return 500')]]]), views, read), []);
  assert.deepEqual(checkCiteScope(ledgerOf([['Both keys are read', ['items/update.mdx#header.X-Api-Key'], [cite('futureagi/tfc/auth.py', 3, 'if not request.headers.get("X-Api-Key"):')]]]), views, read), []);
  // The paginator only when the handler paginates.
  assert.match(checkCiteScope(ledgerOf([['Ten per page', ['items/update.mdx#query.limit'], [cite('futureagi/tfc/paging.py', 2, 'page_size = 10')]]]), views, read).join(), /does not reach/);
});

test('every citation of a request or status slot is in reach; a response field needs one', () => {
  const ride = [VALIDATE, cite('futureagi/app/views.py', 21, 'return 1')];
  const r = citeScopeDetails(ledgerOf([['Requires `langs` when `multi` is `true`', ['items/create.mdx#body.multi'], ride]]), views, read);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].outside.map((c) => c.lines[0]), [21], 'the sibling action rides along and fails');
  // A response field may carry a writer's citation beside one on the read path, not alone.
  assert.deepEqual(checkCiteScope(ledgerOf([['The stored unit', ['items/create.mdx#response.x'], ride]]), views, read), []);
  assert.match(checkCiteScope(ledgerOf([['The stored unit', ['items/create.mdx#response.x'], [ride[1]]]]), views, read).join(), /does not reach/);
});

// Fix round 2 after ruling 105 (verify finding 2, P3; the cross-file form of r2-verify3's sibling-method
// finding): a helper class or a model was reached whole, so a citation to a method the handler never runs
// passed (GeneralMethods.too_many_requests for a 429 the persona update never sends; Persona.clean, which
// DRF does not run on update). Helper classes and models are now reached by method.
const BY_METHOD = {
  ...FILES,
  'futureagi/tfc/general.py': 'class General:\n    def server_error(self):\n        return 500\n\n    def too_many(self):\n        return 429\n',
  'futureagi/app/models.py': [
    'from django.db import models',
    '',
    'class Base(models.Model):',
    '    created = models.DateTimeField()',
    '    KIND = "clean", "Clean"',
    '',
    'class Item(Base):',
    '    name = models.CharField(max_length=10)',
    '',
    '    def clean(self):',
    '        if not self.name:',
    '            raise ValueError("name")',
    '',
    '    def save(self, *args, **kwargs):',
    '        super().save(*args, **kwargs)',
    '',
    '    @property',
    '    def label(self):',
    '        return self.name.upper()',
    '',
    'class Note(Base):',
    '    body = models.TextField()',
    '',
    '    def clean(self):',
    '        if not self.body:',
    '            raise ValueError("body")',
    '',
    '    def save(self, *args, **kwargs):',
    '        self.full_clean()',
    '        super().save(*args, **kwargs)',
    '',
  ].join('\n'),
  'futureagi/app/views.py': FILES['futureagi/app/views.py'].replace('from tfc.general import General', 'from tfc.general import General\nfrom app.models import Item, Note').replace(
    '        s = ItemSerializer(data=request.data)\n',
    '        s = ItemSerializer(data=request.data)\n        item = Item.objects.get(pk=1)\n        item.save()\n        Note(body=item.label).save()\n',
  ),
};
const readBy = (p) => { if (!(p in BY_METHOD)) throw new Error(`no ${p}`); return BY_METHOD[p]; };
const scopeOf = (text, slot, c) => checkCiteScope(ledgerOf([[text, [`items/update.mdx#${slot}`], [c]]]), views, readBy).join();

test('a helper class and a model are reached by method; the framework-driven classes stay whole', () => {
  // The helper's named method is in reach, its other method is not (the vp8-gm-429-whole-class plant).
  assert.equal(scopeOf('Unexpected server error', 'status.500', cite('futureagi/tfc/general.py', 3, 'return 500')), '');
  assert.match(scopeOf('More than 60 a minute are refused with 429', 'status.429', cite('futureagi/tfc/general.py', 6, 'return 429')), /general\.py line 6, which ItemViewSet\.update .* does not reach/);
  // A model: save runs on a write and a property is named by its attribute; clean does not run unless
  // full_clean does (the vp8-model-clean-not-run plant), and Note.save names full_clean. A string names no
  // method: "clean" in Base's KIND choice (Persona's `CLEAN = "clean", "Clean"` at ea12cc3f44 reached
  // Persona.clean that way).
  assert.equal(scopeOf('Saved', 'body.name', cite('futureagi/app/models.py', 15, 'super().save(*args, **kwargs)')), '');
  assert.equal(scopeOf('Upper-cased', 'response.label', cite('futureagi/app/models.py', 19, 'return self.name.upper()')), '');
  assert.match(scopeOf('An empty name is refused', 'body.name', cite('futureagi/app/models.py', 11, 'if not self.name:')), /models\.py line 11, which ItemViewSet\.update .* does not reach/);
  assert.equal(scopeOf('An empty body is refused', 'body.body', cite('futureagi/app/models.py', 25, 'if not self.body:')), '');
  // A class-level line of a class reached by method is in reach (a field declaration).
  assert.equal(scopeOf('Ten characters', 'body.name', cite('futureagi/app/models.py', 8, 'name = models.CharField(max_length=10)')), '');
  // The create serializer's validate still proves the create page: a *Serializer class stays whole.
  assert.deepEqual(checkCiteScope(ledgerOf([['Requires `langs` when `multi` is `true`', ['items/create.mdx#body.multi'], [VALIDATE]]]), views, readBy), []);
});
