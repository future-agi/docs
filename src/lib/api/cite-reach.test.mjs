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
