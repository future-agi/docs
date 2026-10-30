#!/usr/bin/env node
/** Offline source/model audit; no build, server, network, or generated-file writes.
 * node scripts/tools/excluded-route-links.mjs /absolute/path/to/inbound-links.json
 * Records producer-pending source links separately from emitted-link regressions.
 */
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { parse, postprocess, preprocess } from 'micromark';
import { excludedRoutes, isExcludedRoute } from '../../src/lib/excluded-routes.mjs';
import { buildModel, hrefOf, productGroups, routeOf } from '../../src/lib/reference/model.mjs';
import { readShards, readUsages } from '../../src/lib/reference/load.mjs';
import { legacyRoutes } from '../../src/lib/reference/routes.mjs';
import { typeHtml } from '../../src/lib/reference/render.mjs';
import { mdForTwin, docHtml } from '../../src/lib/reference/docs.mjs';
import { markdownFor, llmsTxt, packageLlmsTxt } from '../../src/lib/reference/markdown.mjs';
import { sidebarHtml } from '../../src/lib/reference/sidebar.mjs';
import { symbolRows } from '../../src/lib/reference/search.mjs';
import { usagesOf } from '../../src/lib/reference/learn.mjs';
import { loader } from '../../src/lib/__fixtures__/hidden-routes-loader.mjs';

net.Socket.prototype.connect = () => { throw new Error('network forbidden in exclusion audit'); };
globalThis.fetch = () => { throw new Error('fetch forbidden in exclusion audit'); };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const output = process.argv[2];
assert.ok(output && path.isAbsolute(output), 'Pass an absolute output JSON path');
const dataDir = path.join(root, 'src/data/reference');
const config = JSON.parse(fs.readFileSync(path.join(root, 'scripts/reference/reference.config.json'), 'utf8'));
const shards = readShards(dataDir);
const baseline = loader(); // isolated empty policy: source of truth for the pre-cut route set
const raw = baseline('src/lib/reference/model.mjs').buildModel(shards, { config });
const beforeLegacy = baseline('src/lib/reference/routes.mjs').legacyRoutes(raw);
const model = buildModel(shards, { config });
model.usages = readUsages(dataDir);
const afterLegacy = legacyRoutes(model);
const links = [];
const checks = [];
const remainingEmittedLinks = [];
const excludedHtml = [...raw.routes.keys()].filter((r) => isExcludedRoute(r));
const excludedLegacy = [...beforeLegacy.keys()].filter((r) => isExcludedRoute(r) || isExcludedRoute(beforeLegacy.get(r)));
const excludedPackages = [...raw.packages.values()].filter((e) => isExcludedRoute(e.route));

// Preserve exact route descriptions for every retained package, not only counts.
assert.deepEqual([...model.routes.keys()], [...raw.routes.keys()].filter((r) => !isExcludedRoute(r)));
for (const [route, desc] of model.routes) assert.deepEqual(desc, JSON.parse(JSON.stringify(raw.routes.get(route))));
assert.deepEqual([...afterLegacy], [...beforeLegacy].filter(([from, to]) => !isExcludedRoute(from) && !isExcludedRoute(to)));
checks.push('All retained HTML route descriptions and v1 redirect pairs are unchanged');

function scanListing(surface, text) {
  for (const route of [...excludedRoutes.pages, ...excludedRoutes.subtrees]) {
    if (text.includes(route)) remainingEmittedLinks.push({ surface, target: route });
  }
}
const languages = [...new Set([...model.packages.values()].map((e) => e.pkg.language))];
for (const language of languages) {
  scanListing(`language:${language}`, JSON.stringify(productGroups(model, language)));
  scanListing(`sidebar:${language}`, sidebarHtml(model, { language }));
  scanListing(`search:${language}`, JSON.stringify(symbolRows(model, language)));
}
for (const [route, r] of model.routes) {
  if (['home', 'language', 'group'].includes(r.type)) scanListing(route + '.md', markdownFor(model, route));
}
scanListing('/reference/llms.txt', llmsTxt(model));
for (const e of model.packages.values()) scanListing(e.route + '/llms.txt', packageLlmsTxt(model, e));
checks.push('All language/group/home listings, interface sidebars, search rows and package/global reference llms checked');
for (const e of excludedPackages) {
  links.push({
    source: path.join(root, 'src/lib/reference/model.mjs'), sourceRoute: `/reference/${e.pkg.language}`,
    target: e.route, kind: 'package-listing', status: 'SUPPRESSED-MODEL', emitted: false,
    surfaces: ['language HTML/Markdown', 'group HTML/Markdown', 'sidebar on every reference page', 'search', 'llms', 'sitemap'],
  });
}

