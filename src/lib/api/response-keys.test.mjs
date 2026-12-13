// Response-key decisions (response-keys.mjs) after ruling 138: a marked key is documented "May be
// absent or null." unless the fill rule proves it always sent, and no other decision stands.
// Launch review (DOCS-API-SWEEP verify3 of r3, 2026-10-23): finding 1 (P2), updateevalconfig said "Only
// present when `run=true`" for three keys the fill rule proves always sent; findings 2 and 3 (P3), a
// "sometimes" flip dropped `config` from get-eval-structure's Holds unrefused, and the branch reader
// behind "always" chains missed early returns in else, except, for, with and nested blocks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkResponseKeys, factsWithDecisions, sendsSerializer, strayReturns } from './response-keys.mjs';
import { committed, edited, pageSource } from './page-fixture.mjs';

const VIEW = [
  'class V:',
  '    def post(self, request):',
  '        if not request.data:',
  '            return self._gm.bad_request("empty")',
  '        try:',
  '            if request.data.get("run"):',
  '                return Response(',
  '                    OutSerializer({"id": 1, "note": "n"}).data',
  '                )',
  '            return Response(OutSerializer({"id": 1}).data)',
  '        except Exception:',
  '            return self._gm.internal_server_error_response("boom")',
  '',
  '    def put(self, request):',
  '        if request.data.get("preview"):',
  '            return self._preview(request)',
  '        return Response(OutSerializer({"id": 1}).data)',
  '',
  '    def patch(self, request):',
  '        for row in rows:',
  '            if row:',
  '                return Response({"id": 1})',
  '        return Response(OutSerializer({"id": 1}).data)',
  '',
].join('\n');
const SER = [
  'class OutSerializer(serializers.Serializer):',
  '    id = serializers.IntegerField()',
  '    note = serializers.CharField(required=False, allow_null=True)',
  '    tip = serializers.CharField(required=False)',
  '    level = serializers.IntegerField(',
  '        required=False, default=0',
  '    )',
  '',
].join('\n');
const FILES = { 'v.py': VIEW, 's.py': SER };
const readFile = (p) => { if (!(p in FILES)) throw new Error(`no ${p}`); return FILES[p]; };
const views = (handler = 'post') => ({ 'p.mdx': { file: 'v.py', symbol: `V.${handler}` } });
const facts = (marked) => ({ Out: { serializer: 'OutSerializer', file: 's.py', writeOnly: [], conditional: [], marked, pages: ['p.mdx'] } });
const run = (handler = 'post') => ({ file: 'v.py', symbol: `V.${handler}`, needle: 'OutSerializer(' });
const decl = (needle) => ({ file: 's.py', symbol: 'OutSerializer', needle });
const check = (key, d, handler = 'post', git = true) => checkResponseKeys({ Out: { [key]: { sent: 'always', why: 'w', ...d } } }, facts([key]), views(handler), git ? readFile : null).join('\n');
const NOTE = decl('note = serializers.CharField(required=False, allow_null=True)');

test('a marked key with no decision is conditional; only the fill rule makes one filled', () => {
  const f = factsWithDecisions(facts(['note', 'tip']), { Out: { note: { sent: 'always' } } });
  assert.deepEqual(f.Out.conditional, ['tip']);
  assert.deepEqual(f.Out.filled, ['note']);
  assert.deepEqual(factsWithDecisions(facts(['note', 'tip']), {}).Out.conditional, ['note', 'tip']);
  assert.equal(checkResponseKeys({}, facts(['tip']), views()).join(), '', 'no decision is asked for: the key is documented "May be absent or null."');
});

