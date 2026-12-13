// The keys of a response field's entries or object come only from the generator, and a count names what
// its code counts (entry-keys.mjs; DOCS-API-SWEEP verify after fix round 1 of ruling 138, finding 1, P2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkEntryKeys, countedPhrase, countUnitClaim, keyListClaim } from './entry-keys.mjs';
import { normaliseSentence, sentenceHash } from './page-text.mjs';

const R = 'annotations/bulk/bulk-annotate-spans.mdx#response.result.errors';
const P = 'simulation-analytics/analytics.mdx#prose';

test('response slots: a key list of every entry or of the object fails, however it is worded', () => {
  const refused = [
    'Each entry has `record_index`, `span_id`, and an error message field', // the verify's false sentence
    'Each entry has `record_index`', 'Every entry holds `record_index` and `error`', 'Each error carries `record_index`',
    'Each one includes `record_index` and `span_id`', 'All entries contain the keys `record_index` and `error`',
    'The linked evaluation templates, each with its `id` and `name`', 'The clusters, keyed by evaluation name; each cluster carries `eval_config_id`, `eval_template_id` and `eval_name`',
    'Queue summary with `id`, `name`, `status`, `instructions`', 'Pagination metadata including `total_rows`', 'An object holding `code` and `message`',
    'Expanded details for each attached eval config, including `id` and `name`', 'Each item is an object with `id` and `name`',
    'Keys follow the pattern `avg_{eval_name}`', 'Field names use the form `avg_<name>`',
    'Entries carry `record_index` and `error`', 'The items have `id` and `name`', 'Errors all include `record_index`',
    'Contains `record_index` and `error`', 'It includes the keys `id` and `name`', '`record_index` and `error` are set on every entry',
    'Each entry\'s keys: `record_index`, `error`', 'Every item\'s keys are `id` and `name`', 'An array of objects with `id` and `name`',
    'Map of column ID → `{name, type}`', // the value-shape sweep's live instance (listscenarios dataset_column_config)
    '`id` and `name` are on every item', // vfy10-keys-are-on-every (verify at 0387c59d, finding 6)
    '`id` appears in each entry', '`record_index` is always on every entry', '`id` and `name` exist for every item',
  ];
  for (const t of refused) assert.ok(keyListClaim(t, R), t);
  const kept = [
    '`null` when there are none', 'Number of error entries', 'The clusters, keyed by evaluation name', 'Keyed by label ID',
    'The evaluation\'s statistics, by the output type of its first result: `pass` and `fail` percentages (0 to 100) with `pass_count` and `fail_count` (`Pass/Fail`), the percentiles `p5` to `p100` of its numeric scores times 100 (`score`), or the percentage of results with each choice (`choices`)',
    'The evaluation\'s statistics: `pass`, `fail`, `pass_count` and `fail_count` (Pass/Fail templates), the percentiles `p5` to `p100` (score templates), or other keys (choices and reason templates)',
    'Entries of different label types hold different keys', 'Each entry summarises one eval template, with its evaluations in `result`',
    'An item may be `null`, as it is for a template whose output type is none of `Pass/Fail`, `score`, `choices` and `reason`', 'Item counts by status (e.g. `{"pending": 50}`)',
    '`object` mapping each observed choice to its occurrence percentage, e.g. `{"positive": 62.5, "neutral": 25.0}`', 'Empty object (`{}`) means all spans',
  ];
  for (const t of kept) assert.equal(keyListClaim(t, R), null, t);
  assert.deepEqual(keyListClaim('Each entry has `record_index`, `span_id`, and an error message field', R).keys, ['record_index', 'span_id']);
});

test('prose: an array\'s entries and a key form fail; an object\'s keys are the review\'s; request slots are not read', () => {
  assert.ok(keyListClaim('Keys follow the pattern `avg_{eval_name}`', P));
  assert.ok(keyListClaim('Each entry has `record_index`, `span_id`, `label_id`, `warning`', P));
  assert.equal(keyListClaim('The `error` field is a message string, except on a `402` plan refusal, where it is an object with `code`, `message` and `detail`', 'index.mdx#prose'), null);
  assert.equal(keyListClaim('A Pass/Fail or score evaluation adds `avg_` and its name in lower case with spaces as underscores, holding its average', P), null);
  assert.equal(keyListClaim('Each entry has `record_index`', 'x.mdx#body.records'), null);
  assert.equal(keyListClaim('Each entry has `record_index`', 'x.mdx#status.400'), null);
});

