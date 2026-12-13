// Every HTTP method badge for an API endpoint comes from the endpoint page's own <ApiPlayground
// method> (page-methods.mjs). These tests pin the parser, the repo's pages, and the dist check.
//
// Launch-review finding (r2, P1): the docs left nav guessed the verb from the page title and the
// Try it explorer's list fell back to GET, so 29 of 145 endpoints showed a false method badge
// ("PATCH Update Label" on a PUT page, "GET Export to Dataset" on a POST page) while the page
// itself was right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HTTP_METHODS, parsePlaygroundMethod, loadApiPageMethods, apiPageMethod, normalizeApiHref } from './page-methods.mjs';
import { checkApiMethods } from '../../../scripts/tools/api-method-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('the parser reads the playground method in every quoting form, and only that attribute', () => {
  assert.equal(parsePlaygroundMethod('<ApiPlayground\n  method="PUT"\n  endpoint="/x/"\n/>'), 'PUT');
  assert.equal(parsePlaygroundMethod("<ApiPlayground method='DELETE' endpoint=\"/x/\" />"), 'DELETE');
  assert.equal(parsePlaygroundMethod('<ApiPlayground method={"PATCH"} />'), 'PATCH');
  assert.equal(parsePlaygroundMethod("<ApiPlayground method={ 'GET' }/>"), 'GET');
  // A "method" inside an earlier prop's value, a JSX expression or a string, is not the attribute.
  const tricky = `<ApiPlayground
  requestBody={{ method: "GET", note: "x method=\\"GET\\" }", list: [{ a: 1 }] }}
  description="has method=GET in it"
  method="POST"
  endpoint="/a/{id}/"
/>`;
  assert.equal(parsePlaygroundMethod(tricky), 'POST');
  assert.equal(parsePlaygroundMethod('# Intro\n\nNo endpoint here; see <ApiPlaygroundish />.'), null);
});

test('a playground with no method, an unknown one, or two playgrounds fails instead of guessing', () => {
  assert.throws(() => parsePlaygroundMethod('<ApiPlayground endpoint="/x/" />', 'a.mdx'), /a\.mdx: <ApiPlayground> has no method/);
  assert.throws(() => parsePlaygroundMethod('<ApiPlayground method="put" />'), /must be one of GET, POST, PUT, PATCH, DELETE/);
  assert.throws(() => parsePlaygroundMethod('<ApiPlayground method={verb} />'), /must be one of/);
  assert.throws(() => parsePlaygroundMethod('<ApiPlayground method="GET" />\n<ApiPlayground method="POST" />'), /2 <ApiPlayground> elements/);
});

test('every API reference page has exactly one playground with a valid method', () => {
  const methods = loadApiPageMethods(ROOT);
  const playgrounds = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.mdx?$/.test(e.name) && /<ApiPlayground[\s/>]/.test(fs.readFileSync(p, 'utf8'))) playgrounds.push(p);
    }
  };
  walk(path.join(ROOT, 'src/pages/docs/api'));
  assert.ok(playgrounds.length >= 145, `only ${playgrounds.length} endpoint pages found`);
  assert.equal(methods.size, playgrounds.length);
  for (const m of methods.values()) assert.ok(HTTP_METHODS.includes(m));
  assert.equal(apiPageMethod('/docs/api', ROOT), null, 'the API introduction has no endpoint and gets no badge');
});

// The 29 endpoints the r2 review found with a false badge, with the page's method. This list pins
// the badges to the pages; it is not the proof that a page's method is the backend's. r3 found two of
// these pages wrong against the backend itself: update-cell-value said PUT (UpdateCellValueView defines
// only post) and update-dataset documented a route that does not exist (it now documents
// EditDatasetBehaviorView.put). That proof is scripts/tools/api-route-check.mjs, which compares every
// endpoint page's method and path with the backend route table (api-routes.test.mjs).
const REVIEWED = {
  'annotations/items/bulk-remove-items': 'POST', 'annotations/labels/restore-label': 'POST',
  'annotations/labels/update-label': 'PUT', 'annotations/queues/export-to-dataset': 'POST',
  'annotations/queues/get-or-create-default': 'POST', 'annotations/queues/remove-label': 'POST',
  'annotations/queues/update-queue': 'PUT', 'annotations/queues/update-status': 'POST',
  'dataset-evals/add-dataset-eval': 'POST', 'dataset-evals/create-custom-eval-template': 'POST',
  'dataset-evals/delete-dataset-eval': 'DELETE', 'dataset-evals/edit-and-run-eval': 'POST',
  'dataset-evals/get-eval-template-names': 'POST', 'dataset-evals/start-evals-process': 'POST',
  'datasets/columns/add-columns': 'POST', 'datasets/columns/add-multiple-static-columns': 'POST',
  'datasets/columns/add-static-column': 'POST', 'datasets/columns/delete-column': 'DELETE',
  'datasets/columns/update-column-name': 'PUT', 'datasets/columns/update-column-type': 'PUT',
  'datasets/run-prompt/add-run-prompt-column': 'POST', 'datasets/run-prompt/edit-run-prompt-column': 'POST',
  'datasets/run-prompt/get-column-values': 'POST', 'datasets/update-cell-value': 'POST',
  'datasets/update-dataset': 'PUT', 'eval-tasks/bulk-delete-eval-tasks': 'POST',
  'run-tests/deletetestexecutions': 'POST', 'run-tests/updateevalconfig': 'POST', 'scenarios/editscenario': 'PUT',
};

