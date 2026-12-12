// Ruling 105 (DOCS-API-SWEEP after verify3 round 2): generated wrapper and path-id sentences, no
// tautologies, the ledger review hash, and the plants the verifier missed at 271c50d42, on small pages
// and on the committed ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTruth } from './truth-gate.mjs';
import { evidenceChildProblems, holdsSentence, responseHoldsFacts, wrapperOf } from './response-holds.mjs';
import { isTautology } from './tautology.mjs';
import { checkPathIdEntries, pathIdFacts } from './path-ids.mjs';
import { isTemplateShaped, modelWords, pathIdSentence, renderTemplates } from './templates.mjs';
import { checkReviews, entryHash, readVerifierRuns, signReviews } from './ledger-review.mjs';
import { pageMarkupProblems } from './page-markup.mjs';
import { normaliseSentence, sentenceHash } from './page-text.mjs';
import { backend, committed, edited } from './page-fixture.mjs';

const obj = (keys) => ({ kind: 'object', props: Object.fromEntries(keys.map((k) => [k, { kind: 'string' }])), required: [] });
const cite = { file: 'futureagi/x.py', lines: [1, 1], token: 'x = 1' };
const ledgerOf = (rows) => ({ commit: 'abc', sentences: Object.fromEntries(rows.map(([text, at, basis = 'reviewed', c = [cite]]) => { const t = normaliseSentence(text); return [sentenceHash(t), { text: t, basis, at, cite: c }]; })) });
const REL = 'src/pages/docs/api/x/page.mdx';
const respPage = (inner) => `---\ntitle: "T"\ndescription: "D."\n---\n\n<ApiSection title="Response" status={200}>\n${inner}\n</ApiSection>\n`;
const truth = (source, facts, rows = []) => checkTruth([{ rel: REL, source, fields: new Map(), handlerClass: 'QueueView' }], () => facts, ledgerOf([['T', ['x/page.mdx#title']], ['D', ['x/page.mdx#description']], ...rows])).problems.join('\n');

test('a wrapper Response field: the generated sentence lists every declared child', () => {
  assert.deepEqual(wrapperOf(obj(['added', 'errors'])), { mode: 'object', keys: ['added', 'errors'], maybe: [] });
  assert.deepEqual(wrapperOf({ kind: 'array', items: obj(['id']) }), { mode: 'item', keys: ['id'], maybe: [] });
  assert.deepEqual(wrapperOf({ kind: 'map', values: obj(['id']) }), { mode: 'value', keys: ['id'], maybe: [] });
  assert.equal(wrapperOf({ kind: 'object', props: null }), null, 'a free-form object declares no children');
  assert.equal(wrapperOf({ kind: 'array', items: { kind: 'string' } }), null);
  assert.equal(holdsSentence({ mode: 'object', keys: ['scores', 'errors'] }), 'Holds: `scores`, `errors`');
  const facts = responseHoldsFacts([{ fields: [{ path: 'result' }, { path: 'result.scores' }] }], obj(['status', 'result']).props && { kind: 'object', props: { status: { kind: 'boolean' }, result: obj(['scores', 'errors']) } });
  assert.deepEqual([...facts.keys()], ['response.result']);
  const f = new Map([['response.result', { holds: { mode: 'object', keys: ['scores', 'errors'] } }]]);
  // bulk-create-scores: "The scores." over {scores, errors}, errors undocumented.
  const omits = truth(respPage('<ResponseField name="result" type="object">Holds: `scores`.</ResponseField>'), f, [['Holds: `scores`', ['x/page.mdx#response.result']]]);
  assert.match(omits, /the generator renders "Holds: `scores`, `errors`\." from the code facts, and the description does not have it/);
  assert.match(omits, /"Holds: `scores`" is a generator template/);
  assert.equal(truth(respPage('<ResponseField name="result" type="object">Holds: `scores`, `errors`.</ResponseField>'), f), '');
  // delete-queue: "The archived queue." as a gloss beside the generated sentence.
  const gloss = truth(respPage('<ResponseField name="result" type="object">The archived queue. Holds: `scores`, `errors`.</ResponseField>'), f, [['The archived queue', ['x/page.mdx#response.result'], 'gloss']]);
  assert.match(gloss, /"The archived queue" is a gloss on a wrapper field/);
  // From the Reference data a free-form object is unverifiable (reported); from the swagger a Holds there fails.
  const sections = [{ fields: [{ path: 'model_details' }] }];
  const root = { kind: 'object', props: { model_details: { kind: 'object', props: null } } };
  assert.deepEqual([...responseHoldsFacts(sections, root, true)], [['response.model_details', { freeform: true }]]);
  assert.deepEqual([...responseHoldsFacts(sections, root, false)], []);
  const freeform = respPage('<ResponseField name="model_details" type="object">Holds: `provider`.</ResponseField>');
  assert.equal(truth(freeform, new Map([['response.model_details', { freeform: true }]])), '');
  assert.match(truth(freeform, new Map()), /"Holds: `provider`" is a generator template, and no code fact stands behind it/);
  // A hand-written Holds where the code declares no children is a template the generator does not render.
  assert.match(truth(respPage('<ResponseField name="note" type="string">Holds: `a`.</ResponseField>'), new Map()), /"Holds: `a`" is a generator template, and no code fact stands behind it/);
});

