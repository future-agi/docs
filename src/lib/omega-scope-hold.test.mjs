// Real generated shards + real committed policy. No build, network, or public/ reads.
// RL 2310cv (2026-11-05): staging v2 serves the Omega framework, Omega agents and Omega
// Memory routes. Only the owner-withdrawn Omega Python subtree stays held (owner ruling
// 2026-10-31). The served npm-name guard (scripts/tools/served-npm-names-*.mjs) is unchanged
// and is now the only check on lifted routes: a served third-party scope name still fails.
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
import { checkServedNpmNames } from '../../scripts/tools/served-npm-names-check.mjs';

const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const config = JSON.parse(read('scripts/reference/reference.config.json'));
const withdrawn = '/reference/python/omega-agents';
const installation = '/docs/omega/get-started/installation';
const keptGuide = '/docs/omega/how-to/tools/install-a-plugin';
const shards = ['omega-sdk', 'omega-core'].map((name) => JSON.parse(read(`src/data/reference/typescript/${name}.json`)));
const python = JSON.parse(read('src/data/reference/python/omega-agents.json'));
const control = {
  source: { id: 'omega' },
  package: { id: 'typescript:scope-allowed', slug: 'scope-allowed', name: 'scope-allowed', language: 'typescript' },
  modules: [{ id: 'typescript:scope-allowed/index', slug: 'index', importPath: 'scope-allowed' }],
  symbols: [{ id: 'typescript:scope-allowed/index/Keep', slug: 'Keep', name: 'Keep', kind: 'function', module: 'typescript:scope-allowed/index' }],
};
const originals = [...shards, python].map((s) => JSON.stringify(s));
const model = buildModel([...shards, python, control], { config });
const withdrawnLink = /\/reference\/python\/omega-agents(?![\w-])/;

function* files(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (entry.isFile()) yield full;
  }
}

test('committed hold is exactly the withdrawn Omega Python subtree; every other Omega page and shard is lifted', () => {
  assert.deepEqual(excludedRoutes.pages, []);
  assert.deepEqual(excludedRoutes.subtrees, [withdrawn]);
  let docs = 0, packages = 0, held = 0;
  for (const file of files(path.join(root, 'src/pages/docs/omega'))) {
    if (!/\.mdx?$/.test(file)) continue;
    const route = '/' + path.relative(path.join(root, 'src/pages'), file).replace(/\.mdx?$/, '').replace(/\/index$/, '');
    assert.equal(isExcludedRoute(route), false, file);
    assert.equal(isHiddenRoute(route), false, file);
    docs++;
  }
  for (const language of ['typescript', 'python', 'cli', 'rest', 'mcp']) {
    const dir = path.join(root, 'src/data/reference', language);
    if (!fs.existsSync(dir)) continue;
    for (const file of files(dir)) {
      if (!file.endsWith('.json')) continue;
      const shard = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (shard.source?.id !== 'omega' || !shard.package?.id) continue;
      const route = routeOf(shard.package.id);
      assert.equal(isExcludedRoute(route), route === withdrawn, file);
      if (route === withdrawn) held++; else packages++;
    }
  }
  assert.ok(docs > 0, 'Omega docs pages are in the tree');
  assert.ok(packages > 0, 'Omega reference shards are in the tree');
  assert.equal(held, 1, 'the withdrawn Python shard stays in the tree, held');
  for (const route of [installation, keptGuide, '/docs/omega', '/docs/omega/chat', '/docs/omega/memory',
    '/reference/typescript/omega-sdk', '/reference/typescript/omega-core', '/reference/typescript/omega-memory',
    '/reference/typescript/omega-agent-server', '/reference/cli/omega-agents']) {
    assert.equal(isExcludedRoute(route), false, route);
    assert.equal(isHiddenRoute(route), false, route);
  }
  for (const suffix of ['', '/', '.md', '/index.html/', '/Agent', '/-/readme', '/-/all/2', '/llms.txt']) {
    assert.equal(isExcludedRoute(withdrawn + suffix), true, suffix);
    assert.equal(isHiddenRoute(withdrawn + suffix), true, suffix);
  }
});

