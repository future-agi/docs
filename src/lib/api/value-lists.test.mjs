// Value lists, defaults, minItems, query ranges and cited status waivers on the committed pages.
// Launch-review findings (r4 docs r3 verify2): updatepersona and createpersona said "The dashboard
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
import { checkHandled, compareValueLists, valueTokens, withoutFences } from './value-lists.mjs';
import { checkContracts, checkEvidence, loadEvidence, loadViews, readContractPages } from '../../../scripts/tools/api-contract-check.mjs';
import { loadBackendSource } from '../../../scripts/tools/api-backend-source.mjs';
import { requestsFromReference } from './request-contract.mjs';
import { contractsFromReference, schemaLookupFromReference } from './backend-contract.mjs';
import { readPageContract } from './page-contract.mjs';
import { readPageRequest, requestClaims } from './page-request.mjs';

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
  const page = { rel: file, ...readPageContract(text, file), request: readPageRequest(text, file) };
  return checkContracts([page], ctx.contracts, { endpointRefs: ctx.evidence.endpointRefs, pages: { [file]: evidence } }, null, ctx.lookup, { requests: ctx.requests, views: ctx.views }).problems.join('\n');
}
check.same = (s) => s;
const swap = (from, to) => (s) => s.replace(from, to);

test('a value list on a field nothing restricts needs a cited source; examples and fenced blocks are not lists', () => {
  const field = (description) => [{ kind: 'body', path: 'accent', description }];
  const none = () => null;
  assert.match(compareValueLists(field('Values: `American`, `Neutral`.'), none, none).join(), /nothing in the backend restricts this field/);
  assert.deepEqual(compareValueLists(field('For example `American` or `Neutral`.'), none, none), []);
  assert.deepEqual(compareValueLists(field('Values: `a`, `b`.'), () => ({ enum: ['a', 'b'] }), none), [], 'a backend enum is compared elsewhere');
  assert.equal(withoutFences('A\n```json\n{"values": ["x", "y"]}\n```\nB').includes('values'), false);
  assert.deepEqual(valueTokens('`scores` values: `a`, `null`, `b`', new Set(['scores'])), ['a', 'b']);
});

test('a dashboard sentence fails; a suggested list must equal the cited class and say it is not checked', () => {
  const field = (description) => [{ kind: 'body', path: 'accent', description }];
  const none = () => null;
  assert.match(compareValueLists(field('The dashboard offers `American` and `Neutral`. This endpoint does not check the values.'), none, none).join(), /describes the dashboard/);
  const claim = () => ({ suggested: ['American', 'Neutral'] });
  assert.deepEqual(compareValueLists(field('Suggested values: `American`, `Neutral`. This endpoint does not check the values.'), none, claim), []);
  assert.match(compareValueLists(field('Suggested values: `American`, `Neutral`.'), none, claim).join(), /the field must say so/);
  assert.match(compareValueLists(field('Suggested values: `american`, `Neutral`. Any string.'), none, claim).join(), /the cited suggestions are American, Neutral/);
});

test('handled values: a subset, per lead key in a map; each value must be quoted in a proof needle', () => {
  const field = (description) => [{ kind: 'query', path: 'filters', description }];
  const claim = () => ({ handled: { filter_op: ['equals', 'not_between'] } });
  assert.deepEqual(compareValueLists(field('`filter_op` values: `equals`, `not_between`.'), () => null, claim), []);
  assert.match(compareValueLists(field('`filter_op` values: `equals`, `not_in_between`.'), () => null, claim).join(), /`not_in_between` for filter_op, which the handler does not handle/);
  assert.deepEqual(checkHandled('w', { handled: ['user'], proof: [{ needle: 'elif eval_type == "user":' }] }), []);
  assert.match(checkHandled('w', { handled: ['user', 'preset'], proof: [{ needle: 'elif eval_type == "user":' }] }).join(), /"preset" is not quoted in any proof needle/);
  assert.match(checkHandled('w', { handled: [] }).join(), /non-empty/);
});

test('the persona pages cite the reference lists, and the r4 verify2 plants are caught', () => {
  for (const rel of ['personas/createpersona.mdx', 'personas/updatepersona.mdx']) assert.equal(check(rel, check.same), '', rel);
  const create = fs.readFileSync(path.join(ROOT, API, 'personas/createpersona.mdx'), 'utf8');
  const accent = /Suggested values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`\. This endpoint does not check the values\. [^\n]*/.exec(create)[0];
  assert.match(check('personas/createpersona.mdx', swap(accent, 'Values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`. Voice simulation only.')), /accent: the endpoint does not check these values; the field must say so/);
  assert.match(check('personas/createpersona.mdx', swap(accent, 'The dashboard offers `American`, `Australian`, `Indian`, `Canadian` and `Neutral`. This endpoint does not check the values.')), /accent: .*describes the dashboard/);
  assert.match(check('personas/updatepersona.mdx', swap('Suggested values: `male`, `female`.', 'Suggested values: `male`, `female`, `other`.')), /gender: lists male, female, other; the cited suggestions are male, female/);
});

test('handled lists on list-dataset-evals and the test-execution filters; preset and not_in_between are caught', () => {
  assert.equal(check('dataset-evals/list-dataset-evals.mdx', check.same), '');
  assert.equal(check('test-executions/gettestexecutiondetails.mdx', check.same), '');
  assert.match(check('dataset-evals/list-dataset-evals.mdx', swap('Values: `user`, `previously_configured`.', 'Values: `preset`, `user`, `previously_configured`.')), /`preset`, which the handler does not handle/);
  assert.match(check('test-executions/gettestexecutiondetails.mdx', swap('`between`, `not_between`, `in`, `not_in`.', '`between`, `not_in_between`, `in`.')), /`not_in_between` for filter_op/);
  assert.match(check('test-executions/gettestexecutiondetails.mdx', swap('`boolean`, `categorical`.', '`boolean`, `list`.')), /`list` for filter_type/);
  assert.match(check('personas/listpersonas.mdx', swap('Values: `voice`, `text` (case-insensitive).', 'Values: `voice`, `text`, `chat` (case-insensitive).')), /`chat`, which the backend refuses/);
});

test('minItems, a default= attribute, a stated query range and alias prose are compared', () => {
  assert.match(check('run-tests/createruntest.mdx', swap('"scenario_ids": ["550e8400-e29b-41d4-a716-446655440025"]', '"scenario_ids": []')), /scenario_ids: sends 0 item\(s\); the backend requires at least 1/);
  assert.match(check('annotations/scores/create-score.mdx', swap('<ParamField body="score_source" type="string">', '<ParamField body="score_source" type="string" default="api">')), /score_source: states two defaults, "api" and "human"/);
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
