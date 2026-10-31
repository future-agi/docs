// Real generated shards + real cut policy. No build, network, or public/ reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { excludedRoutes, isExcludedRoute } from './excluded-routes.mjs';
import { isHiddenRoute } from './hidden-routes.mjs';
import { buildModel, routeOf } from './reference/model.mjs';
import { viewFor } from './reference/page.mjs';
import { markdownFor, llmsTxt, packageLlmsTxt } from './reference/markdown.mjs';
import { symbolRows } from './reference/search.mjs';
import { legacyRoutes } from './reference/routes.mjs';
import { sidebarHtml } from './reference/sidebar.mjs';
import { excludeRoutes } from '../plugins/exclude-routes.mjs';
import { loader, listingOutputs, root } from './__fixtures__/hidden-routes-loader.mjs';
import { renderOne } from './__fixtures__/hidden-routes-render.mjs';
import { heldOmegaNames } from '../../scripts/tools/served-npm-names-check.mjs';

// Use the same decoder as the build guard, not an independent scope checker.
const assertNoOmegaScope = (text, label) => assert.deepEqual(heldOmegaNames(text), [], label);

const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const config = JSON.parse(read('scripts/reference/reference.config.json'));
const installation = '/docs/omega/get-started/installation';
const keptGuide = '/docs/omega/how-to/tools/install-a-plugin';
const shards = ['omega-sdk', 'omega-core'].map((name) => JSON.parse(read(`src/data/reference/typescript/${name}.json`)));
const control = {
  source: { id: 'omega' },
  package: { id: 'typescript:scope-allowed', slug: 'scope-allowed', name: 'scope-allowed', language: 'typescript' },
  modules: [{ id: 'typescript:scope-allowed/index', slug: 'index', importPath: 'scope-allowed' }],
  symbols: [{ id: 'typescript:scope-allowed/index/Keep', slug: 'Keep', name: 'Keep', kind: 'function', module: 'typescript:scope-allowed/index' }],
};
const model = buildModel([...shards, control], { config });

function* files(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (entry.isFile()) yield full;
  }
}

test('every generated docs/shard scope occurrence has an actual, persistent cut exclusion', () => {
  let docs = 0, packages = 0;
  for (const file of files(path.join(root, 'src/pages/docs/omega'))) {
    if (!/\.mdx?$/.test(file) || !fs.readFileSync(file, 'utf8').includes('@omega/')) continue;
    const route = '/' + path.relative(path.join(root, 'src/pages'), file).replace(/\.mdx?$/, '').replace(/\/index$/, '');
    assert.equal(isExcludedRoute(route), true, file);
    assert.equal(isHiddenRoute(route), true, file);
    docs++;
  }
  for (const language of ['typescript', 'python', 'cli', 'rest', 'mcp']) {
    const dir = path.join(root, 'src/data/reference', language);
    if (!fs.existsSync(dir)) continue;
    for (const file of files(dir)) {
      if (!file.endsWith('.json')) continue;
      const source = fs.readFileSync(file, 'utf8');
      if (!source.includes('@omega/')) continue;
      const shard = JSON.parse(source);
      assert.equal(isExcludedRoute(routeOf(shard.package.id)), true, file);
      const held = buildModel([shard], { config });
      assert.equal(held.packages.size, 0, file);
      assert.equal(held.symbols.size, 0, file);
      packages++;
    }
  }
  // The explicit holds survive producer repairs; do not require contaminated
  // source bytes to remain. Every current hit above must still be covered.
  assert.ok(excludedRoutes.pages.length >= 556, 'retain the inventoried docs holds');
  assert.ok(excludedRoutes.subtrees.length >= 36, 'retain the inventoried package holds');
  assert.ok(docs <= excludedRoutes.pages.length);
  assert.ok(packages <= excludedRoutes.subtrees.length);
  for (const route of [installation, '/reference/typescript/omega-sdk', '/reference/typescript/omega-core']) {
    assert.equal(isExcludedRoute(route), true, route);
  }
  const renamed = { ...shards[0], package: { ...shards[0].package, name: '@future-agi/omega-sdk' } };
  assert.equal(buildModel([renamed], { config }).packages.size, 0, 'a producer rename is not a publication receipt');
});

