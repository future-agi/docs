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
import { proseRange, sentences } from './prose-claims.mjs';
import { edited } from './page-fixture.mjs';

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
  const evidence = { endpointRefs: backend.evidence.endpointRefs, pages: { [file]: backend.evidence.pages[file] || {} } };
  return checkContracts([page], backend.contracts, evidence, null, backend.lookup, { requests: backend.requests, views: backend.views }).problems.join('\n');
}

test('the committed pages pass, so every case below fails only because of its edit', () => {
  for (const rel of ['personas/createpersona.mdx', 'annotations/items/assign-items.mdx', 'datasets/add-empty-rows.mdx', 'run-tests/executeruntest.mdx']) {
    assert.equal(contractProblems(rel, 'title:', 'title:'), '', rel);
  }
});

// Ruling 77: value lists, defaults and the select_all wording are the truth gate's. The generator
// renders a cited enum, so a value added or dropped by hand is not generated and not in the ledger.
test('a value list on a field only a validate_* method checks is the generator\'s, from the cited choices', () => {
  const tone = 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.';
  assert.match(edited('personas/createpersona.mdx', tone, tone.replace('`neutral`', '`neutral`, `loud`')), /tone: "Values: `formal`, `casual`, `neutral`, `loud`" is a generator template, but from the code facts the generator renders "Values: `formal`, `casual`, `neutral`."/);
  assert.match(edited('personas/createpersona.mdx', 'Values: `13-17`, `18-25`', 'Values: `18-25`'), /age_group: "Values: `18-25`.*is a generator template/);
});

test('a value named in any other sentence of a restricted field is not generated, whatever the sentence starts with', () => {
  const action = '`remove` removes the listed users. Values: `add`, `set`, `remove`.';
  assert.match(edited('annotations/items/assign-items.mdx', action, '`remove` removes the listed users. `replace` replaces all. Values: `add`, `set`, `remove`.'), /"`replace` replaces all" is not generated and not in docs-truth/);
  assert.deepEqual(sentences('Values: `0.5`, `1.0`. Then more.'), ['Values: `0.5`, `1.0`', 'Then more', '']);
});

test('select_all is ignored structurally: only the generated sentence stands, and any paraphrase fails', () => {
  const now = '<ParamField body="select_all" type="boolean" optional>\n    Accepted but ignored.';
  for (const said of ['Every scenario runs and the ones listed in `scenario_ids` are skipped.', 'When true, all scenarios run, minus the ones in `scenario_ids`.']) {
    assert.match(edited('run-tests/executeruntest.mdx', now, `${now} ${said}`), /the handler never reads this field, so it carries only the generated "Accepted but ignored."/);
  }
  assert.match(edited('run-tests/executeruntest.mdx', now, now.replace('Accepted but ignored.', 'Selects every scenario.')), /the generator renders "Accepted but ignored." from the code facts, and the description does not have it/);
});

test('a Try it sample and a stated range are compared with the cited range', () => {
  assert.match(contractProblems('datasets/add-empty-rows.mdx', 'num_rows: 5', 'num_rows: 500'), /num_rows: 500 is above the backend maximum 100/);
  assert.match(contractProblems('datasets/add-empty-rows.mdx', 'from `1` to `100`', 'from `1` to `1000`'), /num_rows: states a maximum of 1000; the backend's is 100/);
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

// Launch-review finding (r4 docs r3 verify3, P3): a second "Defaults to" sentence, a second stated
// maximum, an alias in new words, a wrong endpoint path or response key in a cross-reference, and a
// flipped 402 condition all passed.
test('a default stated twice in prose, and every stated bound, are compared', () => {
  assert.match(edited('annotations/scores/create-score.mdx', 'Values: `human`, `api`, `auto`, `imported`. Defaults to `human`.', 'Values: `human`, `api`, `auto`, `imported`. Defaults to `human`. Defaults to `human`.'), /"Defaults to `human`." stands 2 times; the generator renders it once/);
  assert.match(contractProblems('annotations/labels/list-labels.mdx', 'A larger value is refused with 400.', 'A larger value is refused with 400. Maximum `1000`.'), /query field limit: states maximums of 500 and 1000|query field limit: states a maximum of 1000; the backend's is 500/);
  assert.equal(contractProblems('run-tests/addevalconfigs.mdx', 'Array of evaluation configuration objects.', 'Array of evaluation configuration objects.'), '', 'defaults in a bulleted sub-field list are the sub-fields\' own');
});

test('an alias is read by its spelling, whatever the words around it', () => {
  assert.ok(proseQueryNames('<ParamField query="project_id" type="string" optional>\n  Sending `projectId` is fine too.\n</ParamField>').includes('projectId'));
  assert.ok(!proseQueryNames('<ParamField query="project_id" type="string">x</ParamField>\n<ResponseField name="projectId" type="string">y</ResponseField>\n`projectId`').includes('projectId'), 'a documented field of its own is not an alias');
  assert.match(contractProblems('custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    Sending `projectId` is fine too.\n'), /projectId/);
});

test('a sentence naming another endpoint: the route and each key it names are checked', () => {
  const ref = 'returns these values in `accent_choices`, each with a display label.';
  assert.match(contractProblems('personas/updatepersona.mdx', '`GET /simulate/api/personas/field-options/` ' + ref, '`GET /simulate/api/personas/field_options/` ' + ref), /names `GET \/simulate\/api\/personas\/field_options\/`, which the backend does not route/);
  assert.match(contractProblems('personas/updatepersona.mdx', ref, 'returns these values in `accent_options`, each with a display label.'), /returns `accent_options`; that is not a key endpointRefs cites/);
  assert.match(contractProblems('personas/updatepersona.mdx', ref, 'returns these values in `language_choices`, each with a display label.'), /names `language_choices` for accent, whose values come from Persona\.AccentChoices/);
});

test('an Errors row that states a condition on a request field must cite its gate, word for word', () => {
  assert.match(contractProblems('annotations/queues/add-label.mdx', '`required` is `true` and your organization', '`required` is `false` and your organization'),
    /the 402 row says "Future AGI Cloud only: `required` is `false`[^"]*"; list it in statusConditions\.402\.sentences/);
  assert.match(contractProblems('annotations/queues/add-label.mdx', '`required` is `true` and your organization', '`required` is `false` and your organization'),
    /statusConditions\.402 lists "Future AGI Cloud only: `required` is `true`/);
});
