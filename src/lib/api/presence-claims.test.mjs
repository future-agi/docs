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
