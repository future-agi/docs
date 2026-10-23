// What a ledger sentence's words commit it to (claim-words.mjs), and where a citation may stand
// (cite-scope.mjs). Launch review (r77 fix-round verify, 2026-10-23): getkpis said "in seconds" for
// two millisecond averages and updatepersona said "Non-empty description" for a field nothing checks;
// all three were glosses whose token named the field, not its unit or constraint. getcallexecutiondetails
// cited lines of RunTestKPIsView, another view of the same file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNITS, checkClaimWords, glossClaims, statedUnits, tokenProves } from './claim-words.mjs';
import { checkCiteScope, reachableBlocks, topLevelBlocks } from './cite-scope.mjs';
import { normaliseSentence, sentenceHash } from './page-text.mjs';
import { backend } from './page-fixture.mjs';

const ledgerOf = (rows) => ({
  commit: 'abc',
  sentences: Object.fromEntries(rows.map(([text, basis, at, cite]) => {
    const t = normaliseSentence(text);
    return [sentenceHash(t), { text: t, basis, at, cite }];
  })),
});
const cite = (token, extra = {}) => ({ file: 'futureagi/x.py', lines: [1, 1], token, ...extra });

test('a gloss names a field; units, bounds, numbers, formats and emptiness are behaviour', () => {
  assert.deepEqual(glossClaims('UUID of the scenario'), []);
  assert.deepEqual(glossClaims('Creation timestamp'), []);
  assert.deepEqual(glossClaims('UUID of the second annotator'), []);
  assert.deepEqual(glossClaims('Average response time in seconds'), ['a unit (seconds)']);
  assert.deepEqual(glossClaims('Non-empty description'), ['whether it may be empty, null or left out']);
  assert.deepEqual(glossClaims('Project UUID, or `null`'), ['whether it may be empty, null or left out']);
  assert.deepEqual(glossClaims('AI model identifier, if set'), ['whether it may be empty, null or left out']);
  assert.deepEqual(glossClaims('ISO 8601 creation timestamp'), ['a number', 'a format']);
  assert.deepEqual(glossClaims('Max concurrent sessions'), ['a bound or range']);
  assert.deepEqual(glossClaims('Percentage of calls that connected'), ['a unit (percent)']);
  // A name in a code span is not a claim (`duration_seconds`, `max_tokens`).
  assert.deepEqual(glossClaims('Same as `duration_seconds` and `max_tokens`'), []);
});

test('the gate refuses a gloss that states behaviour, whatever its citation', () => {
  const out = checkClaimWords(ledgerOf([
    ['Non-empty description', 'gloss', ['p.mdx#body.description'], [cite('description = models.TextField(')]],
    ['Description of the persona', 'gloss', ['p.mdx#body.description'], [cite('description = models.TextField(')]],
  ])).join('\n');
  assert.match(out, /"Non-empty description": a gloss only names what a field is; this states whether it may be empty/);
  assert.doesNotMatch(out, /Description of the persona/);
});

