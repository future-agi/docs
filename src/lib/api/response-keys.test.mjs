// Response-key decisions (response-keys.mjs) and the block reader under them (python-blocks.mjs).
// Launch review (DOCS-API-SWEEP verify of fix round 1 after ruling 105, 2026-10-23, finding 1, P2): reading
// required=False on a plain documenting serializer as "may be missing" dropped keys 14 pages' handlers
// always send (bulk-annotate-spans `errors` and `warnings`, get-analytics `user_id`, `name`,
// `last_active`), and the gate refused the true complete lists. The marker now asks for a decision that
// the handler's code proves; these tests pin each proof form and each way a decision is refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needleBranch } from './python-blocks.mjs';
import { checkResponseKeys, factsWithDecisions } from './response-keys.mjs';
import { committed, edited, pageSource } from './page-fixture.mjs';

const VIEW = [
  'class V:',
  '    def post(self, request):',
  '        if not request.data:',
  '            return self._gm.bad_request("empty")',
  '        if request.data.get("preview"):',
  '            return self._preview(request)',
  '        if serializer.is_valid():',
  '            data = {',
  '                "id": 1,',
  '                "kind": "x",',
  '            }',
  '        else:',
  '            return self._gm.bad_request(serializer.errors)',
  '        for a in rows:',
  '            items.append({"user_id": a["id"], "last_active": (a["t"] if a["t"] else None)})',
  '        if extra:',
  '            data["extra"] = extra',
  '        stats = None',
  '        if summary:',
  '            data.update(',
  '                stats={',
  '                    "lower": True,',
  '                },',
  '            )',
  '        out = OutSerializer(data).data',
  '        return self._gm.success_response(self._fmt(data, items))',
  '',
  '    def _preview(self, request):',
  '        return self._gm.success_response({"kind": "preview", "id": 2})',
  '',
  '    def _fmt(self, data, items):',
  '        return {',
  '            "data": data,',
  '            "items": items,',
  '            "warnings": warnings if warnings else None,',
  '        }',
  '',
].join('\n');
const SER = [
  'class OutSerializer(serializers.Serializer):',
  '    id = serializers.IntegerField()',
  '    note = serializers.CharField(required=False, allow_null=True)',
  '    tip = serializers.CharField(required=False)',
  '',
].join('\n');
const FILES = { 'v.py': VIEW, 's.py': SER };
const readFile = (p) => { if (!(p in FILES)) throw new Error(`no ${p}`); return FILES[p]; };
const views = { 'p.mdx': { file: 'v.py', symbol: 'V.post' } };
const facts = (marked) => ({ Out: { serializer: 'OutSerializer', file: 's.py', writeOnly: [], conditional: [], marked, pages: ['p.mdx'] } });
const link = (needle, extra = {}) => ({ file: 'v.py', symbol: 'V.post', needle, ...extra });
const check = (key, sent, proof) => checkResponseKeys({ Out: { [key]: { sent, why: 'w', proof: { 'p.mdx': proof } } } }, facts([key]), views, readFile).join('\n');

test('needleBranch: blocks hold, guards return a success body first; loops, try and conditional expressions do not branch', () => {
  const src = VIEW.split('\n\n')[0];
  assert.deepEqual(needleBranch(src, '"id": 1,').branches.map((b) => `${b.kind}:${b.header}`), ['block:if serializer.is_valid():', 'guard:if request.data.get("preview"):']);
  // The comprehension-like loop body and a ternary value are no branch; the error guard is not counted.
  assert.deepEqual(needleBranch(src, 'items.append({"user_id"').branches.map((b) => b.kind), ['guard']);
  assert.equal(needleBranch(src, 'data["extra"] = extra').branches[0].header, 'if extra:');
  assert.equal(needleBranch(src, '"id": 1,').count, 1);
  assert.equal(needleBranch(src, 'return self._gm.bad_request').count, 2, 'a needle on two lines is not read');
  assert.deepEqual(needleBranch(VIEW.split('\n\n')[2], '"warnings": warnings if warnings else None,').branches, []);
});

