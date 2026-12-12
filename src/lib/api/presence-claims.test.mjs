// Conditional-presence claims (presence-claims.mjs, ruling 138 item 1): every way the verify rounds
// and this round worded "the key is there only sometimes" fails, the true sentences the pages keep
// pass, and a test citation is the only way through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPresenceClaims, presenceClaim } from './presence-claims.mjs';
import { normaliseSentence, sentenceHash } from './page-text.mjs';

const R = 'x/page.mdx#response.result.errors';
const P = 'x/page.mdx#prose';

test('response slots: a presence word with a condition, or a sentence that opens on a condition, fails', () => {
  const refused = [
    'Only present when `run=true`', 'Only present if partial failures occurred', 'Present only when `span_aggregation=true`',
    'Omitted when there are none', 'Absent when the ID is an experiment\'s dataset', 'Included only for voice calls',
    'Not present unless `run` is `true`', 'Missing if the queue has no labels', 'Returned only when the run failed',
    'Sent once the call ends', 'Listed when `include_counts=true`', 'Populated after the run completes',
    'Left out when the item has no notes', 'Dropped for a chat simulation unless it was recorded', 'Appears only for admins',
    'When `include_counts=true`, also includes `label_count`', 'When `eval_aggregation` is `true`, it also holds `aggregation_metadata`',
    'Only when `source_type` is `observation_span`: every note on the span', 'Only for voice agents', 'Only with `preview: true`: the invalid values',
    'If the run failed, the error message', 'Unless `full` is set, the short form', 'Exists only while the run is queued',
    'Also holds `next_cursor` if more items match', 'Excluded unless `include_archived=true`', 'Present except on a dry run',
    'For a `preset` or `previously_configured` eval: whether the organization has an OpenAI API key saved', 'In aggregation mode: the rollup',
  ];
  for (const t of refused) assert.ok(presenceClaim(t, R), t);
  const kept = [
    '`null` when there are none', 'UUID of the next item, or null', 'Attached notes, if any', 'The provider\'s ID for this call, if known',
    'Completed calls as a percentage of all calls, 0 to 100 (0 when there are no calls)', 'Always empty on this endpoint, which does not load rerun snapshots',
    'When the call started; for a chat simulation, the time of its first message', '`true` when the request succeeded', 'May be absent or null',
    'Always included; may be null', 'Always `completed`: the endpoint lists completed calls that have eval outputs', 'This includes both successful and failed reruns',
  ];
  for (const t of kept) assert.equal(presenceClaim(t, R), null, t);
});

test('prose: a named key under a condition, a bound presence word, or a result under a condition fails; request semantics pass', () => {
  for (const t of ['`details` is included only when the error has field-level details', '`attr` is present if a field failed', 'The `upgrade_cta` key is returned only when a plan applies',
    'With `preview: false` the column is converted and the result is `{"message", "status"}`', 'Each row is omitted when it has no score', '`next` is sent unless this is the last page']) assert.ok(presenceClaim(t, P), t);
  for (const t of ['Only included fields are updated; omitted fields retain their current values', 'Both `eval_aggregation` and `span_aggregation` only include span-linked eval runs',
    'When neither parameter is supplied, every span linked to the eval task is included', 'The `details` field may be absent or null', 'Errors the API raises use a JSON envelope',
    'With `preview: false` the column is converted: `message` is "Column type conversion started" with `status` `Running`']) assert.equal(presenceClaim(t, P), null, t);
  assert.equal(presenceClaim('Only present when `run=true`', 'x/page.mdx#body.run'), null, 'a request slot says what the client sends');
});

const entry = (text, at, extra = {}) => { const t = normaliseSentence(text); return [sentenceHash(t), { text: t, basis: 'reviewed', at, cite: [{ file: 'futureagi/v.py', lines: [1, 1], token: 'x' }], ...extra }]; };
const ledger = (...rows) => ({ commit: 'abc', sentences: Object.fromEntries(rows) });

