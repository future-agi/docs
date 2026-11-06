// Run this file alone: NODE_OPTIONS=--max-old-space-size=600 node src/lib/hidden-routes.test.mjs
// Real navigation/endpoints with fixture IO; individual Astro/MDX compilation, never a site build.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { loader, listingOutputs, referenceOutputs, root, sampleRoutes } from './__fixtures__/hidden-routes-loader.mjs';
import { renderOne } from './__fixtures__/hidden-routes-render.mjs';
import { navigationModule } from '../../scripts/omega/lib/nav.mjs';

// A future dependency must not silently turn these offline checks into provider requests.
net.Socket.prototype.connect = () => { throw new Error('network forbidden in hidden-route checks'); };
globalThis.fetch = () => { throw new Error('fetch forbidden in hidden-route checks'); };
const read = (file) => fs.readFileSync(`${root}/${file}`, 'utf8');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const baseline = JSON.parse(read('src/lib/__fixtures__/hidden-routes-baseline.json'));
const routes = [...new Set(baseline.pages.map((page) => page.route))];
const renderCases = [
  ['base', 'src/layouts/BaseLayout.astro', { title: 'Fixture', dateModified: '2026-10-30T00:00:00Z' }],
  ['unlisted', 'src/layouts/BaseLayout.astro', { title: 'Fixture', dateModified: '2026-10-30T00:00:00Z', noindex: true }],
  ['docs', 'src/layouts/DocsLayout.astro', { frontmatter: { title: 'Fixture' }, headings: [] }],
  ['card', 'src/components/docs/Card.astro', { title: 'Fixture', href: sampleRoutes[0] }],
];

// These digests were recorded from the byte-verified 1aab9ca5 sources BEFORE edits,
// with exactly the same deterministic IO and component stubs used here.
test('empty policy keeps every listing output byte-identical to the frozen head', async () => {
  assert.equal(read('src/data/hidden-routes.json'), '[]\n', 'preparation must not activate the cut');
  const load = loader();
  for (const [name, text] of Object.entries(await listingOutputs(load))) {
    assert.equal(hash(text), baseline.outputs[name], name);
  }
  assert.equal(hash(referenceOutputs(load)), baseline.reference, 'reference guides, learn, install');
  for (const [name, file, props] of renderCases) {
    assert.equal(hash(await renderOne(file, load, sampleRoutes[0], props)), baseline.renders[name], file);
  }
});

test('one handwritten and one generated route disappear from every listing; disk sweeps cannot re-add them', async () => {
  const selected = sampleRoutes.slice(0, 3); // The third route is absent from the menu, but present on disk.
  const load = loader(selected);
  for (const [name, text] of Object.entries(await listingOutputs(load))) {
    for (const route of selected) assert.ok(!text.includes(route), `${name} lists ${route}`);
  }
  const nav = load('src/lib/navigation.ts');
  for (const route of selected) assert.equal(nav.isKnownHref(route), false);
  assert.ok(nav.allMenuPages().some((page) => page.href === '/docs/omega'));
  const outputs = await listingOutputs(load);
  assert.ok(outputs['llms.txt'].includes('/docs/visible'));
  assert.ok(outputs['llms-full.txt'].includes('/docs/visible'));
});

test('all 13 manifest entries collapse to 10 routes, and every selected route can be hidden', async () => {
  assert.equal(baseline.pages.length, 13);
  assert.equal(routes.length, 10);
  const load = loader(routes);
  for (const [name, text] of Object.entries(await listingOutputs(load))) {
    for (const route of routes) assert.ok(!text.includes(route), `${name} lists ${route}`);
  }
  const reference = referenceOutputs(load);
  for (const route of routes) assert.ok(!reference.includes(route), `reference lists ${route}`);
});