test('count units: a count cited to len(x) names x or the field', () => {
  const C = 'annotations/bulk/bulk-annotate-spans.mdx#response.result.errors_count';
  const cite = [{ token: '"errors_count": len(errors),' }];
  assert.match(countUnitClaim('Number of records that failed', C, cite), /counts `len\(errors\)`/);
  assert.equal(countUnitClaim('Number of error entries', C, cite), null);
  assert.equal(countUnitClaim('Count of the entries in `errors`', C, cite), null, 'a code span names it too');
  assert.equal(countUnitClaim('Number of records that failed', C, [{ token: '"errors_count": errors_count,' }]), null, 'no count in the citation: the review reads it');
  const D = 'annotations/items/add-items.mdx#response.result.duplicates';
  assert.ok(countUnitClaim('Number of items skipped because they were already in the queue', D, [{ token: 'duplicates = len(existing_ids)' }]));
  assert.equal(countUnitClaim('Number of duplicate items skipped because they were already in the queue', D, [{ token: 'duplicates = len(existing_ids)' }]), null);
  const G = 'datasets/analytics/annotation-summary.mdx#response.result.labels.count_records';
  assert.ok(countUnitClaim('Number of annotations', G, [{ token: '"count_records": int(len(group)),' }]));
  assert.equal(countUnitClaim('Number of rows added', 'x.mdx#response.result.rows_added', [{ token: '"rows_added": source_rows.count(),' }]), null);
  assert.equal(countUnitClaim('Number of records that failed', 'x.mdx#prose', cite), null, 'response slots only');
});

test('count units: only the counted noun phrase names the unit, not a word after it (verify at 0387c59d, finding 4)', () => {
  const C = 'annotations/bulk/bulk-annotate-spans.mdx#response.result.errors_count';
  const cite = [{ token: '"errors_count": len(errors),' }];
  // vfy10-count-failed-records-with-errors: one word of `errors`, after "with", in a sentence that counts records.
  assert.match(countUnitClaim('Number of failed records with errors', C, cite), /counts `len\(errors\)`/);
  assert.match(countUnitClaim('Number of failed records with `errors`', C, cite), /counts `len\(errors\)`/, 'a span after "with" names no unit');
  assert.match(countUnitClaim('Number of records that had errors', C, cite), /counts `len\(errors\)`/);
  for (const t of ['Number of error entries; one record can add several', 'Number of errors', 'Number of `errors` entries', 'Count of the entries in `errors`', 'Number of entries in the `errors` list', 'How many errors were found']) assert.equal(countUnitClaim(t, C, cite), null, t);
  assert.equal(countedPhrase('Number of failed records with errors'), 'failed records');
  assert.equal(countedPhrase('Number of warnings (e.g. existing annotations updated)'), 'warnings');
  assert.equal(countedPhrase('Count of the entries in `errors`'), 'the entries `errors`');
  // The duplicates sentence of add-items (finding 1): its phrase names the field.
  const D = 'annotations/items/add-items.mdx#response.result.duplicates';
  const dc = [{ token: 'duplicates += 1' }, { token: 'duplicates = len(existing_ids)' }];
  assert.equal(countUnitClaim('Number of duplicate items skipped, whether repeated in the request or already in the queue', D, dc), null);
  assert.ok(countUnitClaim('Number of items skipped because they were already in the queue', D, dc));
});

const entry = (text, at, cite = [{ file: 'futureagi/v.py', lines: [1, 1], token: 'x' }]) => { const t = normaliseSentence(text); return [sentenceHash(t), { text: t, basis: 'reviewed', at, cite }]; };
const ledger = (...rows) => ({ commit: 'abc', sentences: Object.fromEntries(rows) });

test('checkEntryKeys reads every entry, signed or not, at each of its locations', () => {
  const out = checkEntryKeys(ledger(
    entry('Each entry has `record_index`, `span_id`, and an error message field', [R]),
    entry('Number of records that failed', ['annotations/bulk/bulk-annotate-spans.mdx#response.result.errors_count'], [{ file: 'futureagi/tracer/views/annotation.py', lines: [1315, 1315], token: '"errors_count": len(errors),' }]),
    entry('`null` when there are none', [R]),
  ));
  assert.equal(out.length, 2);
  assert.match(out[0], /lists the keys every entry holds \(`record_index`, `span_id`\): a field's keys come from the generator/);
  assert.match(out[1], /counts `len\(errors\)` and names none of it/);
  // A citation scoped to another location does not count here.
  const scoped = checkEntryKeys(ledger(entry('Number of annotations', ['a.mdx#response.result.annotators.annotations', 'a.mdx#response.result.labels.count_records'], [{ file: 'f.py', lines: [1, 1], token: '"count_records": int(len(group)),', at: ['a.mdx#response.result.labels.count_records'] }])));
  assert.equal(scoped.length, 1);
  assert.match(scoped[0], /at a\.mdx#response\.result\.labels\.count_records counts/);
});