test('a child of an inline evidence object is quoted in the cited return literal', () => {
  const response = { shape: { object: { status: 'boolean', result: { object: { deleted: 'boolean', archived: 'boolean', queue_id: 'string' } } } }, proof: [{ needle: '{"deleted": True, "archived": True, "queue_id": str(instance.pk)}' }, { needle: 'response[RESULT_KEY_NAME] = result' }] };
  assert.deepEqual(evidenceChildProblems('d.mdx', response), []);
  const invented = { ...response, shape: { object: { status: 'boolean', result: { object: { deleted: 'boolean', restored: 'boolean' } } } } };
  assert.match(evidenceChildProblems('d.mdx', invented).join(), /result\.restored is a child of an inline object, and no proof needle of the response quotes "restored"/);
  // DRF's paginator keys come from the framework when a proof cites the paginator.
  const page = { shape: { object: { status: 'boolean', result: { object: { count: 'integer', next: 'any', results: 'any', current_page: 'integer' } } } }, proof: [{ symbol: 'ExtendedPageNumberPagination.get_paginated_response', needle: 'response.data["current_page"] = current_page' }] };
  assert.deepEqual(evidenceChildProblems('p.mdx', page), []);
});

test('no tautologies: a field sentence of its name, type or class words only', () => {
  // verify3 round 2, finding 7, and the round-1 rewrites it named.
  assert.ok(isTautology('Bulk annotation result', 'response.result', 'object', ['BulkAnnotationResultSerializer']));
  assert.ok(isTautology('The queue ID', 'response.queue_id', 'string'));
  assert.ok(isTautology('Message', 'response.result.message', 'string'));
  assert.ok(isTautology('UUID of the label', 'response.results.id', 'string', ['UUIDField', 'AnnotationsLabelsViewSet']));
  assert.ok(isTautology('Annotate detail result', 'response.result', 'object', ['QueueItemViewSet', 'AnnotateDetailSerializer']));
  assert.ok(isTautology('Item UUID', 'tryit.path.item_id', 'UUID'));
  assert.ok(isTautology('The', 'body.name', 'string'), 'no content word at all');
  // Something added: a word outside the names, or a value in a code span.
  assert.ok(!isTautology('Confirmation message', 'response.result', 'string'));
  assert.ok(!isTautology('`true` when the request succeeded', 'response.status', 'boolean'));
  assert.ok(!isTautology('`voice` or `text`', 'response.agent_type', 'string'));
  assert.ok(!isTautology('Overall completion percentage (0–100)', 'response.result.progress_pct', 'integer'));
  assert.ok(!isTautology('Queue status', 'description', ''), 'a page description is not a field slot');
  // In the gate, at the slot, whatever the basis.
  const p = truth(respPage('<ResponseField name="queue_id" type="string">The queue ID.</ResponseField>'), new Map(), [['The queue ID', ['x/page.mdx#response.queue_id'], 'reviewed']]);
  assert.match(p, /"The queue ID" only restates the field's name, type or class/);
});

test('a looked-up path parameter: the sentence is generated from the cited lookup', () => {
  assert.equal(modelWords('AnnotationQueue'), 'annotation queue');
  assert.equal(modelWords('TTSVoice'), 'TTS voice');
  assert.equal(pathIdSentence('QueueItem'), 'The ID of the queue item');
  assert.deepEqual(renderTemplates({ pathId: 'Dataset' }), ['The ID of the dataset']);
  assert.ok(isTemplateShaped('UUID of the dataset to update', 'path.dataset_id'), 'the path lead is reserved in a path slot');
  assert.ok(isTemplateShaped('The ID of the queue', 'tryit.path.queue_id'));
  assert.ok(!isTemplateShaped('The ID of the deleted queue', 'response.queue_id'), 'not outside a path slot');
  const good = { item_id: { model: 'QueueItem', why: 'w', proof: [{ needle: 'item = QueueItem.objects.get(' }, { needle: 'pk=pk,' }] } };
  assert.deepEqual(checkPathIdEntries('p.mdx', good, '/q/{queue_id}/items/{item_id}/'), []);
  // datasets/add-empty-rows before ruling 105: a new row's `id=uuid.uuid4()` proves no lookup.
  const newRow = { id: { model: 'Dataset', why: 'w', proof: [{ needle: 'id=uuid.uuid4(), dataset=dataset, order=max_order + 1 + i' }] } };
  assert.match(checkPathIdEntries('a.mdx', newRow, '/develops/{id}/add_empty_rows/').join(), /no proof needle names Dataset/);
  const noLookup = { id: { model: 'Dataset', why: 'w', proof: [{ needle: 'dataset = Dataset.objects.first()' }] } };
  assert.match(checkPathIdEntries('a.mdx', noLookup, '/develops/{other}/x/').join(), /has no path parameter id/);
  assert.match(checkPathIdEntries('a.mdx', { other: noLookup.id }, '/develops/{other}/x/').join(), /no proof needle carries the lookup/);
  assert.deepEqual([...pathIdFacts(good).keys()], ['path.item_id', 'tryit.path.item_id']);
  // A gloss beside the generated sentence fails; so does a hand sentence in its place.
  const f = new Map([['path.item_id', { pathId: 'QueueItem' }]]);
  const src = (t) => `---\ntitle: "T"\ndescription: "D."\n---\n\n<ApiSection title="Path parameters">\n<ParamField path="item_id" type="UUID" required>${t}</ParamField>\n</ApiSection>\n`;
  assert.equal(truth(src('The ID of the queue item.'), f), '');
  assert.match(truth(src('The ID of the queue item. Item UUID.'), f, [['Item UUID', ['x/page.mdx#path.item_id'], 'gloss']]), /"Item UUID" is a gloss on a path parameter the handler looks up/);
  assert.match(truth(src('UUID of the item to skip.'), f), /the generator renders "The ID of the queue item\."/);
});

test('every ledger entry is reviewed: its content hash is in the review record', () => {
  const ledger = ledgerOf([['Confirmation message', ['a.mdx#response.result']], ['Holds nothing', ['b.mdx#note']]]);
  const signed = signReviews(ledger, {}, 'writer:docs-api-sweep');
  assert.deepEqual(checkReviews(ledger, signed).problems, []);
  // A new sentence, a moved location, a changed citation: a new hash no review covers.
  const planted = ledgerOf([['Confirmation message', ['a.mdx#response.result']], ['Holds nothing', ['b.mdx#note']], ['The archived queue', ['d.mdx#response.result'], 'gloss']]);
  assert.match(checkReviews(planted, signed).problems.join(), /"The archived queue" \(d\.mdx#response\.result\) is not reviewed/);
  const moved = ledgerOf([['Confirmation message', ['a.mdx#response.result', 'c.mdx#response.result']], ['Holds nothing', ['b.mdx#note']]]);
  const r = checkReviews(moved, signed).problems.join('\n');
  assert.match(r, /"Confirmation message" .* is not reviewed/);
  assert.match(r, /reviews no current entry \(stale/);
  const recited = structuredClone(ledger);
  Object.values(recited.sentences)[0].cite = [{ ...cite, lines: [9, 9] }];
  assert.notEqual(entryHash(Object.values(recited.sentences)[0]), entryHash(Object.values(ledger.sentences)[0]));
  // Independent review: required only with --require-independent.
  assert.match(checkReviews(ledger, signed, { requireIndependent: true }).problems.join(), /reviewed by writer:docs-api-sweep only; an independent verifier has not read it/);
  const verified = { ...signed, reviews: Object.fromEntries(Object.entries(signed.reviews).map(([k, v]) => [k, { ...v, by: 'verifier:vfy7' }])) };
  assert.deepEqual(checkReviews(ledger, verified, { requireIndependent: true }).problems, []);
  assert.equal(checkReviews(ledger, verified).stats.independent, 2);
});

test('a field description ends in a full stop, with no space before its closing tag', () => {
  assert.match(pageMarkupProblems('p.mdx', '<ResponseField name="livekit_url" type="string">LiveKit URL. </ResponseField>\n').join(), /ends in a space/);
  assert.match(pageMarkupProblems('p.mdx', '<ParamField path="item_id" type="UUID">The queue item ID</ParamField>\n').join(), /ends without a full stop/);
  assert.deepEqual(pageMarkupProblems('p.mdx', '<ResponseField name="x" type="string">`true`.</ResponseField>\n<ResponseField name="y" type="string"></ResponseField>\n'), []);
});

// The verifier's plants at 271c50d42 (C-DOCS-API-SWEEP-r2-verify3.json) on the committed pages, with the
// ledger edits a plant makes; the review record is left out (problemsFor reads none), so each is caught by
// the structural checks alone, as if a careless reviewer had signed it.
test('verify3 round 2 plants fail on the committed pages without the review record', () => {
  // vf6-serializer-class-gloss-merge: the result of merge-dataset as "The merged dataset."
  const merge = edited('datasets/merge-dataset.mdx', '<ResponseField name="result" type="object">Holds:', '<ResponseField name="result" type="object">The merged dataset. Holds:');
  assert.match(merge, /"The merged dataset" is not generated and not in/);
  // vf6-created-at-last-modified-gloss: created_at as "Last-modified timestamp." (a ledger entry would
  // fail gloss-words: tested in gloss-words.test.mjs; here the page alone).
  assert.match(edited('agent-definitions/getagentdefinition.mdx', '\n  <ResponseField name="created_at" type="datetime">Creation timestamp.', '\n  <ResponseField name="created_at" type="datetime">Last-modified timestamp.'), /"Last-modified timestamp" is not generated and not in|"Last-modified timestamp" is in docs-truth\/sentences.json for/);
  // vf6-flow-offers-reviewed-accent-keep-suggested: a UI sentence beside the generated list.
  assert.match(edited('personas/createpersona.mdx', '`Neutral`. This endpoint does not check the values.', '`Neutral`. This endpoint does not check the values. The persona creation flow offers the same five.'), /"The persona creation flow offers the same five" is not generated and not in/);
  // A tautology with its own ledger entry, as a gloss and as a reviewed sentence: refused by its words.
  for (const basis of ['gloss', 'reviewed']) {
    const ledger = structuredClone(backend().ledger);
    const loc = 'annotations/queues/delete-queue.mdx#response.result.queue_id';
    ledger.sentences[sentenceHash('The queue ID')] = { text: 'The queue ID', basis, at: [loc], cite: [{ file: 'futureagi/model_hub/views/annotation_queues.py', lines: [3250, 3250], token: '"queue_id"' }] };
    const old = Object.entries(ledger.sentences).find(([, e]) => e.text === 'UUID of the queue');
    old[1].at = old[1].at.filter((l) => l !== loc);
    if (!old[1].at.length) delete ledger.sentences[old[0]];
    assert.match(edited('annotations/queues/delete-queue.mdx', '<ResponseField name="queue_id" type="string">UUID of the queue.', '<ResponseField name="queue_id" type="string">The queue ID.', { ledger }), /"The queue ID" only restates the field's name, type or class/, basis);
  }
  // The committed pages the plants edit pass.
  for (const rel of ['datasets/merge-dataset.mdx', 'agent-definitions/getagentdefinition.mdx', 'personas/createpersona.mdx', 'annotations/queues/delete-queue.mdx', 'annotations/items/skip-item.mdx', 'annotations/scores/bulk-create-scores.mdx']) assert.equal(committed(rel), '', rel);
});

// Launch review (verify after ruling 105, finding 3, P2): `--sign verifier:<run> --only <hashes>` recorded
// 0 reviews over a ledger the writer had signed, so --require-independent could never pass.
test('a verifier signature replaces the writer review of the entries it names, and only those', () => {
  const ledger = ledgerOf([['Confirmation message', ['a.mdx#response.result']], ['Holds nothing', ['b.mdx#note']], ['Third entry', ['c.mdx#note']]]);
  const hashes = Object.values(ledger.sentences).map(entryHash);
  const writer = signReviews(ledger, {}, 'writer:docs-api-sweep');
  assert.equal(checkReviews(ledger, writer).stats.independent, 0);
  const one = signReviews(ledger, writer, 'verifier:vp8', new Set([hashes[0], 'f'.repeat(64)]));
  assert.deepEqual(one.signed, [hashes[0]]);
  assert.deepEqual(one.unknown, ['f'.repeat(64)]);
  assert.equal(one.reviews[hashes[0]].by, 'verifier:vp8');
  assert.equal(one.reviews[hashes[1]].by, 'writer:docs-api-sweep', 'an entry the verifier did not name keeps the writer review');
  const r = checkReviews(ledger, one, { requireIndependent: true });
  assert.equal(r.stats.independent, 1);
  assert.equal(r.problems.length, 2);
  // A writer signing again never overwrites the verifier; a second verifier leaves the first one's review.
  assert.equal(signReviews(ledger, one, 'writer:docs-api-sweep').reviews[hashes[0]].by, 'verifier:vp8');
  assert.equal(signReviews(ledger, one, 'verifier:other', new Set(hashes)).reviews[hashes[0]].by, 'verifier:vp8');
  // A verifier names what it read: no --only, no signature.
  assert.throws(() => signReviews(ledger, writer, 'verifier:vp8'), /signs only the entries it read/);
  // A verdict quotes 16-digit prefixes: a unique prefix signs its entry; a short or unknown one does not.
  const pre = signReviews(ledger, writer, 'verifier:vp8', new Set([hashes[2].slice(0, 16), 'abc', '0'.repeat(16)]));
  assert.deepEqual(pre.signed, [hashes[2]]);
  assert.deepEqual(pre.unknown, ['abc', '0'.repeat(16)]);
  // The JSON written has no bookkeeping keys.
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(one))).sort(), ['$comment', 'ledger', 'reviews']);
});

test('with a verifier runs file only the labels it lists count as independent', () => {
  const ledger = ledgerOf([['Confirmation message', ['a.mdx#response.result']], ['Holds nothing', ['b.mdx#note']]]);
  const all = new Set(Object.values(ledger.sentences).map(entryHash));
  const typed = signReviews(ledger, signReviews(ledger, {}, 'writer:docs-api-sweep'), 'verifier:typed-by-the-writer', all);
  assert.equal(checkReviews(ledger, typed, { requireIndependent: true }).problems.length, 0);
  const runs = readVerifierRuns('# orchestrator-owned\nverifier:vp8\n\n');
  assert.deepEqual([...runs], ['verifier:vp8']);
  const r = checkReviews(ledger, typed, { requireIndependent: true, verifierRuns: runs });
  assert.equal(r.stats.independent, 0);
  assert.match(r.problems.join('\n'), /reviewed by verifier:typed-by-the-writer only; that label is not in the verifier runs file/);
  const listed = checkReviews(ledger, typed, { requireIndependent: true, verifierRuns: new Set(['verifier:typed-by-the-writer']) });
  assert.equal(listed.stats.independent, 2);
});

// Launch review (verify after ruling 105, P3, plant vp7-holds-plus-reviewed-false): delete-queue kept its
// Holds and added "The archived queue." with basis reviewed; the gate refused only a gloss there.
test('a reviewed sentence beside a generated Holds may only add a condition, an order, a page or null', () => {
  const rel = 'annotations/queues/delete-queue.mdx';
  const loc = `${rel}#response.result`;
  for (const [text, ok] of [['The archived queue', false], ['The queue that was deleted', false], ['When the queue was already deleted, `archived` is still `true`', true], ['`null` when nothing was archived', true]]) {
    const ledger = structuredClone(backend().ledger);
    ledger.sentences[sentenceHash(text)] = { text, basis: 'reviewed', at: [loc], cite: [{ file: 'futureagi/model_hub/views/annotation_queues.py', lines: [3247, 3247], token: 'x' }] };
    const r = edited(rel, '<ResponseField name="result" type="object">Holds:', `<ResponseField name="result" type="object">${text}. Holds:`, { ledger });
    if (ok) assert.doesNotMatch(r, /names a wrapper field's object again/, text);
    else assert.match(r, /names a wrapper field's object again/, text);
  }
  // The kept sentences on wrapper fields all qualify, so the committed pages pass.
  for (const p of ['annotations/labels/list-labels.mdx', 'annotations/queues/list-queues.mdx', 'datasets/run-prompt/tts-voices.mdx', 'run-tests/gettestexecutions.mdx', 'agent-versions/getversioncallexecutions.mdx', 'custom-eval-configs/list-configs-filtered.mdx', 'annotations/scores/get-scores-for-source.mdx', 'annotations/queues/find-queues-for-source.mdx']) assert.equal(committed(p), '', p);
});
