// Value lists, defaults, minItems, query ranges and cited status waivers on the committed pages.
// Ruling 77 (2026-10-22): value lists and defaults are the truth gate's (an allowlist): the generator
// renders them from code facts, and any other wording is in no ledger. The vocabulary checks these
// tests once pinned (list words, the literal dashboard check) are gone; each case below now asserts the
// truth gate's message on the committed page. Launch-review findings (r4 docs r3 verify2): updatepersona and createpersona said "The dashboard
// offers `American`, ..." for lists that are the backend's unenforced Persona.*Choices (the dashboard
// offers 51 lower-case accents); and the verifier's own plants passed: "Values:" restored on accent,
// scenario_ids [] on createruntest (the swagger has no minItems), default="api" on create-score, a
// "1 to 1000" range in list-labels' Try it limit (the backend caps it at 500), and alias prose such as
// "`projectId` works too". The broader list check then found list-dataset-evals documenting
// eval_type `preset` (no branch handles it; the list comes back empty) and gettestexecutiondetails
// documenting filter_op `not_in_between` and filter_type `list` (the code reads `not_between` and
// `categorical`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkHandled } from './value-lists.mjs';
import { problemsFor } from './page-fixture.mjs';
import { checkContracts, checkEvidence, loadEvidence, loadViews, readContractPages } from '../../../scripts/tools/api-contract-check.mjs';
import { loadBackendSource } from '../../../scripts/tools/api-backend-source.mjs';
import { requestsFromReference } from './request-contract.mjs';
import { contractsFromReference, schemaLookupFromReference } from './backend-contract.mjs';
import { readPageContract } from './page-contract.mjs';
import { requestClaims } from './page-request.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const API = 'src/pages/docs/api/';
const b = loadBackendSource({ root: ROOT });
const ctx = { contracts: contractsFromReference(b.doc), lookup: schemaLookupFromReference(b.doc), requests: requestsFromReference(b.doc), views: loadViews(ROOT).pages, evidence: loadEvidence(ROOT) };

/** Problems for one page of the committed tree with `edit` applied to its source ('' when clean). */
function check(rel, edit = (s) => s, evidence = ctx.evidence.pages[API + rel] || {}) {
  const file = API + rel;
  const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const text = edit(source);
  assert.ok(edit === check.same || text !== source, `${rel}: the edit changed nothing`);
  return problemsFor(rel, text, { evidence: { ...ctx.evidence, pages: { ...ctx.evidence.pages, [file]: evidence } } });
}
check.same = (s) => s;
const swap = (from, to) => (s) => s.replace(from, to);

test('handled values: each value must be quoted in a proof needle', () => {
  assert.deepEqual(checkHandled('w', { handled: ['user'], proof: [{ needle: 'elif eval_type == "user":' }] }), []);
  assert.match(checkHandled('w', { handled: ['user', 'preset'], proof: [{ needle: 'elif eval_type == "user":' }] }).join(), /"preset" is not quoted in any proof needle/);
  assert.match(checkHandled('w', { handled: [] }).join(), /non-empty/);
});

test('the persona pages render the cited reference lists, and the r4 verify2 to verify3 plants fail', () => {
  for (const rel of ['personas/createpersona.mdx', 'personas/updatepersona.mdx']) assert.equal(check(rel, check.same), '', rel);
  const accent = 'Suggested values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`. This endpoint does not check the values.';
  assert.match(check('personas/createpersona.mdx', swap(accent, 'Values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`.')), /accent: "Values: `American`.*is a generator template, but from the code facts the generator renders "Suggested values: `American`/);
  for (const lead of ['The dashboard offers', 'The persona creation flow offers']) {
    assert.match(check('personas/createpersona.mdx', swap(accent, `${lead} \`American\`, \`Australian\`, \`Indian\`, \`Canadian\` and \`Neutral\`. This endpoint does not check the values.`)), /accent: .*names `American`, `Australian`, `Indian`, `Canadian`, `Neutral`: this field's value list comes only from the generator/);
  }
  assert.match(check('personas/updatepersona.mdx', swap('Suggested values: `male`, `female`.', 'Suggested values: `male`, `female`, `other`.')), /gender: "Suggested values: `male`, `female`, `other`" is a generator template/);
});

test('handled lists on list-dataset-evals and the test-execution filters; preset and not_in_between fail', () => {
  assert.equal(check('dataset-evals/list-dataset-evals.mdx', check.same), '');
  assert.equal(check('test-executions/gettestexecutiondetails.mdx', check.same), '');
  assert.match(check('dataset-evals/list-dataset-evals.mdx', swap('Recognised values: `user`, `previously_configured`.', 'Recognised values: `preset`, `user`, `previously_configured`.')), /eval_type: "Recognised values: `preset`, `user`, `previously_configured`" is a generator template/);
  assert.match(check('test-executions/gettestexecutiondetails.mdx', swap('`between`, `not_between`', '`between`, `not_in_between`')), /query\.filters: the generator renders "Recognised `filter_op` values: [^"]*`not_between`\." from the code facts, and the description does not have it/);
  assert.match(check('personas/listpersonas.mdx', swap('Values: `voice`, `text`. Any other value answers 400.', 'Values: `voice`, `text`, `chat`. Any other value answers 400.')), /simulation_type: "Values: `voice`, `text`, `chat`" is a generator template/);
});

test('minItems, a default= attribute, a stated query range and alias prose are compared', () => {
  assert.match(check('run-tests/createruntest.mdx', swap('"scenario_ids": ["550e8400-e29b-41d4-a716-446655440025"]', '"scenario_ids": []')), /scenario_ids: sends 0 item\(s\); the backend requires at least 1/);
  assert.match(check('annotations/scores/create-score.mdx', swap('<ParamField body="score_source" type="string">', '<ParamField body="score_source" type="string" default="api">')), /score_source: default="api", but the code default is "human"/);
  const attr = requestClaims('<ParamField body="score_source" type="string" default="api">\n  Origin.\n</ParamField>');
  assert.equal(attr[0].claim.default, 'api');
  assert.match(check('annotations/labels/list-labels.mdx', swap('Results per page, 1 to 500', 'Results per page, 1 to 1000')), /Try it parameter limit: states a maximum of 1000; the backend's is 500/);
  assert.match(check('custom-eval-configs/list-configs-filtered.mdx', swap('<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    `projectId` works too.\n')), /projectId/);
});

test('a status the scan reaches is waived only by a cited sent:false', () => {
  const rel = 'annotations/queues/update-queue.mdx';
  assert.equal(check(rel, check.same), '');
  const { statuses, ...rest } = ctx.evidence.pages[API + rel];
  assert.match(check(rel, check.same, rest), /status 402: the handler can send it, but the page does not document it/);
  assert.match(check(rel, swap('<ParamField name="403" type="Forbidden">', '<ParamField name="402" type="Payment Required">x</ParamField>\n  <ParamField name="403" type="Forbidden">')), /status 402: the view does not send it/);
  const pages = readContractPages(ROOT);
  const bare = { pages: { [API + rel]: { statuses: { 402: { sent: false } } } } };
  assert.match(checkEvidence(bare, pages, null).join('\n'), /status 402: no why/);
});