test('real SDK/core shards are removed BEFORE home fallback, indexing and every export', async () => {
  assert.equal(shards[0].package.id, 'typescript:omega-sdk');
  assert.deepEqual(config.homeNames['typescript:omega'], ['@future-agi/omega-core', '@future-agi/omega-sdk']);
  const originals = shards.map((s) => JSON.stringify(s));
  const rawLoad = loader(); // Only the red control uses an empty policy.
  // Plant the legacy name on a clone of the actual generated SDK. The control
  // stays effective after research corrects the source; the original model
  // above always uses the unmodified generated shards and real cut policy.
  const redShards = structuredClone(shards);
  redShards[0].package.name = '@omega/sdk';
  redShards[1].package.name = '@omega/core';
  assert.ok(redShards.every((s) => !config.homeNames['typescript:omega'].includes(s.package.name)),
    'unmatched projected pins exercise fallback without requiring legacy producer bytes');
  const raw = rawLoad('src/lib/reference/model.mjs').buildModel(redShards, { config });
  assert.match(JSON.stringify(rawLoad('src/lib/reference/page.mjs').viewFor(raw, '/reference')), /@omega\/sdk/);
  assert.match(rawLoad('src/lib/reference/markdown.mjs').markdownFor(raw, '/reference/typescript/omega-sdk'), /@omega\/sdk/);

  assert.deepEqual([...model.packages.keys()], [control.package.id]);
  assert.deepEqual([...model.symbols.keys()], [control.symbols[0].id]);
  assert.deepEqual([...model.modules.keys()], [control.modules[0].id]);
  for (const shard of shards) {
    assert.equal(viewFor(model, routeOf(shard.package.id)), null);
    assert.equal(markdownFor(model, routeOf(shard.package.id)), null);
    assert.ok(shard.symbols.length > 0);
    for (const symbol of shard.symbols) assert.ok(model.excludedIds.has(symbol.id));
  }
  for (const route of model.routes.keys()) {
    assert.equal(isExcludedRoute(route), false, route);
    assertNoOmegaScope(JSON.stringify(viewFor(model, route)), route);
    assertNoOmegaScope(markdownFor(model, route), route + '.md');
  }
  assertNoOmegaScope(llmsTxt(model), 'reference/llms.txt');
  for (const entry of model.packages.values()) assertNoOmegaScope(packageLlmsTxt(model, entry), entry.route + '/llms.txt');
  assertNoOmegaScope(JSON.stringify(symbolRows(model)), 'reference/symbols.json');
  assertNoOmegaScope(sidebarHtml(model, { language: 'typescript', route: '/reference/typescript' }), 'sidebar');
  for (const [from, to] of legacyRoutes(model)) assert.ok(!isExcludedRoute(from) && !isExcludedRoute(to));
  const load = loader([], {}, undefined, excludedRoutes);
  const html = await renderOne('src/components/reference/LandingPage.astro', load, '/reference', { v: viewFor(model, '/reference') });
  assertNoOmegaScope(html, 'reference/index.html');
  assert.match(html, /scope-allowed/);
  assert.deepEqual(shards.map((s) => JSON.stringify(s)), originals, 'never rewrite producer bytes');
});

test('actual generated navigation and listing/export consumers omit held routes and package labels', async () => {
  const load = loader([], {}, undefined, excludedRoutes, [...excludedRoutes.pages, keptGuide]);
  for (const [name, output] of Object.entries(await listingOutputs(load))) {
    assertNoOmegaScope(output, name);
    for (const [, route] of output.matchAll(/["'(>](?:https:\/\/docs\.futureagi\.com)?(\/(?:docs|reference)(?:\/[^\s"'<>()[\]{}\\,;]*)?)/g)) {
      assert.equal(isExcludedRoute(route), false, `${name}: ${route}`);
    }
    assert.ok(!output.includes(installation), `${name}: installation`);
  }
  assert.equal(isExcludedRoute(keptGuide), false, 'unaffected generated docs remain visible');
  assert.ok(load('src/lib/navigation.ts').allMenuPages().some((page) => page.href === keptGuide));
});

test('actual generated installation output and package subtrees are removed, not merely noindexed', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omega-scope-hold-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = read(`src/pages${installation}.mdx`);
  assert.ok(original.length > 0, 'use the real generated source, even after its producer is repaired');
  const removed = [installation + '/index.html', installation + '.html', installation + '.md', ...shards.flatMap((s) => {
    const route = routeOf(s.package.id);
    return [route + '/index.html', route + '.md', route + '/llms.txt', route + '/nested/Item/index.html'];
  })];
  const kept = keptGuide + '/index.html';
  for (const relative of [...removed, kept]) {
    const dest = path.join(dir, relative);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, relative === kept ? 'Allowed documentation' : original);
  }
  await excludeRoutes().hooks['astro:build:generated']({ dir: pathToFileURL(dir + '/') });
  for (const relative of removed) assert.equal(fs.existsSync(path.join(dir, relative)), false, relative);
  assert.equal(fs.readFileSync(path.join(dir, kept), 'utf8'), 'Allowed documentation');
  assert.equal(read(`src/pages${installation}.mdx`), original);
});
