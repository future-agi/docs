// The mirror rules of fix round 2 (r4 docs r3 verify4, three P3s): a field said to be ignored that
// the handler reads (ignored-claims.mjs), "does not check the values" on a field the backend checks
// (value-lists.mjs), and a default worded "When omitted, `x` is used" (default-claims.mjs). Each
// verifier plant is applied to the committed page here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContracts, loadEvidence, loadViews } from '../../../scripts/tools/api-contract-check.mjs';
import { loadBackendSource } from '../../../scripts/tools/api-backend-source.mjs';
import { requestsFromReference } from './request-contract.mjs';
import { contractsFromReference, schemaLookupFromReference } from './backend-contract.mjs';
import { readPageContract } from './page-contract.mjs';
import { readPageRequest } from './page-request.mjs';
import { compareIgnoredReads, wholeIgnoreSentences } from './ignored-claims.mjs';
import { statedDefaults } from './default-claims.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const API = 'src/pages/docs/api/';
const b = loadBackendSource({ root: ROOT });
const ctx = { contracts: contractsFromReference(b.doc), lookup: schemaLookupFromReference(b.doc), requests: requestsFromReference(b.doc), views: loadViews(ROOT).pages, evidence: loadEvidence(ROOT) };

/** Problems for one committed page with one exact replacement applied ('' when clean). */
function check(rel, from = null, to = null) {
  const file = API + rel;
  let text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  if (from !== null) {
    assert.equal(text.split(from).length - 1, 1, `${rel}: ${from}`);
    text = text.replace(from, to);
  }
  const page = { rel: file, ...readPageContract(text, file), request: readPageRequest(text, file) };
  const evidence = { endpointRefs: ctx.evidence.endpointRefs, pages: { [file]: ctx.evidence.pages[file] || {} } };
  return checkContracts([page], ctx.contracts, evidence, null, ctx.lookup, { requests: ctx.requests, views: ctx.views }).problems.join('\n');
}

test('the committed pages these rules read are clean', () => {
  for (const rel of ['annotations/scores/bulk-create-scores.mdx', 'personas/createpersona.mdx', 'personas/updatepersona.mdx', 'run-tests/executeruntest.mdx', 'scenarios/createscenario.mdx', 'eval-tasks/create-eval-task.mdx']) {
    assert.equal(check(rel), '', rel);
  }
});

test('a field the handler reads cannot be said to be ignored (span_notes)', () => {
  const out = check('annotations/scores/bulk-create-scores.mdx', '  Your notes on the item as a whole, saved as your note on the queue item.', '  Accepted but ignored.');
  assert.match(out, /body field span_notes: "Accepted but ignored" says it is ignored, but ScoreViewSet\.bulk_create uses it/);
  // The fields that are ignored keep passing: bulk `notes` (no read), createscenario's
  // add_persona_automatically (no read), executeruntest's select_all (a cited rule).
  assert.equal(check('annotations/scores/bulk-create-scores.mdx'), '');
});

test('only a whole-field ignore claim counts; a case or a part is left to the prose', () => {
  assert.deepEqual(wholeIgnoreSentences('Accepted but ignored. Set `notes` on each item.').map((s) => s.trim().replace(/\.$/, '')), ['Accepted but ignored']);
  for (const s of ['Required when `run_type` is `"historical"`, ignored for `"continuous"`.', 'Unrecognized fields are ignored.', 'Ignored when `kind` is `graph`.']) {
    assert.deepEqual(wholeIgnoreSentences(s), [], s);
  }
  const view = { symbol: 'V.post', bodyContract: { complete: true, reads: ['a', 'b.c'], opaque: ['d'] } };
  const said = (path) => ({ path, description: 'This field has no effect.' });
  assert.equal(compareIgnoredReads([said('a'), said('b'), said('d.e'), said('z')], view).length, 3);
  assert.deepEqual(compareIgnoredReads([said('a')], view, { a: { rule: 'r' } }), []);
  assert.equal(compareIgnoredReads([said('a')], { symbol: 'V.post', bodyContract: { complete: false }, bodySeen: ['a'] }).length, 1);
  assert.deepEqual(compareIgnoredReads([said('a')], { symbol: 'V.post' }), []);
});

test('"does not check the values" fails on a field the backend checks (createpersona gender)', () => {
  const out = check('personas/createpersona.mdx', '    Values: `male`, `female`.\n', '    Suggested values: `male`, `female`. This endpoint does not check the values.\n');
  assert.match(out, /body field gender: says "does not check", but the backend checks it \(only "male", "female" are accepted\)/);
  // updatepersona's gender is not validated (PersonaSerializer has no validator), so it may say so.
  assert.equal(check('personas/updatepersona.mdx'), '');
});

test('a default worded "When omitted, `x` is used" is read and compared (createpersona tone)', () => {
  const alone = check('personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`. When omitted, `formal` is used.');
  assert.match(alone, /body field tone: documents default "formal", but the backend default is "casual"/);
  const pair = check('personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`. When omitted, `formal` is used.');
  assert.match(pair, /body field tone: states two defaults, "casual" and "formal"/);
});

test('the default wordings, in order; a documented field in a code span is not a value', () => {
  const names = new Set(['personas']);
  assert.deepEqual(statedDefaults('When omitted, `formal` is used.'), ['`formal`']);
  assert.deepEqual(statedDefaults('If not provided, it is `10`. Defaults to `5`.'), ['`10`', '`5`']);
  assert.deepEqual(statedDefaults('`neutral` is used when absent.'), ['`neutral`']);
  assert.deepEqual(statedDefaults('Uses `casual` if omitted.'), ['`casual`']);
  assert.deepEqual(statedDefaults('If you leave it out, `v1` is used.'), ['`v1`']);
  assert.deepEqual(statedDefaults('Falls back to `true` when not sent.'), ['`true`']);
  assert.deepEqual(statedDefaults('Defaults to `turing_large` when omitted.'), ['`turing_large`']);
  assert.deepEqual(statedDefaults('Uses `casual` by default.'), ['`casual`']);
  assert.deepEqual(statedDefaults('By default, it is `10`.'), ['`10`']);
  assert.deepEqual(statedDefaults('The branch to build (default `main`).'), ['`main`']);
  assert.deepEqual(statedDefaults('Includes `archived` items by default.'), []);
  assert.deepEqual(statedDefaults('When omitted, `personas` is used.', names), []);
  for (const s of ['When omitted, all project spans are eligible.', 'When `x` is used, the run stops.', 'If omitted, existing rows and columns are used as context.']) {
    assert.deepEqual(statedDefaults(s), [], s);
  }
});
