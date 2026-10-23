// Every API endpoint page documents only query parameters the backend accepts and shows the response
// it sends (scripts/tools/api-contract-check.mjs). The backend side here is the site's REST
// Reference data (the platform swagger at the commit reference.lock.json pins) plus the code-cited
// exceptions in src/data/api/backend-evidence.json; `npm run check:api-contract -- --git <future-agi
// clone>` compares with a live branch and re-reads every citation.
//
// Launch-review findings (r4, P1): list-scores documented page and page_size, list-items and
// list-labels page_size, all refused by the views with 400 "Unknown field."; and 66 pages showed
// {"data": ..., "status": "success"} or a bare object where the view returns
// {"status": true, "result": ...}, with Response sections listing the same wrong fields.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkContracts, checkEvidence, checkLandingPage, checkLandingSource, loadEvidence, loadViews, pythonSymbolSource, readContractPages,
} from '../../../scripts/tools/api-contract-check.mjs';
import { loadBackendSource } from '../../../scripts/tools/api-backend-source.mjs';
import { requestsFromReference } from './request-contract.mjs';
import { contractsFromReference, contractsFromSwagger, opKey, schemaLookupFromReference, schemaLookupFromSwagger } from './backend-contract.mjs';
import { compareShape, comparePage, parseCompactShape } from './contract-compare.mjs';
import { compareRequest } from './request-compare.mjs';
import { readPageContract } from './page-contract.mjs';
import { readPageRequest } from './page-request.mjs';
import { edited, problemsFor } from './page-fixture.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

test('every endpoint page matches the backend contract and the cited exceptions', () => {
  const b = loadBackendSource({ root: ROOT });
  const contracts = contractsFromReference(b.doc);
  const pages = readContractPages(ROOT);
  const r = checkContracts(pages, contracts, loadEvidence(ROOT), null, schemaLookupFromReference(b.doc));
  assert.deepEqual(r.problems, []);
  assert.ok(r.checked >= 145, `only ${r.checked} endpoint pages checked`);
});

test('every endpoint page also matches request bodies, auth headers and statuses', () => {
  const b = loadBackendSource({ root: ROOT });
  const contracts = contractsFromReference(b.doc);
  const pages = readContractPages(ROOT);
  const r = checkContracts(
    pages,
    contracts,
    loadEvidence(ROOT),
    null,
    schemaLookupFromReference(b.doc),
    { requests: requestsFromReference(b.doc), views: loadViews(ROOT).pages },
  );
  assert.deepEqual(r.problems, []);
  assert.equal(r.checked, pages.length);
});

test('the r4 pages: no refused pagination parameter, and the success envelope', () => {
  // Values evaluated in the page's vm context: compared as plain JSON.
  const plain = (v) => JSON.parse(JSON.stringify(v));
  const pages = new Map(readContractPages(ROOT).map((p) => [p.rel.replace('src/pages/docs/api/', ''), p]));
  assert.deepEqual(plain(pages.get('annotations/scores/list-scores.mdx').query), ['source_type', 'source_id', 'label_id', 'annotator_id']);
  for (const rel of ['annotations/items/list-items.mdx', 'annotations/labels/list-labels.mdx']) {
    assert.ok(!pages.get(rel).query.includes('page_size'), rel);
    assert.ok(pages.get(rel).query.includes('limit'), rel);
  }
  const rows = pages.get('datasets/add-empty-rows.mdx');
  assert.deepEqual(plain(rows.example.value), { status: true, result: 'Successfully added 5 empty row(s)' });
  assert.deepEqual(rows.sections[0].fields.map((f) => f.name), ['status', 'result']);
});