test('the reviewed endpoints resolve to their true method, with or without a trailing slash', () => {
  assert.equal(Object.keys(REVIEWED).length, 29);
  for (const [rel, want] of Object.entries(REVIEWED)) {
    assert.equal(apiPageMethod(`/docs/api/${rel}/`, ROOT), want, rel);
    assert.equal(apiPageMethod(`/docs/api/${rel}#body`, ROOT), want, rel);
  }
  assert.equal(normalizeApiHref('/docs/api/x/index.html'), '/docs/api/x');
});

test('api-navigation.ts names the same method as each page it lists', () => {
  const src = read('src/lib/api-navigation.ts');
  const groups = JSON.parse(src.slice(src.indexOf('= [') + 2).replace(/;\s*$/, ''));
  let n = 0;
  for (const g of groups) for (const it of g.items) {
    n++;
    assert.equal(it.method, apiPageMethod(it.href, ROOT), `${it.href} in api-navigation.ts`);
  }
  assert.ok(n > 100);
});

test('the left nav and the explorer take the page method; neither guesses from a title or defaults to GET', () => {
  const sidebar = read('src/components/nav/SidebarItems.astro');
  const explorer = read('src/components/docs/ApiExplorer.astro');
  for (const [name, code] of [['SidebarItems', sidebar], ['ApiExplorer', explorer]]) {
    assert.match(code, /from '\.\.\/\.\.\/lib\/api\/page-methods\.mjs'/, `${name} reads page methods`);
    assert.doesNotMatch(code, /infer\w*Method|MethodFromTitle/, `${name} infers a method`);
  }
  assert.match(sidebar, /apiPageMethod\(item\.href\)/);
  assert.doesNotMatch(explorer, /data-method'\)\s*\|\|/, 'the explorer defaults a page method');
  assert.doesNotMatch(explorer, /method:[^,}]*\|\|\s*'GET'/, 'the explorer list defaults to GET');
  assert.match(read('src/components/docs/ApiPlayground.astro'), /assertHttpMethod\(method/);
});

// A minimal built page: the page's playground, a left nav, and the explorer's list.
const page = (method, nav, list) => [
  method ? `<div class="apg" id="apg-x" data-method="${method}" data-endpoint="/e/">` : '<p>intro</p>',
  '<aside id="sidebar" class="site-sidebar">',
  ...nav.map(([href, badge]) => `<a href="${href}" class="sidebar-link" data-astro-prefetch="viewport">${badge ? `<span class="api-method-badge api-method-${badge.toLowerCase()}">${badge}</span>` : ''}<span class="flex-1 min-w-0">t</span></a>`),
  '</aside>',
  `<script>(function(){const sidebarDataJson = ${JSON.stringify(JSON.stringify([{ group: 'G', items: list.map(([href, m]) => ({ title: 't', href, method: m })) }]))};})();</script>`,
].join('\n');

test('the dist check passes true badges and names every false one', () => {
  const ok = new Map([
    ['/docs/api', page(null, [['/docs/api', null], ['/docs/api/a/put-it', 'PUT']], [['/docs/api/a/put-it', 'PUT']])],
    ['/docs/api/a/put-it', page('PUT', [['/docs/api', null], ['/docs/api/a/put-it/', 'PUT']], [['/docs/api/a/put-it', 'PUT']])],
  ]);
  const good = checkApiMethods(ok);
  assert.deepEqual(good.problems, []);
  assert.equal(good.endpoints, 1);
  assert.ok(good.navBadges > 0 && good.explorerItems > 0);

  const bad = new Map([
    ['/docs/api', page(null, [['/docs/api', 'GET'], ['/docs/api/a/put-it', 'PATCH']], [['/docs/api', 'GET'], ['/docs/api/a/put-it', 'GET']])],
    ['/docs/api/a/put-it', page('PUT', [['/docs/api/a/put-it', null]], [])],
  ]);
  const out = checkApiMethods(bad).problems.join('\n');
  assert.match(out, /GET badge on \/docs\/api, a page with no endpoint/);
  assert.match(out, /PATCH \(class api-method-patch\) on \/docs\/api\/a\/put-it, page method PUT/);
  assert.match(out, /0 badges on \/docs\/api\/a\/put-it/);
  assert.match(out, /explorer list on \/docs\/api: GET \/docs\/api, a page with no endpoint/);
  assert.match(out, /explorer list on \/docs\/api: GET on \/docs\/api\/a\/put-it, page method PUT/);
});
