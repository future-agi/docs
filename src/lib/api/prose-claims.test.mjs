// Prose claims about request values, path parameter types and prose aliases are compared with the
// backend (src/lib/api/prose-claims.mjs, scripts/tools/api-route-check.mjs).
// Launch-review finding (r2 verify3, P3): ten planted mismatches passed both checks: path parameter
// renames and retypes, value lists on fields only a validate_* method checks, select_all and alias
// paraphrases, an out-of-range num_rows sample, and a query parameter retyped as boolean. Each case
// below is one of those plants (or its sibling), applied in memory to the committed page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkChoices, checkContracts, loadEvidence, loadViews } from '../../../scripts/tools/api-contract-check.mjs';
import { checkRoutes, loadRoutes, readEndpointPages } from '../../../scripts/tools/api-route-check.mjs';
import { loadBackendSource } from '../../../scripts/tools/api-backend-source.mjs';
import { contractsFromReference, schemaLookupFromReference } from './backend-contract.mjs';
import { requestsFromReference } from './request-contract.mjs';
import { readPageContract, proseQueryNames } from './page-contract.mjs';
import { readPageRequest } from './page-request.mjs';
import { compareEnumTokens, proseRange, sentences } from './prose-claims.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const API = 'src/pages/docs/api/';
const b = loadBackendSource({ root: ROOT });
const backend = {
  contracts: contractsFromReference(b.doc), requests: requestsFromReference(b.doc),
  lookup: schemaLookupFromReference(b.doc), views: loadViews(ROOT).pages, evidence: loadEvidence(ROOT),
};

/** Contract problems for one page with `old` replaced by `next` (asserting `old` is there once). */
function contractProblems(rel, old, next) {
  const file = API + rel;
  const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
  assert.equal(source.split(old).length, 2, `${rel}: ${old}`);
  const text = source.replace(old, next);
  const page = { rel: file, ...readPageContract(text, file), request: readPageRequest(text, file) };
  const evidence = { pages: { [file]: backend.evidence.pages[file] || {} } };
  return checkContracts([page], backend.contracts, evidence, null, backend.lookup, { requests: backend.requests, views: backend.views }).problems.join('\n');
}

test('the committed pages pass, so every case below fails only because of its edit', () => {
  for (const rel of ['personas/createpersona.mdx', 'annotations/items/assign-items.mdx', 'datasets/add-empty-rows.mdx', 'run-tests/executeruntest.mdx']) {
    assert.equal(contractProblems(rel, 'title:', 'title:'), '', rel);
  }
});

test('a value list on a field only a validate_* method checks is compared with the cited choices', () => {
  const tone = 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.';
  assert.match(contractProblems('personas/createpersona.mdx', tone, tone.replace('`neutral`', '`neutral`, `loud`')), /tone: documents values formal, casual, neutral, loud, but the backend accepts formal, casual, neutral/);
  assert.match(contractProblems('personas/createpersona.mdx', 'Values: `13-17`, `18-25`', 'Values: `18-25`'), /age_group: documents values 18-25.*accepts 13-17/);
});

test('a value in any sentence that lists backend values must be one, whatever the sentence starts with', () => {
  assert.match(contractProblems('annotations/items/assign-items.mdx', 'or `remove` (remove listed users)', '`remove` (remove listed users), or `replace` (replace all)'), /action: lists `replace`, which the backend refuses \(it accepts add, set, remove\)/);
  const fields = [{ kind: 'body', path: 'run_type', description: 'One of `continuous` or `historical`. Required with `spans_limit` when `historical`.' }];
  const shape = () => ({ kind: 'string', enum: ['continuous', 'historical'] });
  assert.deepEqual(compareEnumTokens(fields, shape, new Set(['spans_limit'])), []);
  assert.equal(compareEnumTokens(fields, shape, new Set()).length, 1);
  assert.deepEqual(sentences('Values: `0.5`, `1.0`. Then more.'), ['Values: `0.5`, `1.0`', 'Then more', '']);
});

test('select_all prose must say the field is ignored and may not describe an exclusion', () => {
  const now = 'Accepted for compatibility, but it does not change selection. When `scenario_ids` is non-empty, exactly those scenarios run; when it is empty, all scenarios run.';
  for (const said of ['Every scenario runs and the ones listed in `scenario_ids` are skipped.', 'When true, all scenarios run, minus the ones in `scenario_ids`.']) {
    assert.match(contractProblems('run-tests/executeruntest.mdx', now, said), /select_all: the page claims exclusion-mode behavior/);
  }
  assert.match(contractProblems('run-tests/executeruntest.mdx', now, 'Selects every scenario.'), /select_all: the backend ignores it; the page must say so/);
});

