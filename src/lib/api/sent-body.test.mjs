// compareSentBody: what check A4 (scripts/tools/site-chrome/send-body.mjs) requires of the body Try
// it's Send puts on the wire. The bodies below are the ones Send sent before the fixes (r4 docs r3
// verify2, P3 5c, and round 1's send sweep).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareSentBody } from './sent-body.mjs';

const BULK_SAMPLE = {
  source_type: 'trace',
  source_id: 'sid',
  scores: [
    { label_id: 'l1', value: { rating: 4 }, score_source: 'human' },
    { label_id: 'l2', value: { selected: ['positive'] }, score_source: 'human', notes: 'Clear and polite' },
  ],
};
const BULK_DOCS = {
  source_type: { required: true }, source_id: { required: true }, scores: { required: true },
  'scores.label_id': { required: true }, 'scores.value': { required: true }, 'scores.notes': { required: false },
  'scores.score_source': { required: false }, queue_item_id: { required: false }, notes: { required: false },
};

test('bulk-create-scores: a top-level value read from the item fields is refused', () => {
  const sent = { ...BULK_SAMPLE, value: {} };
  assert.deepEqual(compareSentBody(BULK_SAMPLE, sent, BULK_DOCS), ['Send added value, which the page does not document there']);
});

test('bulk-create-scores: scores [] and an emptied value are refused', () => {
  assert.deepEqual(compareSentBody(BULK_SAMPLE, { ...BULK_SAMPLE, scores: [] }, BULK_DOCS), ['scores: the sample has 2 item(s), Send sent 0']);
  const emptied = structuredClone(BULK_SAMPLE);
  emptied.scores[0].value = {};
  assert.deepEqual(compareSentBody(BULK_SAMPLE, emptied, BULK_DOCS), ['Send left out scores.value.rating']);
});

test('an optional documented field may start in the picker; a required one may not', () => {
  const sent = structuredClone(BULK_SAMPLE);
  delete sent.scores[1].notes; // optional: in the picker until the reader adds it
  delete sent.scores[0].score_source;
  assert.deepEqual(compareSentBody(BULK_SAMPLE, sent, BULK_DOCS), []);
  delete sent.source_id;
  assert.deepEqual(compareSentBody(BULK_SAMPLE, sent, BULK_DOCS), ['Send left out source_id']);
});

test('documented and hidden fields the sample lacks may be sent; numbers and booleans keep their type', () => {
  const sample = { name: 'x', limit: 3, run: true };
  const docs = { name: { required: true }, limit: { required: false }, run: { required: false }, description: { required: false } };
  assert.deepEqual(compareSentBody(sample, { ...sample, description: '', model_type: 'GenerativeLLM' }, docs, { model_type: 'GenerativeLLM' }), []);
  assert.deepEqual(compareSentBody(sample, { ...sample, limit: '3', run: 'true' }, docs), [
    'limit is "3", the sample\'s number is 3',
    'run is "true", the sample\'s boolean is true',
  ]);
});

test('a free-form object keeps every key the sample fills, and gains none', () => {
  const sample = { label_id: 'l', value: { rating: 4 } };
  const docs = { label_id: { required: true }, value: { required: true } };
  assert.deepEqual(compareSentBody(sample, { label_id: 'l', value: {} }, docs), ['Send left out value.rating']);
  assert.deepEqual(compareSentBody(sample, { label_id: 'l', value: { rating: 4, extra: 1 } }, docs), ['Send added value.extra, which the page does not document there']);
  assert.deepEqual(compareSentBody(sample, { label_id: 'l', value: 'x' }, docs), ['value is "x", not an object']);
});