test('a unit is proven by a cited token that carries it, at every location', () => {
  const sec = statedUnits('Average response time in seconds').map((u) => u.unit);
  assert.deepEqual(sec, ['seconds']);
  const run = (text, tokens, at = ['p.mdx#response.x']) => checkClaimWords(ledgerOf([[text, 'reviewed', at, tokens.map((t) => cite(t))]])).join('\n');
  // The verifier's finding: the token only reads the value.
  assert.match(run('Average response time in seconds', ['avg_response = float(metrics.get("avg_response") or 0)']), /states seconds, and no citation's token carries it/);
  // A millisecond token does not prove seconds; it proves milliseconds.
  assert.match(run('Average response time in seconds', ['ROUND(AVG(response_time_ms)::numeric) AS avg_response,']), /states seconds/);
  assert.equal(run('Average response time in milliseconds', ['ROUND(AVG(response_time_ms)::numeric) AS avg_response,']), '');
  assert.equal(run('Average response time in seconds', ['return round(response_time_ms / 1000, 3)']), '');
  assert.equal(run('Percentage of calls that connected', ['round((connected_calls / total_calls * 100), 1)']), '');
  assert.equal(run('Duration in seconds', ['help_text="Duration of the call in seconds"']), '');
  // A citation scoped to another location proves nothing here.
  const scoped = checkClaimWords(ledgerOf([['Duration in seconds', 'reviewed', ['a.mdx#response.d', 'b.mdx#response.d'], [cite('duration_seconds', { at: ['a.mdx#response.d'] }), cite('x = y')]]])).join('\n');
  assert.match(scoped, /at b\.mdx#response\.d: states seconds/);
  assert.doesNotMatch(scoped, /at a\.mdx/);
});

test('a token that converts between two units proves only the unit it converts to', () => {
  const unit = (name) => UNITS.find((u) => u.unit === name);
  const run = (text, tokens) => checkClaimWords(ledgerOf([[text, 'reviewed', ['p.mdx#response.response_time'], tokens.map((t) => cite(t))]])).join('\n');
  // Fix round 1 known gap: getcallexecutiondetails' response_time cites a docstring and a division that
  // name both milliseconds and seconds; "in milliseconds" passed on them although the value is seconds.
  const docstring = '"""Convert response_time_ms to seconds"""';
  const division = 'return round(response_time_ms / 1000, 3)';
  assert.match(run('Response time of the call in milliseconds', [docstring, division]), /states milliseconds, and no citation's token carries it/);
  assert.equal(run('Average response time in seconds', [docstring]), '');
  assert.equal(run('Average response time in seconds', [division]), '');
  assert.equal(tokenProves(unit('milliseconds'), 'duration_seconds * 1000'), true);
  assert.equal(tokenProves(unit('seconds'), 'duration_seconds * 1000'), false);
  // A conversion that names no target proves neither unit.
  assert.equal(tokenProves(unit('seconds'), 'response_time_ms, duration_seconds'), false);
  assert.equal(tokenProves(unit('milliseconds'), 'response_time_ms, duration_seconds'), false);
  // A unit word inside another's is not that unit: "milliseconds" is not seconds, "percentage" not cents.
  assert.equal(tokenProves(unit('seconds'), 'help_text="Average agent latency in milliseconds"'), false);
  assert.equal(tokenProves(unit('milliseconds'), 'help_text="Average agent latency in milliseconds"'), true);
  assert.equal(tokenProves(unit('cents'), 'help_text="Test pass rate percentage"'), false);
  assert.match(run('Average agent latency in seconds', ['help_text="Average agent latency in milliseconds"']), /states seconds/);
  assert.match(run('Pass rate in cents', ['help_text="Test pass rate percentage"']), /states cents/);
});

test('the committed ledger has no gloss that states behaviour and no unproven unit', () => {
  assert.deepEqual(checkClaimWords(backend().ledger), []);
});

const VIEWS = `import x

class KPIView(APIView):
    def get(self, request):
        avg = float(metrics.get("avg_agent_latency") or 0)
        return Response({"avg": avg})


class DetailView(APIView):
    def get(self, request):
        data = _helper(request)
        return Response(DetailSerializer(data).data)


def _helper(request):
    return {"latency": 1}


def _unused():
    return 2
`;

test('a citation stands in code the page\'s handler reaches', () => {
  const blocks = topLevelBlocks(VIEWS);
  assert.deepEqual(blocks.map((b) => [b.name, b.start]), [['KPIView', 3], ['DetailView', 9], ['_helper', 15], ['_unused', 19]]);
  assert.deepEqual([...reachableBlocks(VIEWS, 'DetailView').seen].sort(), ['DetailView', '_helper']);
  const views = { 'src/pages/docs/api/t/detail.mdx': { file: 'v.py', symbol: 'DetailView.get' } };
  const read = (f) => (f === 'v.py' ? VIEWS : null);
  const at = ['t/detail.mdx#response.avg'];
  const run = (cites) => checkCiteScope(ledgerOf([['Average latency', 'reviewed', at, cites]]), views, read).join('\n');
  assert.match(run([{ file: 'v.py', lines: [5, 5], token: 'avg = float' }]), /cites v\.py line 5 \(KPIView\), which DetailView \(the page's handler\) does not reach/);
  assert.equal(run([{ file: 'v.py', lines: [11, 11], token: 'data = _helper' }]), '');
  assert.equal(run([{ file: 'v.py', lines: [16, 16], token: 'latency' }]), '');
  assert.match(run([{ file: 'v.py', lines: [20, 20], token: 'return 2' }]), /_unused/);
  // Another file (a serializer, a model) and module-level lines are not judged.
  assert.equal(run([{ file: 'serializers.py', lines: [5, 5], token: 'x' }]), '');
  assert.equal(run([{ file: 'v.py', lines: [1, 1], token: 'import x' }]), '');
  // One citation in reach is enough.
  assert.equal(run([{ file: 'v.py', lines: [5, 5], token: 'avg' }, { file: 'v.py', lines: [12, 12], token: 'Detail' }]), '');
});