test('normalization is exact, external links and descendants stay visible, hidden parents retain visible children', () => {
  const route = sampleRoutes[0];
  const empty = loader()('src/lib/hidden-routes.mjs');
  const policy = loader([route])('src/lib/hidden-routes.mjs');
  const tree = [{ title: 'Folder', href: route, items: [{ title: 'Hidden', href: route }, { title: 'Visible', href: '/docs/visible' }] }];
  assert.equal(empty.filterNavigation(tree), tree);
  for (const suffix of ['', '/', '?tab=one#go', '/index', '.html', '/index.html/']) assert.equal(policy.isHiddenRoute(route + suffix), true, suffix);
  assert.equal(policy.isHiddenRoute(`https://docs.futureagi.com${route}`), true);
  assert.equal(policy.isHiddenRoute(`https://example.com${route}`), false);
  assert.equal(policy.isHiddenRoute(`${route}/child`), false);
  assert.equal(policy.isHiddenRoute('quickstart', '/docs/observe/index'), true);
  const filtered = policy.filterNavigation(tree);
  assert.equal(filtered[0].href, '/docs/visible');
  assert.equal(filtered[0].items.length, 1);
  assert.equal(tree[0].items.length, 2, 'source data must not mutate');
});

test('compiled layouts retain the URL content, set noindex follow, drop canonical and exclude Pagefind', async () => {
  for (const route of sampleRoutes.slice(0, 2)) {
    const load = loader([route]);
    const base = await renderOne('src/layouts/BaseLayout.astro', load, `${route}/`, { title: 'Fixture' });
    assert.match(base, /<meta name="robots" content="noindex, follow"/);
    assert.doesNotMatch(base, /rel="canonical"/);
    assert.match(base, /data-pagefind-ignore="all"/);
    assert.match(base, /Page remains at its original URL/);
    const docs = await renderOne('src/layouts/DocsLayout.astro', load, route, { frontmatter: { title: 'Fixture' }, headings: [] });
    assert.doesNotMatch(docs, /data-pagefind-body/);
    assert.ok(!docs.includes(`"item":"https://docs.futureagi.com${route}"`), 'breadcrumb must not relist hidden page');
    assert.match(docs, /Page remains at its original URL/);
    const card = await renderOne('src/components/docs/Card.astro', load, '/docs', { title: 'Fixture', href: route });
    assert.ok(!card.includes(`href="${route}"`));
  }
});

test('MDX index links and explicit anchors are unlinked only at compilation; empty trees stay identical', () => {
  const tree = { type: 'root', children: [
    { type: 'element', tagName: 'a', properties: { href: sampleRoutes[0] }, children: [{ type: 'text', value: 'Quickstart' }] },
    { type: 'mdxJsxTextElement', name: 'a', attributes: [{ type: 'mdxJsxAttribute', name: 'href', value: sampleRoutes[1] }], children: [] },
    { type: 'element', tagName: 'a', properties: { href: '/docs/visible' }, children: [] },
  ] };
  const before = JSON.stringify(tree);
  const file = { path: `${root}/src/pages/docs/index.mdx` };
  loader()('src/plugins/rehype-hidden-links.mjs').rehypeHiddenLinks()(tree, file);
  assert.equal(JSON.stringify(tree), before);
  loader(sampleRoutes.slice(0, 2))('src/plugins/rehype-hidden-links.mjs').rehypeHiddenLinks()(tree, file);
  assert.equal(tree.children[0].tagName, 'span');
  assert.equal(tree.children[0].children[0].value, 'Quickstart');
  assert.equal(tree.children[1].name, 'span');
  assert.equal(tree.children[2].properties.href, '/docs/visible');
  assert.match(read('astro.config.mjs'), /rehypePlugins: \[rehypeTableAlignToStyle, rehypeHiddenLinks\]/);
});