test('the gate refuses a conditional-presence entry, signed or not, unless it names a test that stands', () => {
  assert.match(checkPresenceClaims(ledger(entry('Omitted when there are none', [R]))).join(), /ties the field's presence to a condition \(ruling 138\)/);
  const tests = [{ file: 'futureagi/app/tests/test_v.py', name: 'test_errors_both_branches', branches: 'errors set, then none' }];
  const tested = ledger(entry('Omitted when there are none', [R], { tests }));
  assert.equal(checkPresenceClaims(tested).join(), '', 'offline: the shape only');
  const read = (f) => { if (f === 'futureagi/app/tests/test_v.py') return 'def test_other():\n    pass\n'; throw new Error('no'); };
  assert.match(checkPresenceClaims(tested, read).join(), /defines no test_errors_both_branches/);
  assert.equal(checkPresenceClaims(tested, () => 'def test_errors_both_branches(client):\n    pass\n').join(), '');
  assert.match(checkPresenceClaims(ledger(entry('Omitted when there are none', [R], { tests: [{ file: 'x.py', name: 'errors' }] }))).join(), /tests must be/);
  assert.match(checkPresenceClaims(tested, () => { throw new Error('gone'); }).join(), /test file .* is not in the backend/);
});

// Verify after ruling 138 (2026-10-24), findings 2 and 3 (P3): the verifier's eight plants (vfy8-*) and the
// paraphrases of its probe, each with the rule that now refuses it; the true sentences the pages keep pass.
test('wider forms: case leads, presence with a preposition, and prose with other verbs fail in both slot kinds', () => {
  const E = 'dataset-evals/get-eval-structure.mdx#response.result.api_key_available';
  const IDX = 'index.mdx#prose';
  const refused = [
    [R, 'Absent for a batch with no errors', 'binds a presence word to a preposition'], // vfy8-absent-for
    [R, 'Not sent for a batch with no errors', 'binds a presence word to a preposition'], // vfy8-not-sent-for
    [R, 'Missing for a batch with no errors', 'binds a presence word to a preposition'], // vfy8-missing-for
    [E, 'Preset evals: whether the organization has an OpenAI API key saved', 'names a case before a colon'], // vfy8-case-colon-lead
    [E, 'Carried only by preset evals', 'binds presence to a condition'], // vfy8-carried-only-by
    [IDX, '`details` is there only when the error has field-level details', 'binds presence to a condition'], // vfy8-there-only-when
    [IDX, '`details` comes back only when the error has field-level details', 'binds presence to a condition'], // vfy8-comes-back-only-when
    [IDX, 'Errors without field-level details carry a `message` field instead', 'says an object has one key in place of another'], // vfy8-instead-prose
    [IDX, 'Errors without field-level details have no `details` key', 'says an object lacks a named key'], // vfy8-has-no-key
    [R, 'Pass/Fail templates: percentage of calls that passed, 0 to 100', 'names a case before a colon'],
    [R, 'Score templates have `total_avg` and choices templates `total_choices_avg` instead', 'says a kind of object has a named key'],
    [R, 'Omitted for successful batches', 'binds a presence word to a preposition'], [R, 'Left out on success', 'binds a presence word to a preposition'],
    [R, 'Dropped under preview mode', 'binds a presence word to a preposition'], [R, 'Not included for spans that succeeded', 'binds a presence word to a preposition'],
    [E, 'Set only for preset evals', 'binds presence to a condition'], [E, 'Shows up only for score templates', 'binds presence to a condition'],
    [E, 'Comes back only with `run=true`', 'binds presence to a condition'], [E, 'Available only on the preset path', 'binds presence to a condition'],
    [E, 'Reported only if the run failed', 'binds presence to a condition'], [E, 'For preset evals, whether a key is saved', 'opens on a condition about the field'],
    [E, 'With `run=true`, the execution id', 'opens on a condition about the field'], [E, 'Numeric labels: average Pearson correlation between annotators, or null', 'names a case before a colon'],
    [IDX, 'Its fields depend on the template\'s output type', 'says an object\'s contents depend on something'],
    [IDX, 'Each entry includes pass/fail counts, rates, or score percentiles depending on the eval type', 'says an object\'s contents depend on something'],
    [IDX, 'Same response but without `eval_explanation_summary`', 'says an object lacks a named key'], [IDX, 'A Pass/Fail template has `total_pass_rate`', 'says a kind of object has a named key'],
    [IDX, 'Numeric and star labels carry `correlation`', 'says a kind of object has a named key'], [IDX, '`next_cursor` is given only when more items match', 'binds presence to a condition'],
    [IDX, 'The response carries `warnings` only if some configs failed', 'binds presence to a condition'], [IDX, '`errors` shows up only on a partial failure', 'binds presence to a condition'],
    [IDX, 'A failed import returns no `rows_added`', 'says an object lacks a named key'], [IDX, 'The keys vary by output type', 'says an object\'s contents depend on something'],
    [IDX, 'Do not assume `x` is present; it is carried only by preset evals', 'says a named key is present or absent under a condition'],
  ];
  for (const [loc, t, why] of refused) assert.equal(presenceClaim(t, loc), why, t);
  const kept = [
    ['x.mdx#response.result.type', 'Label type: `text`, `numeric` or `categorical`'], ['x.mdx#response.previous', 'Always null: this endpoint returns only the first page'],
    ['x.mdx#response.result.output_type', 'The template output type: `Pass/Fail`, `score` or `choices`'], ['x.mdx#response.status', 'Confirmation of successful deletion: `"Scenario deleted successfully"`'],
    ['x.mdx#response.results.count', 'One entry is returned for each label'], ['x.mdx#response.result.output', 'The evaluation\'s statistics: `pass`, `fail`, `pass_count` and `fail_count` (Pass/Fail templates), the percentiles `p5` to `p100` (score templates), or other keys (choices and reason templates)'],
    ['x.mdx#response.result.labels', 'Entries of different label types hold different keys'], ['x.mdx#response.result.labels.graph_data', 'Count of values per bucket (numeric labels), or each category\'s count divided by the total of all category counts (categorical labels)'],
    ['x.mdx#response.result.total_avg', 'Average of the evaluations\' `avg_score`, weighted by their `total_cells`, counting a missing `avg_score` as 0'],
    [P, 'Each entry has `record_index`, `span_id`, `label_id`, `warning`'], [P, 'Rate limits vary by account and endpoint'],
    [P, 'An unexpected server error can return an HTML `500` response instead, so check the response\'s content type before you parse an error body as JSON'],
    [P, 'Do not assume that `X-RateLimit-*` or `Retry-After` headers are present on API-key requests'], [P, 'Only fields included in the request are updated'],
    [P, 'Analytics for an execution: the latest run'], [P, 'Each entry summarises one eval template, with its evaluations in `result`'],
  ];
  for (const [loc, t] of kept) assert.equal(presenceClaim(t, loc), null, t);
});

// Verify after fix round 1 of ruling 138 (2026-10-24), finding 2 (P3): the probe's quoted paraphrases,
// each with the rule that now refuses it; the true sentences of the ledger still pass.
test('the probe paraphrases: alone, null unless a kind, a kind that lacks or omits it, only a kind that sends it, absent from', () => {
  const T = 'run-tests/getevalsummary.mdx#response.result.total_avg';
  const PR = 'run-tests/getevalsummary.mdx#prose';
  const refused = [
    [T, 'Set for score templates alone', 'ties the key to a kind of object alone'],
    [T, 'Null unless the template is a score template', 'ties null to a condition about a kind of object'],
    [T, 'Pass/Fail templates lack it', 'says only some kinds of object carry the key'],
    [T, 'The weighted average; Pass/Fail templates omit it', 'says only some kinds of object carry the key'],
    [T, 'Only score templates send this', 'says only some kinds of object carry the key'],
    [T, 'Absent from Pass/Fail summaries', 'says the key is absent from some objects'],
    [PR, 'Pass/Fail templates lack `total_avg`.', 'says only some kinds of object carry the key'],
    [PR, '`total_avg` is set for score templates alone.', 'ties the key to a kind of object alone'],
  ];
  for (const [loc, t, why] of refused) assert.equal(presenceClaim(t, loc), why, t);
  const kept = [
    [T, 'UUID of the associated agent definition, or `null` if using a prompt template'], [T, '`null` when no aggregatable rows exist (all errors / empty)'],
    [T, 'Empty when the evaluation has no results, or when its first result is a score and none of its results is numeric'],
    ['x.mdx#note', 'session-target eval runs (where there is no underlying span) are excluded from both rollups'],
    [T, 'An item may be `null`, as it is for a template whose output type is none of `Pass/Fail`, `score`, `choices` and `reason`'],
  ];
  for (const [loc, t] of kept) assert.equal(presenceClaim(t, loc), null, t);
});

// Finding 3 (P3): a citation of an existing test that drives another branch passed (plant
// vfy9-tests-wrong-test: test_execution_id_system_summary_populated for the summary=false sentence).
test('under --git a cited test must quote a key the sentence or its branches name, and the tests every key the sentence names', () => {
  const S = 'Same response but without `eval_explanation_summary` and `eval_explanation_summary_status` fields';
  const file = 'futureagi/sdk/tests/test_analytics.py';
  const src = [
    'class TestSimulationAnalyticsView:',
    '    def test_execution_id_system_summary_populated(',
    '        self, client',
    '    ):',
    '        system_summary = client.get("/x").json()["result"]["system_summary"]',
    '        assert system_summary["total_calls"] == 3',
    '',
    '    def test_summary_false_excludes_explanation(self, client):',
    '        result = client.get("/x", {"summary": "false"}).json()["result"]',
    '        assert "eval_explanation_summary" not in result',
    '        assert "eval_explanation_summary_status" not in result',
    '',
  ].join('\n');
  const read = (f) => { if (f === file) return src; throw new Error('no'); };
  const at = ['simulation-analytics/analytics.mdx#prose'];
  const right = [{ file, symbol: 'TestSimulationAnalyticsView', name: 'test_summary_false_excludes_explanation', branches: 'summary=false: asserts both keys are not in the result' }];
  assert.equal(checkPresenceClaims(ledger(entry(S, at, { tests: right })), read).join(), '');
  const wrong = [{ file, symbol: 'TestSimulationAnalyticsView', name: 'test_execution_id_system_summary_populated', branches: 'summary=false: asserts both keys are not in the result' }];
  const out = checkPresenceClaims(ledger(entry(S, at, { tests: wrong })), read).join('\n');
  assert.match(out, /test_execution_id_system_summary_populated quotes none of "eval_explanation_summary"/);
  assert.match(out, /no cited test quotes "eval_explanation_summary_status"/);
  assert.equal(checkPresenceClaims(ledger(entry(S, at, { tests: wrong }))).join(), '', 'offline: the shape only');
});
