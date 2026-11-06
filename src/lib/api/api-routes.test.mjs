// Every API endpoint page documents a route the backend serves, with a method it accepts there
// (scripts/tools/api-route-check.mjs). The backend side here is the site's REST Reference data, the
// platform's swagger.json at the commit reference.lock.json pins; `npm run check:api-routes --
// --git <future-agi clone>` compares with a live branch.
//
// Launch-review finding (r3, P1): /docs/api/datasets/update-cell-value said PUT where
// UpdateCellValueView defines only post(), and /docs/api/datasets/update-dataset documented
// POST /model-hub/dataset/{id}/, a route that does not exist. page-methods.test.mjs pinned both as true.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  API_BASE, checkRoutes, loadRoutes, readEndpointPages, routeShape, routesFromReference, routesFromSwagger,
} from '../../../scripts/tools/api-route-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

test('every endpoint page is a backend route with a method the backend accepts', () => {
  const { routes, source } = loadRoutes({ root: ROOT });
  assert.ok(routes.size >= 1000, `only ${routes.size} backend routes in ${source}`);
  const pages = readEndpointPages(ROOT);
  const r = checkRoutes(pages, routes);
  assert.deepEqual(r.problems, []);
  assert.ok(r.checked >= 145, `only ${r.checked} endpoint pages checked`);
  assert.equal(r.checked, pages.length);
});

test('the two r3 pages document the backend routes', () => {
  const pages = new Map(readEndpointPages(ROOT).map((p) => [p.rel, p]));
  const cell = pages.get('src/pages/docs/api/datasets/update-cell-value.mdx');
  assert.equal(cell.method, 'POST');
  assert.equal(routeShape(cell.endpoint), '/model-hub/develops/{}/update_cell_value/');
  const dataset = pages.get('src/pages/docs/api/datasets/update-dataset.mdx');
  assert.equal(dataset.method, 'PUT');
  assert.equal(dataset.endpoint, '/model-hub/develops/{dataset_id}/edit_dataset_behavior/');
});

test('the swagger and the Reference data give the same route table', () => {
  const swagger = {
    swagger: '2.0',
    basePath: '/',
    paths: {
      '/model-hub/develops/{dataset_id}/update_cell_value/': { parameters: [], post: {} },
      '/model-hub/annotations-labels/{id}/': { get: {}, put: {}, patch: {}, delete: {}, parameters: [] },
    },
  };
  const reference = {
    symbols: [
      { kind: 'operation', rest: { method: 'post', path: '/model-hub/develops/{dataset_id}/update_cell_value/' } },
      ...['get', 'put', 'patch', 'delete'].map((method) => ({ kind: 'operation', rest: { method, path: '/model-hub/annotations-labels/{id}/' } })),
      { kind: 'schema', name: 'NotARoute' },
    ],
  };
  const flat = (routes) => [...routes].map(([k, v]) => [k, v.path, [...v.methods].sort()]).sort();
  assert.deepEqual(flat(routesFromSwagger(swagger)), flat(routesFromReference(reference)));
  assert.deepEqual([...routesFromSwagger(swagger).get('/model-hub/develops/{}/update_cell_value/').methods], ['POST']);
});

// A page as readEndpointPages returns it.
const pg = (method, endpoint, parameters = [], extra = {}) => ({ rel: 'p.mdx', method, endpoint, baseUrl: API_BASE, parameters, paramError: null, ...extra });
const routes = routesFromSwagger({
  paths: {
    '/model-hub/develops/{dataset_id}/update_cell_value/': { post: {} },
    '/model-hub/scores/for-source/': { get: { parameters: [{ name: 'source_id', in: 'query' }] } },
  },
});
const cellParams = [{ name: 'id', in: 'path' }];

test('a true page passes, whatever its placeholder is called', () => {
  assert.deepEqual(checkRoutes([pg('POST', '/model-hub/develops/{id}/update_cell_value/', cellParams)], routes).problems, []);
  assert.deepEqual(checkRoutes([pg('GET', '/model-hub/scores/for-source/', [{ name: 'source_id', in: 'query' }], { proseQueryParams: ['source_id'] })], routes).problems, []);
});

test('strict query parameters outside the backend serializer are named', () => {
  const strict = pg('GET', '/model-hub/scores/for-source/', [{ name: 'source_id', in: 'query' }, { name: 'page', in: 'query' }], { proseQueryParams: ['source_id', 'page'] });
  assert.match(checkRoutes([strict], routes, { 'p.mdx': { queryContract: { serializer: 'ScoreListQuerySerializer', accepted: ['source_id'] } } }).problems.join('\n'), /query serializer ScoreListQuerySerializer does not accept it/);
});

test('each kind of mismatch is named', () => {
  const one = (page) => {
    const { problems } = checkRoutes([page], routes);
    assert.equal(problems.length >= 1, true, JSON.stringify(page));
    return problems.join('\n');
  };
  assert.match(one(pg('PUT', '/model-hub/develops/{id}/update_cell_value/', cellParams)),
    /the backend accepts POST on \/model-hub\/develops\/\{dataset_id\}\/update_cell_value\/, not PUT/);
  assert.match(one(pg('POST', '/model-hub/dataset/{id}/', cellParams)), /no such route in the backend \(no path \/model-hub\/dataset\/\{\}\/ in its route table\)/);
  assert.match(one(pg('GET', '/model-hub/scores/for-source')), /the backend routes \/model-hub\/scores\/for-source\/ \(the trailing slash differs/);
  assert.match(one(pg('POST', '/model-hub/develops/{id}/update_cell_value/', [{ name: 'id' }])), /parameter "id" has in=undefined; it must be "path" or "query"/);
  assert.match(one(pg('POST', '/model-hub/develops/{id}/update_cell_value/', [])), /\{id\} has no path parameter/);
  assert.match(one(pg('GET', '/model-hub/scores/for-source/', [{ name: 'x', in: 'path' }])), /path parameter x is not in the endpoint/);
  assert.match(one(pg('GET', '/model-hub/scores/for-source/', [], { pathParams: ['source_uuid'] })), /path field source_uuid is not in the endpoint/);
  assert.match(one(pg('POST', '/model-hub/develops/{id}/update_cell_value/', [{ name: 'id', in: 'path' }], { pathParams: [] })), /\{id\} has no path field in the page text/);
  assert.match(one(pg('GET', '/model-hub/scores/for-source/', { name: 'x' })), /the parameters prop is not an array/);
  assert.match(one(pg('GET', '/model-hub/scores/for-source/', [], { paramError: 'Unexpected token' })), /does not evaluate \(Unexpected token\)/);
  assert.match(one(pg('GET', '/model-hub/scores/for-source/', [], { baseUrl: 'https://gateway.futureagi.com' })), /base URL "https:\/\/gateway\.futureagi\.com", not https:\/\/api\.futureagi\.com/);
  assert.match(one(pg('GET', 'model-hub/scores/for-source/')), /not a path starting with \//);
});