test('lifted real SDK/core shards reach the model and every export; the withdrawn Python shard does not', async () => {
  assert.equal(shards[0].package.id, 'typescript:omega-sdk');
  assert.equal(python.package.id, 'python:omega-agents');
  // Oracle: the same real shards under an empty route policy. Symbol-level rules still apply;
  // the committed route policy must remove nothing more from a lifted shard.
  const unfiltered = loader()('src/lib/reference/model.mjs').buildModel([...structuredClone(shards), control], { config });
  for (const shard of shards) {
    const route = routeOf(shard.package.id);
    assert.ok(model.packages.has(shard.package.id), shard.package.id);
    assert.notEqual(viewFor(model, route), null, route);
    assert.notEqual(markdownFor(model, route), null, route + '.md');
    assert.ok(shard.symbols.length > 0);
    assert.equal(model.packages.get(shard.package.id).symbolCount, unfiltered.packages.get(shard.package.id).symbolCount);
    assert.ok(model.packages.get(shard.package.id).symbolCount > 0);
    for (const symbol of shard.symbols) assert.equal(model.excludedIds.has(symbol.id), unfiltered.excludedIds.has(symbol.id), symbol.id);
  }
  for (const route of unfiltered.routes.keys()) assert.ok(model.routes.has(route), `lifted route kept: ${route}`);
  assert.equal(model.packages.has(python.package.id), false);
  assert.equal(viewFor(model, withdrawn), null);
  assert.equal(markdownFor(model, withdrawn), null);
  assert.ok(python.symbols.length > 0);
  for (const symbol of python.symbols) assert.ok(model.excludedIds.has(symbol.id), symbol.id);
  for (const route of model.routes.keys()) assert.equal(isExcludedRoute(route), false, route);
  for (const [from, to] of legacyRoutes(model)) assert.ok(!isExcludedRoute(from) && !isExcludedRoute(to), from);
  assert.ok(llmsTxt(model).includes(routeOf(shards[0].package.id)), 'lifted SDK is listed in reference/llms.txt');
  const outputs = {
    'reference/llms.txt': llmsTxt(model),
    'reference/symbols.json': JSON.stringify(symbolRows(model)),
    'reference/typescript sidebar': sidebarHtml(model, { language: 'typescript', route: '/reference/typescript' }),
    'reference view': JSON.stringify(viewFor(model, '/reference')),
  };
  for (const entry of model.packages.values()) outputs[entry.route + '/llms.txt'] = packageLlmsTxt(model, entry);
  for (const [name, output] of Object.entries(outputs)) assert.doesNotMatch(output, withdrawnLink, name);
  const load = loader([], {}, undefined, excludedRoutes);
  const html = await renderOne('src/components/reference/LandingPage.astro', load, '/reference', { v: viewFor(model, '/reference') });
  assert.doesNotMatch(html, withdrawnLink, 'reference/index.html');
  // The landing card names the lifted Omega packages, so the synthetic control is the third,
  // unlisted package: prove it through the model and the card's package count.
  assert.ok(model.packages.has(control.package.id), 'control package is in the model');
  assert.equal(model.packages.size, shards.length + 1);
  assert.match(html, new RegExp(`${model.packages.size} packages`));
  assert.deepEqual([...shards, python].map((s) => JSON.stringify(s)), originals, 'never rewrite producer bytes');
});

test('actual generated navigation and listing/export consumers keep lifted routes and omit the withdrawn subtree', async () => {
  const load = loader([], {}, undefined, excludedRoutes, [installation, keptGuide]);
  for (const [name, output] of Object.entries(await listingOutputs(load))) {
    for (const [, route] of output.matchAll(/["'(>](?:https:\/\/docs\.futureagi\.com)?(\/(?:docs|reference)(?:\/[^\s"'<>()[\]{}\\,;]*)?)/g)) {
      assert.equal(isExcludedRoute(route), false, `${name}: ${route}`);
    }
    assert.doesNotMatch(output, withdrawnLink, name);
  }
  const pages = load('src/lib/navigation.ts').allMenuPages();
  assert.ok(pages.some((page) => page.href === keptGuide), 'unaffected generated docs remain visible');
  assert.ok(pages.some((page) => page.href === installation), 'lifted installation is back in the menu');
});

test('pruning keeps lifted output, removes the withdrawn subtree, and the unchanged guard still refuses the third-party scope', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omega-scope-hold-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = read(`src/pages${installation}.mdx`);
  const sdk = routeOf(shards[0].package.id);
  const kept = [installation + '/index.html', installation + '.md', sdk + '/index.html', sdk + '/llms.txt', keptGuide + '/index.html'];
  const removed = [withdrawn + '/index.html', withdrawn + '.md', withdrawn + '/llms.txt', withdrawn + '/Agent/index.html'];
  // Planted text, so these controls never depend on today's producer bytes.
  const corrected = 'Build from source. Nothing is on npm yet; the @omega scope on npm belongs to a third party.';
  for (const relative of [...kept, ...removed]) {
    const dest = path.join(dir, relative);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, kept.includes(relative) ? corrected : 'pip install omega-agents @omega/agents');
  }
  await excludeRoutes().hooks['astro:build:generated']({ dir: pathToFileURL(dir + '/') });
  for (const relative of removed) assert.equal(fs.existsSync(path.join(dir, relative)), false, relative);
  for (const relative of kept) assert.equal(fs.readFileSync(path.join(dir, relative), 'utf8'), corrected, relative);
  assert.doesNotThrow(() => checkServedNpmNames(dir));
  // A lifted page that still names the third-party scope fails the build, unchanged.
  fs.writeFileSync(path.join(dir, installation, 'index.html'), 'npm install <span>@omega</span>/core');
  assert.throws(() => checkServedNpmNames(dir),
    /third-party-held Omega npm names in 1 served file\(s\):\ndocs\/omega\/get-started\/installation\/index\.html: @omega\/core/);
  fs.writeFileSync(path.join(dir, installation, 'index.html'), corrected);
  assert.doesNotThrow(() => checkServedNpmNames(dir));
  assert.equal(read(`src/pages${installation}.mdx`), original, 'pruning never rewrites source MDX');
});