// A Markdown token scan (not a URL grep): code examples are not inbound links.
function markdownLinks(content) {
  if (!/[\[<]/.test(content)) return [];
  const events = postprocess(parse().document().write(preprocess()(content, undefined, true)));
  const units = [];
  const code = [];
  const text = (t) => content.slice(t.start.offset, t.end.offset);
  const norm = (v) => v.replace(/\s+/g, ' ').trim().toUpperCase();
  let current;
  for (const [event, token] of events) {
    if (event !== 'enter') continue;
    if (['codeFenced', 'codeIndented', 'codeText'].includes(token.type)) code.push(token);
    if (token.type === 'link' || token.type === 'definition' || token.type === 'autolink') {
      current = { token }; units.push(current);
    } else if (current && token.start.offset < current.token.end.offset) {
      if (token.type === 'labelText' && !current.label) current.label = text(token);
      if (['resourceDestinationString', 'definitionDestinationString', 'autolinkProtocol'].includes(token.type)) current.href = text(token);
      if (token.type === 'referenceString' || token.type === 'definitionLabelString') current.reference = text(token);
    }
  }
  const defs = new Map(units.filter((u) => u.token.type === 'definition').map((u) => [norm(u.reference || ''), u.href]));
  const out = units.filter((u) => u.token.type !== 'definition').map((u) => ({ href: u.href || defs.get(norm(u.reference || u.label || '')), line: u.token.start.line, kind: 'markdown' }));
  for (const m of content.matchAll(/<([A-Za-z][\w.]*)\b[^>]*?\bhref\s*=\s*\{?\s*(["'])(.*?)\2\s*\}?[^>]*>/gs)) {
    if (code.some((t) => m.index >= t.start.offset && m.index < t.end.offset)) continue;
    out.push({ href: m[3], line: content.slice(0, m.index).split('\n').length, kind: m[1] });
  }
  return out.filter((l) => l.href);
}
function docsWalk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { docsWalk(file); continue; }
    if (!/\.mdx?$/.test(entry.name)) continue;
    const sourceRoute = '/' + path.relative(path.join(root, 'src/pages'), file).replace(/\.mdx?$/, '').replace(/\/index$/, '');
    if (isExcludedRoute(sourceRoute)) continue;
    const content = fs.readFileSync(file, 'utf8');
    for (const link of markdownLinks(content)) {
      if (!isExcludedRoute(link.href, sourceRoute)) continue;
      const pending = sourceRoute === '/docs/omega/how-to/tools/use-the-omega-hub' || sourceRoute === '/docs/omega/integrations/robotics/ros2';
      const neutralized = ['markdown', 'a', 'Card'].includes(link.kind);
      const row = { source: file, sourceRoute, line: link.line, target: link.href, kind: 'docs-' + link.kind,
        status: pending ? 'PRODUCER-PENDING' : neutralized ? 'SUPPRESSED-RENDERER' : 'REMAINING', emitted: !neutralized };
      links.push(row);
      if (!neutralized) remainingEmittedLinks.push(row);
    }
  }
}
docsWalk(path.join(root, 'src/pages'));
checks.push('Every emitted file-based Markdown/MDX page scanned for links, reference definitions, autolinks and literal JSX hrefs (code excluded)');

// Cross-package type/JSDoc refs and literal URLs remain in immutable shards but
// must not become links on any emitted symbol/module/package page.
function scanObject(value, location, pointer, owner) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.text === 'string' && value.refs?.some((r) => r.target && isExcludedRoute(routeOf(r.target)))) {
    scanListing(`${location.sourceRoute}:${pointer}`, typeHtml(value, model));
  }
  for (const [key, v] of Object.entries(value)) {
    const at = `${pointer}/${key}`;
    if (typeof v === 'string') {
      if (key === 'target' && /^\w+:[^/]+/.test(v) && isExcludedRoute(routeOf(v))) {
        assert.equal(hrefOf(model, v), null);
        links.push({ ...location, pointer: at, target: routeOf(v), targetId: v, kind: 'reference-cross-package', status: 'SUPPRESSED-MODEL', emitted: false });
      } else if (['href', 'url', 'docsUrl'].includes(key) && isExcludedRoute(v)) {
        links.push({ ...location, pointer: at, target: v, kind: 'reference-url', status: 'SUPPRESSED-RENDERER', emitted: false });
      } else if (['markdown', 'summary'].includes(key)) {
        for (const link of markdownLinks(v)) {
          if (!isExcludedRoute(link.href, location.sourceRoute)) continue;
          scanListing(location.sourceRoute + ':doc-html', docHtml({ markdown: v }, { model, pkgId: owner }));
          scanListing(location.sourceRoute + ':doc-md', mdForTwin(v, { model, pkgId: owner }));
          links.push({ ...location, pointer: at, target: link.href, kind: 'reference-markdown', status: 'SUPPRESSED-RENDERER', emitted: false });
        }
      }
    } else scanObject(v, location, at, owner);
  }
}
for (const shard of shards) {
  const e = model.packages.get(shard.package.id);
  if (!e) continue;
  const source = path.join(dataDir, shard.package.language, shard.package.slug + '.json');
  scanObject(shard.package, { source, sourceRoute: e.route }, '/package', e.pkg.id);
  for (const mod of shard.modules) {
    if (model.routes.has(routeOf(mod.id))) scanObject(mod, { source, sourceRoute: routeOf(mod.id) }, `/modules/${mod.id}`, e.pkg.id);
  }
  for (const sym of shard.symbols) {
    const sourceRoute = hrefOf(model, sym.id);
    if (!sourceRoute) continue;
    scanObject(sym, { source, sourceRoute }, `/symbols/${sym.id}`, e.pkg.id);
    scanListing(`${sourceRoute}:usages`, JSON.stringify(usagesOf(model, sym)));
  }
}
checks.push('Cross-package TypeText references, JSDoc targets, literal doc links and usage sidecar listings checked');

const aliases = excludedPackages.flatMap((e) => [
  ...(e.pkg.language === 'typescript' ? [`/reference/javascript/${e.pkg.slug}`] : []),
  ...(e.pkg.formerSlugs || []).map((s) => `/reference/${e.pkg.language}/${s}`),
]);
const excluded = {
  docs: excludedRoutes.pages,
  referenceHtml: excludedHtml,
  referenceMarkdown: excludedHtml.map((r) => r + '.md'),
  legacyHtml: excludedLegacy,
  legacyMarkdown: excludedLegacy.map((r) => r + '.md'),
  packageLlms: excludedPackages.map((e) => e.route + '/llms.txt'),
  aliases,
};
const report = {
  schemaVersion: 1,
  method: 'Offline source/model audit plus separate single-file route and build-hook tests; no full Astro build was run.',
  policy: excludedRoutes,
  excludedRouteCount: Object.values(excluded).reduce((n, list) => n + list.length, 0),
  excluded,
  checks,
  producerPendingCount: links.filter((l) => l.status === 'PRODUCER-PENDING').length,
  remainingEmittedLinkCount: remainingEmittedLinks.length,
  remainingEmittedLinks,
  links,
};
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ excludedRouteCount: report.excludedRouteCount, producerPending: report.producerPendingCount, remainingEmitted: remainingEmittedLinks.length, recordedLinks: links.length }));
assert.equal(remainingEmittedLinks.length, 0, 'An emitted listing or link still references an excluded route');