test('llms-full index Markdown cannot relist hidden pages; code examples remain verbatim', async () => {
  const prose = `[**Quickstart**](${sampleRoutes[1]}) and [observe][trace]\n\n[trace]: ${sampleRoutes[0]}\n\n[Visible](/docs/visible)`;
  const code = `\n\n\`[Example](${sampleRoutes[0]})\`\n\n\`\`\`md\n[Example](${sampleRoutes[1]})\n\`\`\``;
  const empty = loader()('src/lib/hidden-markdown.mjs').unlinkHiddenMarkdown;
  const hidden = loader(sampleRoutes.slice(0, 2))('src/lib/hidden-markdown.mjs').unlinkHiddenMarkdown;
  assert.equal(empty(prose + code, '/docs'), prose + code);
  const clean = hidden(prose, '/docs');
  assert.ok(!clean.includes(sampleRoutes[0]));
  assert.ok(!clean.includes(sampleRoutes[1]));
  assert.match(clean, /\*\*Quickstart\*\*/);
  assert.match(clean, /\[Visible\]\(\/docs\/visible\)/);
  assert.ok(hidden(prose + code, '/docs').endsWith(code));
  const raw = `---\ntitle: Fixture\ndescription: Fixture\n---\n${prose}`;
  const load = loader(sampleRoutes.slice(0, 2), {}, raw);
  const output = await (await load('src/pages/llms-full.txt.ts').GET()).text();
  for (const route of sampleRoutes.slice(0, 2)) assert.ok(!output.includes(route), `llms-full relinks ${route}`);
});

test('sitemap filter keeps its prior results with an empty policy and excludes all selected routes', () => {
  const body = read('astro.config.mjs').match(/filter: \(page\) => \{([\s\S]*?)\n      \},/)[1];
  const excluded = new Set(['/docs/redirect', '/docs/stub']);
  const evaluate = (source, hidden) => new Function('page', 'notInSitemap', 'isHiddenRoute', source);
  const old = evaluate(baseline.sitemapFilter);
  const current = evaluate(body);
  const empty = loader()('src/lib/hidden-routes.mjs').isHiddenRoute;
  const hidden = loader(routes)('src/lib/hidden-routes.mjs').isHiddenRoute;
  for (const path of [...routes, '/docs/visible', '/docs/redirect', '/docs/stub', '/reference/-/widgets', '/reference/typescript/x/-/all/2']) {
    const url = `https://docs.futureagi.com${path}`;
    assert.equal(current(url, excluded, empty), old(url, excluded), path);
    if (routes.includes(path)) assert.equal(current(url + '/', excluded, hidden), false);
  }
});

test('generated navigation is exactly the sync template output, not a manual fork', () => {
  const source = read('src/lib/omega-navigation.ts');
  const sections = JSON.parse(source.match(/filterNavigation\(([\s\S]*)\);\n$/)[1]);
  const { repo, commit } = JSON.parse(read('omega.lock.json'));
  assert.equal(source, navigationModule({ sections, repo, commit }));
  assert.match(read('scripts/tools/nav-reachability.mjs'), /else if \(isHiddenRoute\(route\)\) hidden.push/);
});

test('all scoped sources are byte-identical; individual handwritten/generated pages still compile at their original routes', async () => {
  const require = createRequire(import.meta.url);
  const mdxRequire = createRequire(require.resolve('@astrojs/mdx/package.json'));
  const { compile } = await import(mdxRequire.resolve('@mdx-js/mdx'));
  const plugin = loader(sampleRoutes.slice(0, 2))('src/plugins/rehype-hidden-links.mjs').rehypeHiddenLinks;
  for (const page of baseline.pages) assert.equal(hash(read(page.file)), page.sha256, page.file);
  for (const route of sampleRoutes.slice(0, 2)) {
    const page = baseline.pages.find((page) => page.route === route);
    assert.equal(`/${page.file.replace('src/pages/', '').replace(/\.mdx$/, '')}`, route);
    const raw = read(page.file);
    const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\s*/, '');
    const output = await compile({ value: body, path: `${root}/${page.file}` }, { format: 'mdx', rehypePlugins: [plugin] });
    assert.match(String(output), /export default/);
    assert.equal(hash(read(page.file)), page.sha256);
  }
});