// A small swagger with the shapes the r4 findings were about.
const SWAGGER = {
  paths: {
    '/model-hub/scores/': {
      get: {
        parameters: [
          { name: 'page', in: 'query', description: 'A page number within the paginated result set.' },
          { name: 'limit', in: 'query', description: 'Number of results to return per page.' },
          { name: 'source_type', in: 'query' },
        ],
        responses: { 200: { schema: { $ref: '#/definitions/Paged' } } },
      },
    },
    '/model-hub/develops/{dataset_id}/add_empty_rows/': {
      post: { responses: { 200: { schema: { $ref: '#/definitions/Message' } } } },
    },
    '/model-hub/x/{id}/': { delete: { responses: { 204: { description: 'gone' } } } },
  },
  definitions: {
    Message: { type: 'object', required: ['status', 'result'], properties: { status: { type: 'boolean' }, result: { type: 'string' } } },
    Paged: { type: 'object', properties: { count: { type: 'integer' }, results: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' } } } } } },
    Free: { type: 'object' },
    Method: { type: 'object', properties: { score: { type: 'string', readOnly: true } } },
  },
};
const contracts = contractsFromSwagger(SWAGGER);
const lookup = schemaLookupFromSwagger(SWAGGER);
const page = (src) => readPageContract(src, 't.mdx');
const play = (method, endpoint, extra = '') => `<ApiPlayground method="${method}" endpoint="${endpoint}" baseUrl="https://api.futureagi.com" ${extra} />`;
const problems = (src, ev, view) => {
  const p = page(src);
  return comparePage(p, contracts.get(opKey(p.method, p.endpoint)), ev, lookup, view).join('\n');
};

test('a query parameter the backend does not list, or that only its paginator lists, is named', () => {
  const src = (names) => play('GET', '/model-hub/scores/', `parameters={[${names.map((n) => `{ name: "${n}", in: "query" }`).join(',')}]}`) +
    names.map((n) => `\n<ParamField query="${n}" type="string">x</ParamField>`).join('');
  assert.equal(problems(src(['source_type'])), '');
  assert.match(problems(src(['page_size'])), /query parameter page_size: the backend lists no such parameter/);
  assert.match(problems(src(['page'])), /query parameter page: only the paginator lists it/);
  const ev = { query: { page: { proof: [{ file: 'f', symbol: 'S', needle: 'n' }] } } };
  assert.equal(problems(src(['page']), ev), '');
});

test('the page text and Try it must list the same query parameters', () => {
  const src = play('GET', '/model-hub/scores/', 'parameters={[{ name: "source_type", in: "query" }]}') + '\n<ParamField query="page" type="integer">x</ParamField>';
  assert.match(problems(src), /query parameter\(s\) page: in the page text but not in Try it's parameters/);
  assert.match(problems(src), /query parameter\(s\) source_type: in Try it's parameters but not in the page text/);
});

test('the source-derived strict query contract rejects paginator fields and prose aliases', () => {
  const view = { queryContract: { serializer: 'ScoreListQuerySerializer', accepted: ['source_type'] } };
  const src = play('GET', '/model-hub/scores/', 'parameters={[{ name: "page", in: "query" }]}') +
    '\n<ParamField query="page" type="integer">x</ParamField>\nAlso accepts `sourceType`.';
  const result = problems(src, undefined, view);
  assert.match(result, /query parameter page: the backend query serializer ScoreListQuerySerializer does not accept it/);
  assert.match(result, /query parameter sourceType: the backend query serializer ScoreListQuerySerializer does not accept it/);
});

test('the API landing page claims only backend-supported auth, rate-limit, and error behavior', () => {
  const views = loadViews(ROOT);
  assert.deepEqual(checkLandingPage(ROOT, views), []);
  const old = fs.readFileSync(path.join(ROOT, 'src/pages/docs/api/index.mdx'), 'utf8')
    .replace('top-level `code` is `rate_limited`', 'result.code of RATE_LIMITED')
    .replace('Do not assume that `X-RateLimit-*` or `Retry-After` headers are present on API-key requests.', 'Rate-limit responses include a Retry-After header.');
  const oldProblems = checkLandingSource(old, 'fixture', views).join('\n');
  assert.match(oldProblems, /result\.code RATE_LIMITED/);
  assert.match(oldProblems, /Retry-After/);
});

test('every decorated query serializer has a persisted source-derived acceptance set', () => {
  const views = loadViews(ROOT).pages;
  for (const [rel, view] of Object.entries(views)) {
    if (!view.validates?.query) continue;
    assert.ok(view.queryContract, `${rel} has a query serializer but no queryContract`);
    assert.ok(view.queryContract.serializer, `${rel} queryContract has no serializer name`);
    assert.ok(Array.isArray(view.queryContract.accepted), `${rel} queryContract has no accepted fields`);
  }
  const labels = views['src/pages/docs/api/annotations/labels/list-labels.mdx'];
  assert.equal(labels.queryContract.serializer, 'AnnotationLabelsListQuerySerializer');
  assert.ok(labels.queryContract.accepted.includes('limit'));
});

test('r4 round-two semantic claims stay aligned with the verified backend behavior', () => {
  const text = (rel) => fs.readFileSync(path.join(ROOT, 'src/pages/docs/api', rel), 'utf8');
  const landing = text('index.mdx');
  assert.match(landing, /top-level `code` is `rate_limited`/);
  assert.match(landing, /`result` is the human-readable message string/);
  assert.match(landing, /Dataset quota 429 responses use the string `result`/);
  assert.doesNotMatch(landing, /result\.code.*RATE_LIMITED/);

  const cancel = text('test-executions/cancelexecution.mdx');
  assert.doesNotMatch(cancel, /already in a terminal state/i);
  assert.match(cancel, /name="409"/);

  const rerun = text('test-executions/reruncalls.mdx');
  assert.doesNotMatch(rerun, /active state \(`pending`, `running`, or `cancelling`\)/);
  assert.match(rerun, /pending and cancelling/i);
  assert.match(rerun, /repository-harness.*select_all=true.*empty `call_execution_ids`/i);
  assert.match(rerun, /### 202/);

  const create = text('run-tests/createruntest.mdx');
  assert.match(create, /empty `scenario_ids`/);
  assert.match(create, /malformed `evaluations_config`/);
  assert.doesNotMatch(create, /scenarioIds|evaluationsConfig/);

  const execute = readContractPages(ROOT).find((p) => p.rel.endsWith('/run-tests/executeruntest.mdx'));
  assert.equal(execute.example.value.total_scenarios, 1);
  assert.equal(execute.example.value.scenario_ids.length, 1);
  const executeText = text('run-tests/executeruntest.mdx');
  assert.match(executeText, /repository-backed run.*complete saved scenario suite/i);
  assert.match(executeText, /Saved harness environment restart and full simulation rerun queued/);
  assert.match(executeText, /initial response may report `0` when Temporal or a repository-backed restart/i);

  const runs = text('simulation-analytics/runs.mdx');
  assert.match(runs, /"total_pages": 2/);

  for (const rel of [
    'datasets/columns/delete-column.mdx',
    'datasets/columns/update-column-name.mdx',
    'datasets/columns/update-column-type.mdx',
    'datasets/columns/add-static-column.mdx',
    'datasets/columns/add-columns.mdx',
    'datasets/columns/add-multiple-static-columns.mdx',
    'datasets/delete-rows.mdx',
    'datasets/add-empty-rows.mdx',
  ]) assert.match(text(rel), /reported this way, not as a 404/);
  assert.match(text('datasets/delete-rows.mdx'), /unknown row IDs are reported as 400/);
  assert.match(text('datasets/delete-dataset.mdx'), /missing or inaccessible.*400 rather than 404/);
});

test('custom eval config keeps boolean flags and object config values', () => {
  const rel = 'src/pages/docs/api/dataset-evals/create-custom-eval-template.mdx';
  const source = fs.readFileSync(path.join(ROOT, rel));
  const page = readContractPages(ROOT).find((p) => p.rel === rel);
  const fields = new Map(page.request.body.map((field) => [field.path, field]));
  assert.equal(page.request.sample.value.config.proxy_agi, true);
  assert.equal(page.request.sample.value.config.visible_ui, true);
  assert.equal(fields.get('config.proxy_agi').type, 'boolean');
  assert.equal(fields.get('config.visible_ui').type, 'boolean');
  assert.equal(fields.get('config.reverse_output').type, 'boolean');
  assert.equal(fields.get('config.config').type, 'object');

  const b = loadBackendSource({ root: ROOT });
  const contracts = contractsFromReference(b.doc);
  const evidence = loadEvidence(ROOT);
  const targetEvidence = { pages: { [rel]: evidence.pages[rel] } };
  const clean = checkContracts(
    [page],
    contracts,
    targetEvidence,
    null,
    schemaLookupFromReference(b.doc),
    { requests: requestsFromReference(b.doc), views: loadViews(ROOT).pages },
  );
  assert.deepEqual(clean.problems, []);

  for (const [needle, replacement, expected] of [
    ['proxy_agi: true', 'proxy_agi: "true"', /Try it's request body\.config\.proxy_agi: the backend takes boolean/],
    ['body="proxy_agi" type="boolean"', 'body="proxy_agi" type="string"', /body field config\.proxy_agi: typed "string"/],
    ['      <ParamField body="config" type="object">', '      <ParamField body="config" type="string">', /body field config\.config: typed "string"/],
  ]) {
    const mutatedSource = source.toString().replace(needle, replacement);
    const parsed = readPageContract(mutatedSource, rel);
    const request = readPageRequest(mutatedSource, rel);
    const mutated = { rel, ...parsed, request };
    const result = checkContracts(
      [mutated],
      contracts,
      targetEvidence,
      null,
      schemaLookupFromReference(b.doc),
      { requests: requestsFromReference(b.doc), views: loadViews(ROOT).pages },
    );
    assert.match(result.problems.join('\n'), expected, needle);
  }
});

test('request prose defaults, enum values, required validators and samples are checked', () => {
  const b = loadBackendSource({ root: ROOT });
  const contracts = contractsFromReference(b.doc);
  const lookup = schemaLookupFromReference(b.doc);
  const requests = requestsFromReference(b.doc);
  const views = loadViews(ROOT).pages;
  const evidence = loadEvidence(ROOT);
  const pageFor = (rel, source = null) => {
    const file = path.join(ROOT, rel);
    const text = source ?? fs.readFileSync(file, 'utf8');
    const parsed = readPageContract(text, rel);
    return { rel, ...parsed, request: readPageRequest(text, rel) };
  };
  const run = (page) => checkContracts(
    [page],
    contracts,
    { pages: { [page.rel]: evidence.pages[page.rel] } },
    null,
    lookup,
    { requests, views },
  ).problems.join('\n');

  const rel = 'src/pages/docs/api/dataset-evals/create-custom-eval-template.mdx';
  const source = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  assert.equal(run(pageFor(rel, source)), '');
  // Ruling 77: a default is the generator's; a changed one is a template the code facts do not render.
  assert.match(problemsFor(rel.replace('src/pages/docs/api/', ''), source.replace('Defaults to `Futureagi`', 'Defaults to `futureagi`')), /"Defaults to `futureagi`" is a generator template, but from the code facts the generator renders .*"Defaults to `Futureagi`\."/);
  assert.match(run(pageFor(rel, source.replace('name: "my-custom-eval"', 'name: "My Custom Eval"'))), /eval-name validator/);
  assert.match(run(pageFor(rel, source.replace('<ParamField body="criteria" type="string" required>', '<ParamField body="criteria" type="string" optional>'))), /body field criteria: the backend requires it/);

  const addRel = 'src/pages/docs/api/dataset-evals/add-dataset-eval.mdx';
  const addSource = fs.readFileSync(path.join(ROOT, addRel), 'utf8');
  assert.equal(run(pageFor(addRel, addSource)), '');
  assert.match(run(pageFor(addRel, addSource.replace('name: "hallucination-check"', 'name: "Hallucination Check"'))), /eval-name validator/);
});

test('the r4 envelope defect and its Response section are named; the true page passes', () => {
  const ep = '/model-hub/develops/{id}/add_empty_rows/';
  const wrong = play('POST', ep, 'responseExample={{ data: "ok", status: "success" }}') +
    '\n<ApiSection title="Response" status={200}>\n  <ResponseField name="data" type="string">x</ResponseField>\n  <ResponseField name="status" type="string">x</ResponseField>\n</ApiSection>';
  const p = problems(wrong);
  assert.match(p, /the responseExample\.data: not a field of the backend's response/);
  assert.match(p, /the responseExample\.status: the backend sends boolean, the page shows string "success"/);
  assert.match(p, /leaves out result, which the backend always sends/);
  assert.match(p, /the Response section lists data, which the backend's response does not have/);
  assert.match(p, /the Response section types status as "string"; the backend sends boolean/);
  const right = play('POST', ep, 'responseExample={{ status: true, result: "ok" }}') +
    '\n<ApiSection title="Response" status={200}>\n  <ResponseField name="status" type="boolean">x</ResponseField>\n  <ResponseField name="result" type="string">x</ResponseField>\n</ApiSection>';
  assert.equal(problems(right), '');
});

test('status codes and no-body responses', () => {
  assert.match(problems(play('POST', '/model-hub/develops/{id}/add_empty_rows/', 'responseExample={{ status: true, result: "ok" }} responseStatus={201}')),
    /status 201; the backend answers success with 200/);
  assert.match(problems(play('DELETE', '/model-hub/x/{id}/', 'responseExample={{ deleted: true }} responseStatus={204}')), /the backend sends no body here/);
  assert.equal(problems(play('DELETE', '/model-hub/x/{id}/', 'responseStatus={204}')), '');
  const ev = { response: { status: 200, shape: { object: { status: 'boolean', result: 'string' } }, proof: [] } };
  assert.equal(problems(play('DELETE', '/model-hub/x/{id}/', 'responseExample={{ status: true, result: "gone" }}'), ev), '');
});

test('a Markdown 2xx JSON block is checked, and one that does not parse is named', () => {
  const ep = '/model-hub/develops/{id}/add_empty_rows/';
  assert.match(problems(play('POST', ep) + '\n### 200 — ok\n\n```json\n{ "data": "x" }\n```\n'), /the 200 JSON block\.data: not a field/);
  assert.match(problems(play('POST', ep) + '\n### 200 — ok\n\n```json\n{ "result": [...] }\n```\n'), /a 200 JSON block does not parse/);
});

test('drf-yasg artefacts are unknowns, not facts; evidence shapes', () => {
  assert.deepEqual(lookup('Free'), { kind: 'any' });
  assert.deepEqual(lookup('Method').props.score, { kind: 'any' });
  assert.deepEqual(compareShape([1], lookup('Free')), []);
  const paged = parseCompactShape({ schema: 'Paged', extra: { total_pages: 'integer' } }, lookup);
  assert.deepEqual(Object.keys(paged.props), ['count', 'results', 'total_pages']);
  assert.match(compareShape({ results: [{ id: 'a', x: 1 }] }, paged).join(), /results\[0\]\.x: not a field/);
  const map = parseCompactShape({ map: { array: { object: { name: 'string' } } } });
  assert.deepEqual(compareShape({ a: [{ name: 'n' }] }, map), []);
  assert.match(compareShape({ a: [{ name: 1 }] }, map).join(), /\["a"\]\[0\]\.name: the backend sends string/);
  assert.throws(() => parseCompactShape('nonsense'), /unknown shape/);
});

test('pythonSymbolSource finds a method with its decorators, a function and a settings dict', () => {
  const py = [
    'X = 1',
    'REST_FRAMEWORK = {',
    '    "PAGE_SIZE": 10,',
    '}',
    'def helper():',
    '    return {"result": 1}',
    'class V(Base):',
    '    pagination_class = P',
    '',
    '    @validated_request(',
    '        query_serializer=Q,',
    '        framework_query_params=("page", "limit"),',
    '    )',
    '    def list(self, request):',
    '        return super().list(request)',
    '',
    '    @action(detail=True)',
    '    def other(self, request):',
    '        return 1',
    'class W:',
    '    pass',
  ].join('\n');
  assert.match(pythonSymbolSource(py, 'V.list'), /framework_query_params=\("page", "limit"\)[\s\S]*def list/);
  assert.doesNotMatch(pythonSymbolSource(py, 'V.list'), /def other/);
  assert.match(pythonSymbolSource(py, 'V'), /pagination_class = P/);
  assert.match(pythonSymbolSource(py, 'REST_FRAMEWORK'), /"PAGE_SIZE": 10/);
  assert.match(pythonSymbolSource(py, 'helper'), /"result": 1/);
  assert.equal(pythonSymbolSource(py, 'V.missing'), null);
  assert.equal(pythonSymbolSource(py, 'Nope'), null);
});

test('an evidence citation whose code is gone, or a stale entry, fails', () => {
  const pages = [{ rel: 'a.mdx', query: ['page'] }];
  const proof = [{ file: 'futureagi/v.py', symbol: 'V.list', needle: 'framework_query_params=("page", "limit")' }];
  const files = { 'futureagi/v.py': 'class V:\n    @validated_request(framework_query_params=("page", "limit"))\n    def list(self):\n        pass\n' };
  const read = (f) => { if (!(f in files)) throw new Error('missing'); return files[f]; };
  assert.deepEqual(checkEvidence({ pages: { 'a.mdx': { query: { page: { proof } } } } }, pages, read), []);
  const gone = { 'futureagi/v.py': 'class V:\n    def list(self):\n        pass\n' };
  assert.match(checkEvidence({ pages: { 'a.mdx': { query: { page: { proof } } } } }, pages, (f) => gone[f]).join(), /no longer contains/);
  assert.match(checkEvidence({ pages: { 'a.mdx': { query: { limit: { proof } } } } }, pages, read).join(), /the page does not document it/);
  assert.match(checkEvidence({ pages: { 'b.mdx': {} } }, pages, read).join(), /is not an endpoint page/);
  assert.match(checkEvidence({ pages: { 'a.mdx': { query: { page: { proof: [] } } } } }, pages, read).join(), /no proof/);
});

test('a Response section is read with its nesting, and a nested field the backend lacks is named', () => {
  const ep = '/model-hub/scores/';
  const section = (inner) => play('GET', ep, 'responseExample={{ count: 1, results: [{ id: "a" }] }}') +
    `\n<ApiSection title="Response" status={200}>\n  <ResponseField name="count" type="integer">x</ResponseField>\n${inner}\n</ApiSection>`;
  // The collapsible inside the field's body (the older pages' layout) and after it both nest.
  const inBody = '  <ResponseField name="results" type="array">\n    Items.\n    <ApiCollapsible title="Show 1 property">\n      <ResponseField name="id" type="string">x</ResponseField>\n    </ApiCollapsible>\n  </ResponseField>';
  const after = '  <ResponseField name="results" type="array">Items.</ResponseField>\n    <ApiCollapsible title="Show 1 property">\n      <ResponseField name="id" type="string">x</ResponseField>\n    </ApiCollapsible>';
  for (const inner of [inBody, after]) {
    assert.deepEqual(page(section(inner)).sections[0].fields.map((f) => f.path), ['count', 'results', 'results.id']);
    assert.equal(problems(section(inner)), '');
  }
  assert.match(problems(section(after.replace('name="id"', 'name="duration"'))), /lists results\.duration, which the backend's response does not have/);
  assert.match(problems(section(after.replace('name="id" type="string"', 'name="id" type="integer"'))), /types results\.id as "integer"; the backend sends string/);
});

test('the response card never shows a body the page does not give', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(path.join(ROOT, 'src/components/docs/ApiPlayground.astro'), 'utf8');
  assert.doesNotMatch(src, /"status": "success"\\n/);
  assert.match(src, /\/\/ 204 No Content/);
  assert.match(src, /No response example in this panel/);
});

test('runtime body reads reject accepted-but-dropped fields and invalid nested samples', () => {
  const b = loadBackendSource({ root: ROOT });
  const contracts = contractsFromReference(b.doc);
  const requests = requestsFromReference(b.doc);
  const lookup = schemaLookupFromReference(b.doc);
  const views = loadViews(ROOT).pages;
  const evidence = loadEvidence(ROOT);
  const source = fs.readFileSync(path.join(ROOT, 'src/pages/docs/api/datasets/run-prompt/add-run-prompt-column.mdx'), 'utf8');
  const rel = 'src/pages/docs/api/datasets/run-prompt/add-run-prompt-column.mdx';
  const pageFor = (text) => {
    const parsed = readPageContract(text, rel);
    return { rel, ...parsed, request: readPageRequest(text, rel) };
  };
  const run = (page) => checkContracts(
    [page], contracts, { pages: { [rel]: evidence.pages[rel] } }, null, lookup, { requests, views },
  ).problems.join('\\n');

  const badPath = source.replace(/run_prompt_config:\s*\{[\s\S]*?\n\s*\}/, 'temperature: 0.7,\n        max_tokens: 1024');
  assert.match(run(pageFor(badPath)), /request body\.config\.temperature: the handler does not read this value/);
  assert.match(run(pageFor(source.replace('temperature: 0.7', 'temperature: 3'))), /config\.run_prompt_config\.temperature: 3 is above the backend maximum 2/);

  const empty = fs.readFileSync(path.join(ROOT, 'src/pages/docs/api/datasets/create-empty-dataset.mdx'), 'utf8');
  const emptyRel = 'src/pages/docs/api/datasets/create-empty-dataset.mdx';
  const emptyPage = readPageContract(empty, emptyRel);
  const emptyRequest = readPageRequest(empty, emptyRel);
  const emptyBad = { rel: emptyRel, ...emptyPage, request: { ...emptyRequest, body: [...emptyRequest.body, { kind: 'body', path: 'row', name: 'row', type: 'integer', required: false, description: '' }], sample: { ...emptyRequest.sample, value: { ...emptyRequest.sample.value, row: 5 } } } };
  const emptyProblems = checkContracts(
    [emptyBad], contracts, { pages: { [emptyRel]: evidence.pages[emptyRel] || {} } }, null, lookup,
    { requests, views },
  ).problems.join('\\n');
  assert.match(emptyProblems, /request body\.row: the handler does not read this value/);
});

test('query type and backend-sent status omissions are blocking contract mismatches', () => {
  const pages = readContractPages(ROOT);
  const views = loadViews(ROOT).pages;
  const b = loadBackendSource({ root: ROOT });
  const contracts = contractsFromReference(b.doc);
  const requests = requestsFromReference(b.doc);
  const lookup = schemaLookupFromReference(b.doc);
  const evidence = loadEvidence(ROOT);
  const find = (suffix) => pages.find((page) => page.rel.endsWith(suffix));
  const listItems = find('/annotations/items/list-items.mdx');
  const badQuery = { ...listItems, query: listItems.query.map((name) => name === 'status' ? 'status' : name), request: { ...listItems.request, query: listItems.request.query.map((field) => field.path === 'status' ? { ...field, type: 'string' } : field) } };
  const queryProblems = checkContracts(
    [badQuery], contracts, { pages: { [badQuery.rel]: evidence.pages[badQuery.rel] || {} } }, null, lookup,
    { requests, views },
  ).problems.join('\\n');
  assert.match(queryProblems, /query field status: typed "string"; the backend takes array/);

  const assign = find('/annotations/items/assign-items.mdx');
  const badStatus = { ...assign, request: { ...assign.request, statuses: assign.request.statuses.filter((code) => code !== 403) } };
  const statusProblems = checkContracts(
    [badStatus], contracts, { pages: { [badStatus.rel]: evidence.pages[badStatus.rel] || {} } }, null, lookup,
    { requests, views },
  ).problems.join('\\n');
  assert.match(statusProblems, /status 403: the handler can send it, but the page does not document it/);
});

test('select_all is ignored structurally, so an exclusion-mode paraphrase fails the truth gate', () => {
  const rel = 'run-tests/executeruntest.mdx';
  const now = '<ParamField body="select_all" type="boolean" optional>\n    Accepted but ignored.';
  assert.match(edited(rel, now, now.replace('Accepted but ignored.', 'When true, all scenarios run except those in `scenario_ids` (exclusion mode).')), /select_all: the generator renders "Accepted but ignored." from the code facts/);
  const source = fs.readFileSync(path.join(ROOT, 'src/pages/docs/api/', rel), 'utf8');
  assert.doesNotMatch(source, /reports `0` because the saved harness performs the simulation after the restart/);
  assert.match(source, /initial response may report `0` when Temporal or a repository-backed restart/);
});


// Fix round 1 of the r77 verify (2026-10-23), finding 2 channels d and e, and the converted tables.
test('Try it query parameters and the analytics ParamFields are compared with the query serializer', async () => {
  const { edited: edit } = await import('./page-fixture.mjs');
  assert.match(edit('simulation-analytics/runs.mdx', '{"name": "eval_name", "in": "query", "required": false,', '{"name": "eval_name", "in": "query", "required": true,'), /Try it parameter eval_name: marked required; the backend marks it optional/);
  assert.match(edit('simulation-analytics/runs.mdx', '"description": "Page number (default: 1).", "type": "integer"}', '"description": "Page number (default: 1).", "type": "string"}'), /Try it parameter page: typed "string"; the backend takes integer/);
  assert.match(edit('simulation-analytics/runs.mdx', '<ParamField query="eval_name" type="string">', '<ParamField query="eval_name" type="string" required>'), /query field eval_name: the page marks it required; the backend marks it optional/);
  assert.match(edit('simulation-analytics/runs.mdx', '<ParamField query="page" type="integer">', '<ParamField query="page" type="string">'), /query field page: typed "string"; the backend takes integer/);
  assert.match(edit('simulation-analytics/runs.mdx', '    Number of results per page. Defaults to `10`.\n', '    Number of results per page. Defaults to `1`.\n'), /"Defaults to `1`" is a generator template, but from the code facts the generator renders "Defaults to `10`."/);
  assert.match(edit('simulation-analytics/analytics.mdx', '    Include the FMA (Fix My Agent) explanation summary. Defaults to `true`.\n', '    Include the FMA (Fix My Agent) explanation summary. Defaults to `false`.\n'), /renders "Defaults to `true`."/);
});

test('a PATCH served by partial_update may not mark a field required', async () => {
  const { edited: edit } = await import('./page-fixture.mjs');
  assert.match(edit('personas/updatepersona.mdx', '<ParamField body="name" type="string" optional>', '<ParamField body="name" type="string" required>'), /body field name: the page marks it required; PersonaViewSet.partial_update validates a partial update, which requires no field/);
});

// Verify finding 2d in general: a request schema that lists no required field is a fact (every field
// optional), not an unknown, so a required mark on any of its fields fails.
test('a required mark fails when the request schema lists no required field', async () => {
  const { edited: edit } = await import('./page-fixture.mjs');
  assert.match(edit('annotations/items/complete-item.mdx', '<ParamField body="exclude" type="array" optional>', '<ParamField body="exclude" type="array" required>'), /body field exclude: the page marks it required; the backend has it optional/);
  assert.match(edit('annotations/items/add-items.mdx', '<ParamField body="items" type="array of objects">', '<ParamField body="items" type="array of objects" required>'), /body field items: the page marks it required; the backend has it optional/);
});
