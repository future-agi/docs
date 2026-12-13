// Run this file alone with NODE_OPTIONS=--max-old-space-size=600.
// Pure models, real getStaticPaths, single-file compilation and a build-hook fixture; no site build.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { transform } from '@astrojs/compiler';
import { excludedRoutes, isExcludedRoute } from './excluded-routes.mjs';
import * as visibility from './hidden-routes.mjs';
import * as reference from './reference/model.mjs';
import * as routes from './reference/routes.mjs';
import * as markdown from './reference/markdown.mjs';
import * as search from './reference/search.mjs';
import * as rank from './reference/rank.mjs';
import { viewFor } from './reference/page.mjs';
import { sidebarHtml } from './reference/sidebar.mjs';
import { typeHtml } from './reference/render.mjs';
import { docHtml, mdForTwin } from './reference/docs.mjs';
import { rehypeHiddenLinks } from '../plugins/rehype-hidden-links.mjs';
import { excludeRoutes } from '../plugins/exclude-routes.mjs';
import { loader, listingOutputs, root } from './__fixtures__/hidden-routes-loader.mjs';
import { navigationModule } from '../../scripts/omega/lib/nav.mjs';

net.Socket.prototype.connect = () => { throw new Error('network forbidden in excluded-route checks'); };
globalThis.fetch = () => { throw new Error('fetch forbidden in excluded-route checks'); };
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const readDoc = (route) => read(`src/pages${route}${fs.existsSync(path.join(root, `src/pages${route}.mdx`)) ? '.mdx' : '/index.mdx'}`);
const HOW_TO = '/docs/omega/how-to/tools/install-a-plugin';
const INSTALLATION = '/docs/omega/get-started/installation';
// RL 2310cv: only the withdrawn Omega Python subtree stays held. One synthetic package
// sits under it; omega-hub is a lifted Omega package and must serve like any other, and
// omega-kept keeps the Python language section (and a prefix-collision control) alive.
// The held package has its own subgroup, so removing it leaves no orphaned group route.
const HELD = 'python:omega-agents';
const HELD_ROUTE = '/reference/python/omega-agents';
const ids = ['python:omega-kept', HELD, 'typescript:omega-hub', 'typescript:omega-visible', 'typescript:omega-other'];
const shards = ids.map((id) => {
  const [language, slug] = id.split(':');
  const modules = ['index', 'nested', 'other'].map((name) => ({ id: `${id}/${name}`, slug: name, name, importPath: name }));
  return {
    source: { id: 'omega' },
    package: { id, slug, name: slug, language, subgroup: id === HELD ? 'Agents' : 'Core', readme: { markdown: 'Read me.' } },
    modules,
    symbols: modules.flatMap((m) => Array.from({ length: m.slug === 'other' ? 1 : 501 }, (_, i) => ({
      id: `${m.id}/Item${i}`, module: m.id, slug: `Item${i}`, name: `Item${i}`, kind: 'interface',
      source: { path: 'src/example.ts' }, doc: { summary: 'An example.' },
    }))),
  };
});
const config = { topics: Object.fromEntries(shards.map((s) => [s.package.id, [{ slug: 'examples', title: 'Examples', files: ['**'] }]])) };
const raw = loader()('src/lib/reference/model.mjs').buildModel(shards, { config });
const model = reference.buildModel(shards, { config });
const forbidden = (value) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  // Exact-page holds may have visible descendants. Inspect whole link targets,
  // not substrings (holding /docs/omega must not reject a kept child route).
  for (const [, route] of text.matchAll(/["'(>](?:https:\/\/docs\.futureagi\.com)?(\/(?:docs|reference)(?:\/[^\s"'<>()[\]{}\\,;]*)?)/g)) {
    assert.equal(isExcludedRoute(route), false, `unexpected link to ${route}`);
  }
};

// Execute the actual source function, not a reimplementation of its filtering.
function pageModule(file, input = model, redirects = {}) {
  let source = read(file);
  if (file.endsWith('.astro')) source = source.split('---')[1];
  const js = ts.transpileModule(source, {
    fileName: file + '.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  assert.deepEqual(js.diagnostics, []);
  const module = { exports: {} };
  const require = (specifier) => {
    if (specifier.endsWith('/load.mjs')) return { getModel: () => input };
    if (specifier.endsWith('/model.mjs')) return reference;
    if (specifier.endsWith('/routes.mjs')) return routes;
    if (specifier.endsWith('/markdown.mjs')) return markdown;
    if (specifier.endsWith('/search.mjs')) return search;
    if (specifier.endsWith('/rank.mjs')) return rank;
    if (specifier.endsWith('/excluded-routes.mjs')) return { isExcludedRoute };
    if (specifier.endsWith('/redirects')) return { redirectMap: redirects };
    if (specifier.endsWith('/page.mjs')) return { viewFor: () => null };
    if (specifier.endsWith('.astro')) return {};
    throw new Error(`Unexpected import ${specifier}`);
  };
  // Only the declarations/exported functions matter; page-level redirects must not run.
  const body = file.endsWith('[...redirect].astro') ? js.outputText.split('const { target, from }')[0] : js.outputText;
  vm.runInNewContext(body, { require, module, exports: module.exports, Response, URL, Astro: { props: {} } });
  return module.exports;
}

test('withdrawn real Python shard never reaches routes, language sections, search or llms; platform is unchanged', async () => {
  const python = fs.readdirSync(path.join(root, 'src/data/reference/python')).filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(read(`src/data/reference/python/${f}`)));
  const config = JSON.parse(read('scripts/reference/reference.config.json'));
  const shard = python.find((s) => s.package.id === 'python:omega-agents');
  assert.ok(shard, 'generated input stays in the tree');
  assert.equal(shard.symbols.length, 63);
  const before = JSON.stringify(shard);
  const visible = reference.buildModel(structuredClone(python), { config });
  const platform = reference.buildModel(structuredClone(python.filter((s) => s.source.id !== 'omega')), { config });
  assert.equal(visible.packages.has('python:omega-agents'), false);
  assert.deepEqual([...visible.routes], [...platform.routes]);
  assert.deepEqual([...visible.packages], [...platform.packages]);
  assert.deepEqual(reference.productGroups(visible, 'python').map((g) => g.product), ['platform']);
  for (const sym of shard.symbols) {
    assert.ok(visible.excludedIds.has(sym.id));
    assert.equal(reference.hrefOf(visible, sym.id), null);
  }
  const outputs = [
    viewFor(visible, '/reference/python'), markdown.markdownFor(visible, '/reference/python'),
    sidebarHtml(visible, { language: 'python', route: '/reference/python' }),
    search.symbolRows(visible, 'python'), markdown.llmsTxt(visible),
    ...[...visible.packages.values()].map((e) => markdown.packageLlmsTxt(visible, e)),
  ];
  for (const output of outputs) assert.doesNotMatch(typeof output === 'string' ? output : JSON.stringify(output), /\/reference\/python\/omega-agents/);
  for (const file of ['src/pages/reference/[...slug].astro', 'src/pages/reference/[...slug].md.ts', 'src/pages/reference/[lang]/[pkg]/llms.txt.ts']) {
    assert.doesNotMatch(JSON.stringify(pageModule(file, visible).getStaticPaths()), /omega-agents/);
  }
  for (const file of ['src/pages/reference/llms.txt.ts', 'src/pages/reference/symbols.json.ts', 'src/pages/reference/-/search/[lang].json.ts']) {
    assert.doesNotMatch(await pageModule(file, visible).GET({ params: { lang: 'python' } }).text(), /\/reference\/python\/omega-agents/);
  }
  assert.equal(JSON.stringify(shard), before, 'generated data is not rewritten');
});

test('exact docs pages and whole reference subtrees, with slash/output aliases and no prefix collisions', () => {
  assert.deepEqual(excludedRoutes.pages, []);
  assert.deepEqual(excludedRoutes.subtrees, [HELD_ROUTE]);
  for (const route of [...excludedRoutes.pages, ...excludedRoutes.subtrees]) {
    for (const suffix of ['', '/', '?x=1#member', '.html', '/index.html/', '.md', '.md#member']) {
      assert.equal(isExcludedRoute(route + suffix), true, route + suffix);
      assert.equal(isExcludedRoute(`https://docs.futureagi.com${route}${suffix}`), true);
      assert.equal(isExcludedRoute(`https://example.com${route}${suffix}`), false);
    }
    assert.equal(isExcludedRoute(`${route}-extra`), false);
  }
  for (const prefix of excludedRoutes.subtrees) {
    for (const suffix of ['/nested/Thing', '/-/readme', '/-/all/2', '/-/modules', '/-/examples/3', '/index/Thing', '/index/-/other/2', '/llms.txt']) {
      assert.equal(isExcludedRoute(prefix + suffix), true);
    }
  }
  assert.equal(isExcludedRoute('omega-agents/', '/reference/python/'), true);
  assert.equal(isExcludedRoute('/reference/python/%6fmega-agents/Thing'), true);
  // Lifted by RL 2310cv: neither excluded nor hidden, under any alias.
  for (const [href, base] of [['hub/', '/docs/omega/reference/packages/'], ['/reference/typescript/%6fmega-hub/Thing'],
    ['/docs/omega'], ['/docs/omega/chat'], ['/docs/omega/memory/'], [INSTALLATION + '.md'], [HOW_TO]]) {
    assert.equal(isExcludedRoute(href, base), false, href);
    assert.equal(visibility.isHiddenRoute(href, base), false, href);
  }
  assert.equal(isExcludedRoute(`${HELD_ROUTE}-extra/Thing`), false);
});

test('model removes every excluded route kind, retaining all other packages and generated inputs', () => {
  const before = JSON.stringify(shards);
  reference.buildModel(shards, { config });
  assert.equal(JSON.stringify(shards), before);
  assert.deepEqual([...model.routes.keys()], [...raw.routes.keys()].filter((r) => !isExcludedRoute(r)));
  assert.ok(model.packages.has('typescript:omega-hub'), 'a lifted Omega package stays in the model');
  for (const prefix of [HELD_ROUTE]) {
    const hidden = [...raw.routes.values()].filter((r) => r.route.startsWith(prefix + '/') || r.route === prefix);
    for (const kind of ['package', 'module', 'symbol', 'readme', 'all', 'modules', 'topic']) assert.ok(hidden.some((r) => r.type === kind), kind);
    assert.ok(hidden.some((r) => r.type === 'module' && r.page === 2));
    assert.ok(hidden.some((r) => r.type === 'all' && r.page === 3));
    assert.ok(hidden.some((r) => r.type === 'topic' && r.page === 3));
  }
  for (const [id, entry] of model.packages) {
    assert.equal(entry.symbolCount, raw.packages.get(id).symbolCount);
    assert.deepEqual(entry.allOrder, Array.from(raw.packages.get(id).allOrder));
  }
  for (const id of [`${HELD}/index/Item0`, `${HELD}/nested/Item3`]) {
    assert.ok(model.excludedIds.has(id));
    assert.equal(reference.hrefOf(model, id), null);
    assert.equal(typeHtml({ text: 'Example', refs: [{ start: 0, end: 7, target: id }] }, model), 'Example');
  }
});

test('actual getStaticPaths filters HTML, Markdown, package llms and v1 redirect stubs, even with an unfiltered model', async () => {
  const expected = [...raw.routes.keys()].filter((r) => r !== '/reference' && !isExcludedRoute(r));
  const html = 'src/pages/reference/[...slug].astro';
  assert.deepEqual(Array.from(pageModule(html, raw).getStaticPaths(), (p) => p.props.route), expected);
  const md = pageModule('src/pages/reference/[...slug].md.ts', raw).getStaticPaths();
  assert.deepEqual(Array.from(md.filter((p) => p.props.route), (p) => p.props.route), expected);
  for (const p of md) assert.equal(isExcludedRoute(`/reference/${p.params.slug}`), false);
  const packages = pageModule('src/pages/reference/[lang]/[pkg]/llms.txt.ts', raw).getStaticPaths();
  assert.deepEqual(Array.from(packages, (p) => p.params.pkg), ['omega-kept', 'omega-hub', 'omega-visible', 'omega-other']);
  const legacy = routes.legacyRoutes(raw);
  assert.ok(legacy.size > 0);
  for (const [from, to] of legacy) { assert.equal(isExcludedRoute(from), false); assert.equal(isExcludedRoute(to), false); }
  assert.ok(legacy.has('/reference/typescript/omega-visible/index/Item0'));
  const redirects = {
    ...Object.fromEntries(legacy),
    [`${HELD_ROUTE}/index/Item0`]: '/reference/typescript/omega-visible/Item0',
    [`${HELD_ROUTE}/index`]: HELD_ROUTE,
    '/old-python': `${HELD_ROUTE}/`,
    '/old-how-to': HOW_TO,
  };
  const stubs = pageModule('src/pages/[...redirect].astro', model, redirects).getStaticPaths();
  for (const p of stubs) { assert.equal(isExcludedRoute('/' + p.params.redirect), false); assert.equal(isExcludedRoute(p.props.target), false); }
  assert.ok(stubs.some((p) => p.props.target === HOW_TO));
  for (const file of [html, 'src/pages/[...redirect].astro']) {
    const compiled = await transform(read(file), { filename: path.join(root, file) });
    assert.equal(compiled.diagnostics.filter((d) => d.severity === 1).length, 0);
  }
});

test('home, language/group listings, sidebar, search and llms only link emitted packages', async () => {
  for (const language of ['typescript', 'python']) {
    forbidden(reference.productGroups(model, language));
    forbidden(sidebarHtml(model, { language, route: `/reference/${language}` }));
    forbidden(search.symbolRows(model, language));
  }
  for (const route of ['/reference', '/reference/typescript', '/reference/typescript/-/core', '/reference/python']) {
    forbidden(viewFor(model, route));
    forbidden(markdown.markdownFor(model, route));
  }
  forbidden(markdown.llmsTxt(model));
  assert.match(markdown.llmsTxt(model), /\/reference\/typescript\/omega-hub/, 'lifted package is listed');
  for (const e of model.packages.values()) forbidden(markdown.packageLlmsTxt(model, e));
  for (const file of ['src/pages/reference/llms.txt.ts', 'src/pages/reference/symbols.json.ts', 'src/pages/reference/-/search/[lang].json.ts']) {
    for (const lang of ['typescript', 'python']) forbidden(await pageModule(file).GET({ params: { lang } }).text());
  }
});

test('generated navigation uses the template filter, drops held entries and keeps an unaffected how-to', async () => {
  const before = loader()('src/lib/omega-navigation.ts').omegaNavigation;
  const load = loader([], {}, undefined, excludedRoutes, [...excludedRoutes.pages, HOW_TO, '/docs/visible']);
  const after = load('src/lib/omega-navigation.ts').omegaNavigation;
  assert.deepEqual(JSON.parse(JSON.stringify(after)), visibility.filterNavigation(JSON.parse(JSON.stringify(before))));
  forbidden(after);
  assert.ok(JSON.stringify(after).includes(HOW_TO));
  const template = navigationModule({ sections: before, repo: 'fixture', commit: 'fixture' });
  assert.match(template, /import \{ filterNavigation \} from '\.\/hidden-routes.mjs'/);
  assert.match(template, /filterNavigation\(/);
  const outputs = await listingOutputs(load);
  for (const output of Object.values(outputs)) forbidden(output);
  for (const key of ['navigation', 'pages', 'llms.txt', 'llms-full.txt', 'search-data.json']) assert.ok(outputs[key].includes(HOW_TO), key);
});

test('links are plain text in compiled docs and reference HTML/Markdown, without editing generated content', () => {
  for (const href of [...excludedRoutes.pages, ...excludedRoutes.subtrees.map((p) => p + '/Thing')]) {
    const tree = { children: [{ type: 'element', tagName: 'a', properties: { href }, children: [{ type: 'text', value: 'Label' }] }] };
    rehypeHiddenLinks()(tree, { path: `${root}/src/pages${HOW_TO}.mdx` });
    assert.equal(tree.children[0].tagName, 'span');
    assert.equal(tree.children[0].properties.href, undefined);
    const doc = { markdown: `[Label](${href})` };
    assert.equal(docHtml(doc, { model }), '<p>Label</p>');
    assert.equal(mdForTwin(doc.markdown, { model }), 'Label');
    assert.equal(typeHtml({ text: 'Label', refs: [{ start: 0, end: 5, external: { href: `https://docs.futureagi.com${href}` } }] }, model), 'Label');
  }
  for (const href of [HOW_TO, INSTALLATION, '/reference/typescript/omega-hub/Thing']) {
    const tree = { children: [{ type: 'element', tagName: 'a', properties: { href }, children: [{ type: 'text', value: 'Keep' }] }] };
    rehypeHiddenLinks()(tree, { path: `${root}/src/pages${HOW_TO}.mdx` });
    assert.equal(tree.children[0].tagName, 'a', `lifted link stays a link: ${href}`);
    assert.match(docHtml({ markdown: `[Keep](${href})` }), /<a href=/);
    assert.match(mdForTwin(`[Keep](${href})`), /\[Keep\]/);
  }
});

test('build-generated hook removes actual output files before indexing, keeps neighboring pages and source MDX', async (t) => {
  const dir = fs.mkdtempSync(path.join(root, '.exclude-output-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const before = excludedRoutes.pages.map((p) => readDoc(p));
  const removed = [
    ...excludedRoutes.pages.flatMap((p) => [p + '/index.html', p + '.html', p + '.md']),
    ...excludedRoutes.subtrees.flatMap((p) => [p + '/index.html', p + '.md', p + '.html', p + '/index/Thing/index.html', p + '/-/all/2/index.html', p + '/llms.txt']),
  ];
  const kept = [HOW_TO + '/index.html', '/reference/typescript/omega-visible/index.html', INSTALLATION + '/index.html', INSTALLATION + '.md',
    '/docs/omega/index.html', '/reference/typescript/omega-hub/index.html', excludedRoutes.subtrees[0] + '-extra/index.html'];
  for (const p of [...removed, ...kept]) {
    const file = path.join(dir, p);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'fixture');
  }
  await excludeRoutes().hooks['astro:build:generated']({ dir: pathToFileURL(dir + '/') });
  for (const p of removed) assert.equal(fs.existsSync(path.join(dir, p)), false, p);
  for (const p of kept) assert.equal(fs.readFileSync(path.join(dir, p), 'utf8'), 'fixture', p);
  assert.deepEqual(excludedRoutes.pages.map((p) => readDoc(p)), before);
  const source = read('astro.config.mjs');
  assert.match(source, /import \{ excludeRoutes \} from '\.\/src\/plugins\/exclude-routes.mjs'/);
  assert.match(source, /integrations:\s*\[\s*excludeRoutes\(\)/);
  const filter = source.match(/filter: \(page\) => \{([\s\S]*?)\n\s*\},/)[1];
  const inSitemap = new Function('page', 'isHiddenRoute', 'notInSitemap', filter);
  for (const p of removed) assert.equal(inSitemap('https://docs.futureagi.com' + p, visibility.isHiddenRoute, new Set()), false, p);
  for (const route of [HOW_TO, INSTALLATION, '/docs/omega', '/reference/typescript/omega-hub']) {
    assert.equal(inSitemap('https://docs.futureagi.com' + route, visibility.isHiddenRoute, new Set()), true, route);
  }
});