test('the fill rule: every return runs the serializer or exits with an error, and the declaration fills', () => {
  assert.equal(check('note', { proof: { 'p.mdx': [run(), NOTE] } }), '');
  assert.equal(check('level', { proof: { 'p.mdx': [run(), decl('level = serializers.IntegerField(')] } }), '', 'a default on the next line of the statement fills too');
  assert.match(check('tip', { proof: { 'p.mdx': [run(), decl('tip = serializers.CharField(required=False)')] } }), /declares "tip" without allow_null=True or a default/);
  // An early return through a helper, wherever it stands (an if guard here; the verify3 forms below).
  assert.match(check('note', { proof: { 'p.mdx': [run('put'), NOTE] } }, 'put'), /line 3 "return self\._preview\(request\)" returns without running OutSerializer/);
  // A success dict returned from inside a loop: python-blocks.mjs called loops no branch.
  assert.match(check('note', { proof: { 'p.mdx': [run('patch'), NOTE] } }, 'patch'), /return Response\(\{"id": 1\}\)" returns without running/);
});

test('verify3 finding 3: an early success return in else, except, for, with or a nested block fails the fill rule', () => {
  const forms = {
    else: ['    def post(self, request):', '        if a:', '            pass', '        else:', '            return Response({"x": 1})', '        return Response(OutSerializer(d).data)'],
    except: ['    def post(self, request):', '        try:', '            pass', '        except KeyError:', '            return Response({"x": 1})', '        return Response(OutSerializer(d).data)'],
    with: ['    def post(self, request):', '        with lock:', '            return Response(make())', '        return Response(OutSerializer(d).data)'],
    nested: ['    def post(self, request):', '        if a:', '            if b:', '                return self._other(request)', '        return Response(OutSerializer(d).data)'],
    // The output reshaped on the way out: merged, filtered, or popped first.
    splat: ['    def post(self, request):', '        if a:', '            return Response({**OutSerializer(d).data, **extra})', '        return Response(OutSerializer(d).data)'],
    filter: ['    def post(self, request):', '        if a:', '            return Response({k: v for k, v in OutSerializer(d).data.items() if v is not None})', '        return Response(OutSerializer(d).data)'],
    pop: ['    def post(self, request):', '        out = OutSerializer(d).data', '        out.pop("note")', '        return Response(out)', '        return Response(OutSerializer(d).data)'],
  };
  for (const [name, body] of Object.entries(forms)) assert.equal(strayReturns(body.join('\n'), 'OutSerializer').stray.length, 1, name);
  assert.ok(sendsSerializer('return Response(\n    OutSerializer(\n        {"id": 1}\n    ).data,\n    status=201,\n)', 'OutSerializer'));
  assert.ok(sendsSerializer('return self._gm.success_response(OutSerializer(x).data)', 'OutSerializer'));
  assert.ok(!sendsSerializer('return Response(OutSerializer(x).data["id"])', 'OutSerializer'));
  assert.ok(!sendsSerializer('return Response(OtherOutSerializer(x).data)', 'OutSerializer'));
});

test('any other decision fails: "sometimes", needle chains, otherwise, builds, several paths', () => {
  const at = (sent, proof) => checkResponseKeys({ Out: { note: { sent, why: 'w', proof: { 'p.mdx': proof } } } }, facts(['note']), views()).join();
  assert.match(at('sometimes', [run(), NOTE]), /ruling 138 records only "always" proven by the fill rule/);
  assert.match(at('always', [{ ...run(), needle: 'return Response(', otherwise: ['return self._gm.bad_request("empty")'] }]), /the proof is two links/);
  assert.match(at('always', [run(), { ...NOTE, builds: 'x = {' }]), /the proof is two links/);
  assert.match(at('always', [[run(), NOTE], [run(), NOTE]]), /the proof is two links/);
  assert.match(at('always', [{ ...run(), symbol: 'V.put' }, NOTE]), /not the page's handler v\.py V\.post/);
  assert.match(at('always', [{ ...run(), needle: 'Response(' }, NOTE]), /does not run OutSerializer/);
  assert.match(at('always', [run(), decl('id = serializers.IntegerField()')]), /link 2 must be the declaration of "note"/);
  assert.match(checkResponseKeys({ Out: { id: { sent: 'always', why: 'w', proof: { 'p.mdx': [run(), decl('id = serializers.IntegerField()')] } } } }, facts([]), views()).join(), /does not mark "id" required=False/);
  assert.match(checkResponseKeys({ Gone: {} }, facts([]), views()).join(), /no page's response holds this definition/);
});

// The live pages, offline: updateevalconfig's three keys are filled; the verify3 plants fail.
test('updateevalconfig reads "Always included; may be null."; a marked key elsewhere is listed and flagged', () => {
  const rel = 'run-tests/updateevalconfig.mdx';
  assert.equal(committed(rel), '');
  assert.ok(pageSource(rel).includes('UUID of the test execution. Always included; may be null.'));
  assert.match(edited(rel, 'UUID of the test execution. Always included; may be null.', 'UUID of the test execution. Only present when `run=true`.'), /generator renders "Always included; may be null\."/);
  assert.match(edited(rel, 'UUID of the test execution. Always included; may be null.', 'UUID of the test execution. May be absent or null.'), /"May be absent or null" is a generator template, but from the code facts the generator renders "Always included; may be null\."/);
  // vfy7-flip-sometimes-eval-structure-config: dropping `config` from the Holds fails whatever any decision says.
  const es = 'dataset-evals/get-eval-structure.mdx';
  assert.equal(committed(es), '');
  assert.match(edited(es, '`mapping`, `config`, `params`', '`mapping`, `params`'), /generator renders "Holds: /);
  // vfy7-presence-omitted-errors: a conditional-presence sentence fails, signed or not.
  const bulk = 'annotations/bulk/bulk-annotate-spans.mdx';
  assert.equal(committed(bulk), '');
  assert.ok(pageSource(bulk).includes('`warnings` and `errors` may be absent or null.'));
  assert.match(edited(bulk, ' `warnings` and `errors` may be absent or null.', ''), /generator renders "`warnings` and `errors` may be absent or null\."/);
});