test('a Try it sample and a stated range are compared with the cited range', () => {
  assert.match(contractProblems('datasets/add-empty-rows.mdx', 'num_rows: 5', 'num_rows: 500'), /num_rows: 500 is above the backend maximum 100/);
  assert.match(contractProblems('datasets/add-empty-rows.mdx', 'must be between `1` and `100`', 'must be between `1` and `1000`'), /num_rows: states a maximum of 1000; the backend's is 100/);
  assert.deepEqual(proseRange('Sampling temperature (`0` to `2`).'), { minimum: 0, maximum: 2 });
  assert.deepEqual(proseRange('Max concurrent sessions. Min `1`, capped by org limit.'), { minimum: 1 });
  assert.equal(proseRange('Name. Max 255 characters.'), null);
});

test('a query parameter is typed as the view\'s query serializer types it', () => {
  const p = '<ParamField query="project_id" type="string" optional>';
  assert.match(contractProblems('custom-eval-configs/list-configs-filtered.mdx', p, p.replace('string', 'boolean')), /query field project_id: typed "boolean"; the backend takes string/);
});

test('every prose form of an alias is read as a query parameter claim', () => {
  // r4 docs r3 verify2 (P3): "`projectId` works too" and "The camelCase form projectId is read as
  // well" passed the check.
  for (const said of ['Also accepts `projectId`.', 'Also accepts projectId.', 'You can also pass `projectId`.', '`projectId` is also accepted.', 'The alias `projectId` works too.',
    '`projectId` works too.', 'The camelCase form projectId is read as well.', 'projectId is accepted too.', 'The camelCase spelling `projectId` is also read.']) {
    assert.deepEqual(proseQueryNames(said), ['projectId'], said);
  }
  for (const plain of ['It also accepts the value in lower case.', 'You can also use the dashboard.', 'Also accepts a comma-separated list.', 'The value is read as well.', 'This form works too.', 'Lower case works too.']) {
    assert.deepEqual(proseQueryNames(plain), [], plain);
  }
});

test('path parameter types follow the backend route, and the method follows the resolved view', () => {
  const { routes } = loadRoutes({ root: ROOT });
  const pages = readEndpointPages(ROOT);
  const rel = `${API}personas/updatepersona.mdx`;
  const page = pages.find((p) => p.rel === rel);
  const run = (edit) => checkRoutes([edit({ ...page, pathFields: page.pathFields.map((f) => ({ ...f })), parameters: page.parameters.map((p) => ({ ...p })) })], routes, backend.views).problems.join('\n');
  assert.equal(run((p) => p), '');
  assert.match(run((p) => { p.pathFields[0].type = 'integer'; return p; }), /path field persona_id is typed "integer"; the backend's \{id\} is a string/);
  assert.match(run((p) => { p.parameters[0].type = 'integer'; return p; }), /Try it's parameter persona_id is typed "integer"/);
  assert.match(run((p) => ({ ...p, method: 'PUT' })), /serves PATCH here \(src\/data\/api\/backend-views.json\); the page documents PUT/);
});

test('a choices-cited enum is re-read from the backend class', () => {
  const claim = { enum: ['formal', 'casual'], choices: { file: 'm.py', symbol: 'Persona.ToneChoices' } };
  const model = 'class Persona(BaseModel):\n    class ToneChoices(models.TextChoices):\n        FORMAL = "formal", "Formal"\n        CASUAL = "casual", "Casual"\n        LOUD = "loud", "Loud"\n\n    name = models.CharField()\n';
  assert.match(checkChoices('w', claim, () => model).join('\n'), /now has formal, casual, loud; the evidence says formal, casual/);
  assert.deepEqual(checkChoices('w', { ...claim, enum: ['formal', 'casual', 'loud'] }, () => model), []);
  assert.match(checkChoices('w', { ...claim, choices: { file: 'm.py', symbol: 'Persona.Gone' } }, () => model).join('\n'), /not a choices class/);
});

test('an empty array where the swagger says minItems 1 is named (ListField allow_empty=False)', async () => {
  const { compareRequestValue } = await import('./request-compare.mjs');
  const shape = { kind: 'object', props: { scenario_ids: { kind: 'array', minItems: 1, items: { kind: 'string', format: 'uuid' } } }, required: ['scenario_ids'] };
  assert.match(compareRequestValue({ scenario_ids: [] }, shape, 'body').join('\n'), /body\.scenario_ids: sends 0 item\(s\); the backend requires at least 1/);
  assert.deepEqual(compareRequestValue({ scenario_ids: ['550e8400-e29b-41d4-a716-446655440025'] }, shape, 'body'), []);
});