test('the marker asks for a decision; a decision names a marked key of a page the definition is behind', () => {
  assert.match(checkResponseKeys({}, facts(['tip']), views).join(), /declares "tip" with required=False.*record whether the handler of p\.mdx always sends it/);
  assert.match(checkResponseKeys({ Out: { id: { sent: 'always', why: 'w', proof: { 'p.mdx': [link('"id": 1,')] } } } }, facts([]), views).join(), /does not mark "id" required=False/);
  assert.match(checkResponseKeys({ Gone: {} }, facts([]), views).join(), /no page's response holds this definition/);
  assert.match(checkResponseKeys({ Out: { tip: { sent: 'often', why: 'w', proof: { 'q.mdx': [] } } } }, facts(['tip']), views).join(), /sent must be "always" or "sometimes"[\s\S]*no chain for p\.mdx[\s\S]*q\.mdx is not a page/);
  // Offline (no files): the chain must start at the handler, name each next link and quote the key.
  const off = (proof) => checkResponseKeys({ Out: { warnings: { sent: 'always', why: 'w', proof: { 'p.mdx': proof } } } }, facts(['warnings']), views).join();
  assert.match(off([{ file: 'v.py', symbol: 'V._fmt', needle: '"warnings": warnings if warnings else None,' }]), /not at the page's handler v\.py V\.post/);
  assert.match(off([link('return self._gm.success_response('), { file: 'v.py', symbol: 'V._fmt', needle: '"warnings": warnings if warnings else None,' }]), /link 2 \(V\._fmt\) is not named/);
  assert.match(off([link('return self._gm.success_response(self._fmt(data, items))'), { file: 'v.py', symbol: 'V._fmt', needle: '"data": data,' }]), /does not quote "warnings"/);
  assert.equal(off([link('return self._gm.success_response(self._fmt(data, items))'), { file: 'v.py', symbol: 'V._fmt', needle: '"warnings": warnings if warnings else None,' }]), '');
});

test('"always": a value that is null when empty is sent; a key set in a branch is not, unless the other paths are error exits', () => {
  const fmt = [link('return self._gm.success_response(self._fmt(data, items))'), { file: 'v.py', symbol: 'V._fmt', needle: '"warnings": warnings if warnings else None,' }];
  // `warnings` is always in _fmt's body (null when empty), but the preview guard returns another body first.
  assert.match(check('warnings', 'always', fmt), /link 1 follows "if request\.data\.get\("preview"\):", which returns a success body first/);
  assert.equal(check('warnings', 'sometimes', fmt), '');
  assert.match(check('warnings', 'sometimes', [{ file: 'v.py', symbol: 'V.post', needle: 'if not request.data:' }]), /no link of the chain is on a conditional path/);
  assert.match(check('extra', 'always', [link('data["extra"] = extra')]), /decided "always", but link 1 stands under "if extra:"/);
  assert.equal(check('extra', 'sometimes', [link('data["extra"] = extra')]), '');
  // `id` is built under is_valid() whose else is an error, and after a preview guard that returns
  // another success body: otherwise covers the block, not the guard.
  assert.match(check('id', 'always', [link('"id": 1,', { otherwise: ['return self._gm.bad_request(serializer.errors)'] })]), /follows "if request\.data\.get\("preview"\):", which returns a success body first/);
  assert.match(check('id', 'always', [link('"id": 1,', { otherwise: ['return self._preview(request)'] })]), /is no return or raise of an error/);
  // Several paths: the preview body and the main body both set it.
  assert.equal(check('id', 'always', [[link('"id": 1,')], [link('return self._preview(request)'), { file: 'v.py', symbol: 'V._preview', needle: 'return self._gm.success_response({"kind": "preview", "id": 2})' }]]), '');
  assert.match(check('id', 'always', [[link('"id": 1,')], [link('"id": 1,')]]), /take the same blocks and guards/);
});

test('"always" by the literal that builds the object, and by a serializer that fills a missing key', () => {
  assert.equal(check('lower', 'always', [link('"lower": True,', { builds: 'stats={' })]), '');
  assert.match(check('lower', 'always', [link('"lower": True,', { builds: 'stats = None' })]), /builds "stats = None" is no single statement .* that holds the needle/);
  assert.match(check('lower', 'always', [link('"lower": True,')]), /stands under "if summary:"/);
  const runs = link('out = OutSerializer(data).data');
  assert.equal(check('note', 'always', [runs, { file: 's.py', symbol: 'OutSerializer', needle: 'note = serializers.CharField(required=False, allow_null=True)' }]), '');
  assert.match(check('tip', 'always', [runs, { file: 's.py', symbol: 'OutSerializer', needle: 'tip = serializers.CharField(required=False)' }]), /declares "tip" without allow_null=True or a default/);
});

test('"sometimes": set only in a branch, or a body built on a conditional path without it', () => {
  // The preview path's body has no `items`: a needle there that does not quote the key.
  assert.equal(check('items', 'sometimes', [link('return self._preview(request)')]), '');
  assert.match(check('items', 'sometimes', [link('if not request.data:')]), /no link of the chain is on a conditional path/);
  assert.match(check('items', 'sometimes', [link('return self._gm.success_response(self._fmt(data, items))'), { file: 'v.py', symbol: 'V._fmt', needle: '"data": data,' }]), /does not quote "items", so it must stand on the path that builds a body without it/);
  assert.match(check('id', 'sometimes', [[link('"id": 1,')], [link('"id": 1,')]]), /needs one path/);
});

test('the decisions drive the facts: "sometimes" is conditional, "always" stays listed', () => {
  const f = factsWithDecisions(facts(['note', 'tip']), { Out: { tip: { sent: 'sometimes' }, note: { sent: 'always' } } });
  assert.deepEqual(f.Out.conditional, ['tip']);
});

// The verify's seven positive controls: the true complete lists pass offline, the old incomplete ones fail.
test('the complete Holds lists pass, and each list that omits an always-sent key fails', () => {
  const cases = [
    ['annotations/queues/get-analytics.mdx', 'Each item holds: `user_id`, `name`, `completed`, `last_active`.', 'Each item holds: `completed`.'],
    ['annotations/queues/get-or-create-default.mdx', 'Holds: `id`, `name`, `description`, `instructions`, `status`, `is_default`.', 'Holds: `id`, `name`, `status`, `is_default`.'],
    ['annotations/bulk/bulk-annotate-spans.mdx', '`warnings_count`, `warnings`, `errors`.', '`warnings_count`.'],
    ['annotations/items/get-annotate-detail.mdx', '`span_notes`, `span_notes_source_id`, `progress`, `next_item_id`, `prev_item_id`.', '`span_notes`, `progress`.'],
    ['datasets/create-empty-dataset.mdx', 'Holds: `message`, `dataset_id`, `dataset_name`, `dataset_model_type`.', 'Holds: `message`, `dataset_id`, `dataset_name`.'],
    ['datasets/run-prompt/get-model-voices.mdx', '`supported_formats`, `default_voice`, `default_format`.', '`supported_formats`.'],
    ['dataset-evals/get-eval-template-names.mdx', 'Each item holds: `id`, `name`, `description`.', 'Each item holds: `id`, `name`.'],
  ];
  for (const [rel, now, old] of cases) {
    assert.ok(pageSource(rel).includes(now), rel);
    assert.equal(committed(rel), '', rel);
    assert.match(edited(rel, now, old), /is a generator template, but from the code facts the generator renders/, rel);
  }
  // A key decided "sometimes" stays out: add-items' cursor keys come only in filter mode.
  assert.match(edited('annotations/items/add-items.mdx', 'Holds: `added`', 'Holds: `next_cursor`, `added`'), /is a generator template, but from the code facts/);
});
