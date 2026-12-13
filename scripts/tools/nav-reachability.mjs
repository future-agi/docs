#!/usr/bin/env node
/**
 * Navigation reachability audit.
 *
 * Answers two questions about the docs site:
 *   1. Which pages does the site build under src/pages/docs (including the
 *      generated Omega pages under src/pages/docs/omega) that NO menu item, tab
 *      or sidebar entry links to? (A reader can only reach them by search or by
 *      a link inside another page.)
 *   2. Which navigation entries point at pages that do not exist?
 *
 * Usage:
 *   node scripts/tools/nav-reachability.mjs            # report, grouped by section
 *   node scripts/tools/nav-reachability.mjs --json     # machine-readable report on stdout
 *   node scripts/tools/nav-reachability.mjs --strict   # also fail on nav entries that hit a redirect
 *   node scripts/tools/nav-reachability.mjs --limit 20 # list at most 20 pages per section (default: all)
 *   node scripts/tools/nav-reachability.mjs --section omega          # list only this section's unreachable pages
 *                                                                    # (omega matches every omega/*; counts stay site-wide)
 *
 * Exit codes:
 *   0  every page is reachable (or allowlisted) and every nav entry resolves
 *   1  findings: unreachable pages not on the allowlist, or nav entries to missing pages
 *      (with --strict, also nav entries that point at a redirect source)
 *   2  the tool could not run (e.g. src/lib/navigation.ts does not load; another
 *      agent may be mid-edit: rerun once the file is saved)
 *
 * What counts as "reached": exactly what the rendered navigation links to. The
 * header product menu and the mobile drawer list every `lifecycleMenu` item
 * (item.href), the tab strip and the drawer list every tab of an item (tab.href),
 * and the sidebar lists every href under `tab.groups` (recursively). The tool
 * loads `lifecycleMenu` from src/lib/navigation.ts itself (through Vite's SSR
 * loader, because navigation.ts uses `import.meta.glob` to pick up the generated
 * src/lib/omega-navigation.ts), so it sees the same menu Astro renders,
 * including the "Platform setup > More" tab that collects unplaced pages.
 * `getActiveNav()`'s nearest-ancestor fallback does NOT count: a page that is
 * only "near" a listed page shows a sidebar but no entry leads to it.
 *
 * Nav entries checked for missing targets: every href in the rendered menu,
 * plus the RAW hrefs of `tabNavigation` (navigation.ts) and `omegaNavigation`
 * (omega-navigation.ts). The raw pass matters because the Omega sidebar
 * converter drops a parent item's own href when it has children, so a raw Omega
 * entry can point at nothing and never show up in the rendered menu. A target
 * "exists" when any file under src/pages builds that route (so `/` and
 * `/changelog` count). A target that is only a redirect source in
 * src/lib/redirects.ts works for readers but is stale: it is reported as a
 * warning, and fails the run only under --strict. src/lib/api-navigation.ts is
 * not rendered navigation (no page reads it; nav badges take each page's own
 * method, src/lib/api/page-methods.mjs); its missing targets are listed as
 * warnings and never fail the run.
 *
 * Allowlist: scripts/tools/nav-hidden.json, `{ "hidden": [...] }`. Each entry is
 * a route ("/docs/foo/bar"), a prefix glob ("/docs/foo/**"), or an object
 * `{ "path": "/docs/foo", "reason": "why it is hidden" }`. Allowlisted pages are
 * counted but do not fail the run. Entries that match no page, or match only
 * pages that are now reachable, are reported as stale (warning). A page whose
 * frontmatter says `unlisted: true` (the Omega sync marks empty stub pages this
 * way) is hidden on purpose and needs no allowlist entry; one the navigation
 * links anyway is reported as a warning.
 *
 * The tool reads files only; it writes nothing into the repo. Vite's cache for
 * the loader goes to the OS temp directory, not node_modules/.vite.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isHiddenRoute } from '../../src/lib/hidden-routes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const PAGES_DIR = path.join(ROOT, 'src/pages');
const DOCS_DIR = path.join(PAGES_DIR, 'docs');
const NAV_FILE = 'src/lib/navigation.ts';
const OMEGA_NAV_FILE = 'src/lib/omega-navigation.ts';
const API_NAV_FILE = 'src/lib/api-navigation.ts';
const REDIRECTS_FILE = 'src/lib/redirects.ts';
const ALLOWLIST_FILE = path.join(__dirname, 'nav-hidden.json');

// ── Arguments ───────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const option = (name) => {
  const i = argv.indexOf(name);
  if (i === -1) return undefined;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) fail(`${name} needs a value`);
  return v;
};
function fail(message) {
  console.error(`nav-reachability: ${message}`);
  process.exit(2);
}
if (flag('--help') || flag('-h')) {
  const src = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
  console.log(src.slice(src.indexOf('/**') + 3, src.indexOf('*/')).replace(/^ \* ?/gm, ''));
  process.exit(0);
}
const asJson = flag('--json');
const strict = flag('--strict');
const limit = option('--limit') !== undefined ? Number(option('--limit')) : Infinity;
if (Number.isNaN(limit)) fail('--limit must be a number');
const onlySection = option('--section');

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Same semantics as `normalizeHref` in navigation.ts (used until it is loaded). */
let normalizeHref = (href) => {
  let h = href.split('#')[0].split('?')[0];
  h = h.replace(/\.html$/, '').replace(/\/index$/, '');
  h = h.replace(/\/+$/, '');
  return h || '/';
};

const isExternal = (href) => /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//');

/** Section a route belongs to: /docs/<seg>, and /docs/omega/<seg> for Omega. */
function sectionOf(route) {
  const parts = route.split('/').filter(Boolean); // ['docs', 'observe', ...]
  if (parts[0] !== 'docs') return parts[0] ?? '(root)';
  if (parts.length === 1) return 'docs (index)';
  if (parts[1] === 'omega') return parts.length > 2 ? `omega/${parts[2]}` : 'omega (index)';
  return parts[1];
}

/** Line numbers of every literal occurrence of `href` in a source file (quoted forms only). */
const sourceCache = new Map();
function linesOf(relFile, href) {
  if (!sourceCache.has(relFile)) {
    const abs = path.join(ROOT, relFile);
    sourceCache.set(relFile, fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8').split('\n') : []);
  }
  const lines = sourceCache.get(relFile);
  const needles = [`'${href}'`, `"${href}"`, `\`${href}\``];
  const out = [];
  lines.forEach((l, i) => {
    if (needles.some((n) => l.includes(n))) out.push(i + 1);
  });
  return out;
}

// ── 1. Pages the site builds ────────────────────────────────────────────────

const PAGE_EXT = /\.(mdx|md|astro|html)$/;
const ENDPOINT_EXT = /\.(js|ts)$/; // Astro endpoints (e.g. feed.xml.ts) build a route too

/** route → [source files], for every page under `dir`. */
function collectRoutes(dir, baseRoute, out, { endpoints }) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectRoutes(full, `${baseRoute}/${entry.name}`, out, { endpoints });
      continue;
    }
    let name;
    if (PAGE_EXT.test(entry.name)) name = entry.name.replace(PAGE_EXT, '');
    else if (endpoints && ENDPOINT_EXT.test(entry.name) && !entry.name.endsWith('.d.ts')) name = entry.name.replace(ENDPOINT_EXT, '');
    else continue;
    const route = name === 'index' ? baseRoute || '/' : `${baseRoute}/${name}`;
    const rel = path.relative(ROOT, full);
    if (!out.has(route)) out.set(route, []);
    out.get(route).push(rel);
  }
  return out;
}

const docsRoutes = collectRoutes(DOCS_DIR, '/docs', new Map(), { endpoints: false });
const siteRoutes = collectRoutes(PAGES_DIR, '', new Map(), { endpoints: true });

const dynamicPages = [...docsRoutes.entries()].filter(([r]) => /\[.+\]/.test(r));
const collisions = [...docsRoutes.entries()].filter(([, files]) => files.length > 1);
// Dynamic routes cannot be enumerated from the file name; they are listed, not audited.
for (const [r] of dynamicPages) docsRoutes.delete(r);
const pages = new Set(docsRoutes.keys());
const siteRouteSet = new Set([...siteRoutes.keys()].filter((r) => !/\[.+\]/.test(r)));

// ── 2. Load the navigation ──────────────────────────────────────────────────

async function loadNavigation() {
  let createServer;
  try {
    ({ createServer } = await import('vite'));
  } catch (e) {
    fail(`cannot import vite from node_modules (run npm install): ${e.message}`);
  }
  const cacheDir = path.join(os.tmpdir(), 'unified-docs-nav-reachability-vite');
  const server = await createServer({
    configFile: false,
    root: ROOT,
    appType: 'custom',
    logLevel: 'silent',
    cacheDir,
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  const load = async (rel, required) => {
    if (!fs.existsSync(path.join(ROOT, rel))) {
      if (required) throw new Error(`${rel} does not exist`);
      return {};
    }
    try {
      return await server.ssrLoadModule(`/${rel}`);
    } catch (e) {
      const where = e.loc ? ` (${path.relative(ROOT, e.loc.file ?? path.join(ROOT, rel))}:${e.loc.line}:${e.loc.column})` : '';
      // esbuild puts the useful part ("ERROR: Expected ...") on a later line, after an absolute path.
      const lines = String(e.message).split('\n').map((l) => l.split(ROOT + path.sep).join('')).filter(Boolean);
      let detail = lines.find((l) => /ERROR:|SyntaxError|is not defined|Cannot find|does not provide/.test(l)) ?? lines[0];
      if (detail.includes('ERROR:')) detail = detail.slice(detail.indexOf('ERROR:') + 'ERROR:'.length).trim();
      throw new Error(`${rel} failed to load${where}: ${detail}`);
    }
  };
  try {
    const nav = await load(NAV_FILE, true);
    const omega = await load(OMEGA_NAV_FILE, false);
    const api = await load(API_NAV_FILE, false);
    const redirects = await load(REDIRECTS_FILE, false);
    return { nav, omega, api, redirects, warnings };
  } finally {
    console.warn = origWarn;
    await server.close();
  }
}

let loaded;
try {
  loaded = await loadNavigation();
} catch (e) {
  fail(`${e.message}\n  If another agent is editing the navigation right now, rerun once the file is saved.`);
}
const { nav, omega, api, redirects, warnings: navWarnings } = loaded;
if (!Array.isArray(nav.lifecycleMenu)) fail(`${NAV_FILE} does not export lifecycleMenu (the menu this audit reads)`);
if (typeof nav.normalizeHref === 'function') normalizeHref = nav.normalizeHref;

const redirectSources = new Map(
  Object.entries(redirects.redirectMap ?? {}).map(([from, to]) => [normalizeHref(from), to]),
);

// ── 3. What the rendered navigation reaches ─────────────────────────────────

/** normalized href → [{ where, title, source }] */
const reached = new Map();
function reach(href, where, title, source) {
  if (!href || isExternal(href)) return;
  const h = normalizeHref(href);
  if (!reached.has(h)) reached.set(h, []);
  reached.get(h).push({ href, where, title, source });
}
function walkItems(items, where, source) {
  for (const it of items ?? []) {
    if (it.href) reach(it.href, where, it.title, source);
    if (it.items) walkItems(it.items, `${where} > ${it.title}`, source);
  }
}
let menuItemCount = 0;
let tabCount = 0;
for (const section of nav.lifecycleMenu) {
  for (const item of section.items ?? []) {
    menuItemCount++;
    reach(item.href, `menu: ${item.item}`, item.item, 'menu');
    for (const tab of item.tabs ?? []) {
      tabCount++;
      const src = tab.source ?? 'platform';
      reach(tab.href, `${item.item} > tab ${tab.tab}`, tab.tab, src);
      for (const g of tab.groups ?? []) walkItems(g.items, `${item.item} > ${tab.tab} > ${g.group}`, src);
    }
  }
}

// ── 4. Raw navigation sources (for missing targets and diagnostics) ─────────

/** { href, title, where, file } for every raw entry of a source. */
function rawTabNavigation() {
  const out = [];
  const walk = (items, where) => {
    for (const it of items ?? []) {
      if (it.href) out.push({ href: it.href, title: it.title, where, file: NAV_FILE });
      if (it.items) walk(it.items, `${where} > ${it.title}`);
    }
  };
  for (const t of nav.tabNavigation ?? []) {
    if (t.href) out.push({ href: t.href, title: t.tab, where: `tabNavigation ${t.tab}`, file: NAV_FILE });
    for (const g of t.groups ?? []) walk(g.items, `tabNavigation ${t.tab} > ${g.group}`);
  }
  return out;
}
function rawOmegaNavigation() {
  const out = [];
  for (const s of omega.omegaNavigation ?? []) {
    if (s.href) out.push({ href: s.href, title: s.tab, where: `omega ${s.section} > tab ${s.tab}`, file: OMEGA_NAV_FILE, kind: 'tab' });
    for (const g of s.groups ?? []) {
      for (const it of g.items ?? []) {
        const hasChildren = !!(it.items && it.items.length);
        if (it.href) out.push({ href: it.href, title: it.title, where: `omega ${s.section} > ${s.tab} > ${g.group}`, file: OMEGA_NAV_FILE, kind: hasChildren ? 'parent' : 'item' });
        for (const c of it.items ?? []) {
          if (c.href) out.push({ href: c.href, title: c.title, where: `omega ${s.section} > ${s.tab} > ${g.group} > ${it.title}`, file: OMEGA_NAV_FILE, kind: 'item' });
        }
      }
    }
  }
  return out;
}
function rawApiNavigation() {
  const out = [];
  for (const g of api.apiNavigation ?? []) {
    for (const it of g.items ?? []) if (it.href) out.push({ href: it.href, title: it.title, where: `apiNavigation ${g.title}`, file: API_NAV_FILE });
  }
  return out;
}
const rawTab = rawTabNavigation();
const rawOmega = rawOmegaNavigation();
const rawApi = rawApiNavigation();

// ── 5. Missing targets ──────────────────────────────────────────────────────

function classify(href) {
  const h = normalizeHref(href);
  if (siteRouteSet.has(h)) return 'ok';
  if (redirectSources.has(h)) return 'redirect';
  return 'missing';
}

/** Merge entries that point at the same target; keep every place they come from. */
function targetReport(entries) {
  const byTarget = new Map();
  for (const e of entries) {
    if (!e.href || isExternal(e.href)) continue;
    const status = classify(e.href);
    if (status === 'ok') continue;
    const h = normalizeHref(e.href);
    if (!byTarget.has(h)) byTarget.set(h, { target: h, status, redirectsTo: redirectSources.get(h), refs: [] });
    const lines = e.file ? linesOf(e.file, e.href) : [];
    byTarget.get(h).refs.push({
      title: e.title,
      where: e.where,
      at: e.file ? `${e.file}${lines.length ? `:${lines.join(',')}` : ''}` : undefined,
    });
  }
  return [...byTarget.values()].sort((a, b) => a.target.localeCompare(b.target));
}

const renderedEntries = [...reached.values()].flat().map((r) => ({
  href: r.href,
  title: r.title,
  where: `rendered ${r.where}`,
  file: r.source === 'omega' ? OMEGA_NAV_FILE : NAV_FILE,
}));
// Rendered first so each target's refs start with where a reader sees it.
const navTargets = targetReport([...renderedEntries, ...rawTab, ...rawOmega]);
for (const t of navTargets) {
  // The same href is often both rendered and raw; keep one ref per (where) and collapse the source lines.
  const seen = new Set();
  t.refs = t.refs.filter((r) => (seen.has(r.where) ? false : seen.add(r.where)));
}
const navMissing = navTargets.filter((t) => t.status === 'missing');
const navRedirect = navTargets.filter((t) => t.status === 'redirect');
const apiMissing = targetReport(rawApi);

// ── 6. Unreachable pages, allowlist ─────────────────────────────────────────

let allow = { hidden: [] };
if (fs.existsSync(ALLOWLIST_FILE)) {
  try {
    allow = JSON.parse(fs.readFileSync(ALLOWLIST_FILE, 'utf8'));
  } catch (e) {
    fail(`${path.relative(ROOT, ALLOWLIST_FILE)} is not valid JSON: ${e.message}`);
  }
}
if (!Array.isArray(allow.hidden)) fail(`${path.relative(ROOT, ALLOWLIST_FILE)} needs a "hidden" array`);
const allowRules = allow.hidden.map((e) => {
  const p = typeof e === 'string' ? e : e?.path;
  if (typeof p !== 'string' || !p.startsWith('/')) fail(`bad allowlist entry ${JSON.stringify(e)}: need a route starting with "/"`);
  const reason = typeof e === 'object' ? e.reason : undefined;
  if (p.endsWith('/**')) {
    const prefix = normalizeHref(p.slice(0, -3));
    return { path: p, reason, test: (r) => r === prefix || r.startsWith(`${prefix}/`) };
  }
  const exact = normalizeHref(p);
  return { path: p, reason, test: (r) => r === exact };
});

const omegaParentHrefs = new Set(rawOmega.filter((e) => e.kind === 'parent').map((e) => normalizeHref(e.href)));
const rawTabHrefs = new Set(rawTab.map((e) => normalizeHref(e.href)));
const rawOmegaHrefs = new Set(rawOmega.map((e) => normalizeHref(e.href)));
const apiHrefs = new Set(rawApi.map((e) => normalizeHref(e.href)));

function whyUnreached(route) {
  if (omegaParentHrefs.has(route)) return `listed in ${OMEGA_NAV_FILE} as the parent of a group, but the sidebar converter drops a parent's own link`;
  if (rawOmegaHrefs.has(route)) return `listed in ${OMEGA_NAV_FILE} but not rendered in any menu tab`;
  if (rawTabHrefs.has(route)) return `listed in tabNavigation (${NAV_FILE}) but not rendered in any menu tab`;
  if (apiHrefs.has(route)) return `listed only in ${API_NAV_FILE} (not rendered navigation)`;
  return undefined;
}

/**
 * A page whose frontmatter says `unlisted: true` is hidden on purpose: built so links to it
 * resolve, but kept out of the navigation, search and llms files (the Omega sync marks
 * empty stub pages this way). It needs no allowlist entry.
 */
function isUnlisted(file) {
  try {
    const raw = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    return !!fm && /^unlisted:\s*true\s*$/m.test(fm[1]);
  } catch {
    return false;
  }
}

const unreachable = [];
const hidden = [];
const listedUnlisted = [];
for (const route of [...pages].sort()) {
  const file = docsRoutes.get(route)[0];
  if (reached.has(route)) {
    if (isUnlisted(file)) listedUnlisted.push({ route, file });
    continue;
  }
  const rule = allowRules.find((r) => r.test(route));
  const entry = { route, section: sectionOf(route), file, note: whyUnreached(route) };
  if (rule) hidden.push({ ...entry, allowedBy: rule.path, reason: rule.reason });
  else if (isUnlisted(file)) hidden.push({ ...entry, allowedBy: 'frontmatter unlisted: true', reason: 'marked unlisted in its frontmatter' });
  else if (isHiddenRoute(route)) hidden.push({ ...entry, allowedBy: 'src/data/hidden-routes.json', reason: 'route-level listing policy' });
  else unreachable.push(entry);
}
const staleAllow = allowRules
  .filter((r) => ![...pages].some((p) => r.test(p) && !reached.has(p)))
  .map((r) => ({ path: r.path, why: [...pages].some((p) => r.test(p)) ? 'every page it matches is now reachable' : 'matches no page' }));

// ── 7. Report ───────────────────────────────────────────────────────────────

const bySection = new Map();
for (const u of unreachable) {
  if (!bySection.has(u.section)) bySection.set(u.section, []);
  bySection.get(u.section).push(u);
}
const sectionTotals = new Map();
for (const p of pages) sectionTotals.set(sectionOf(p), (sectionTotals.get(sectionOf(p)) ?? 0) + 1);

const reachedPages = [...pages].filter((p) => reached.has(p)).length;
const failing = unreachable.length + navMissing.length + (strict ? navRedirect.length : 0);

if (asJson) {
  console.log(
    JSON.stringify(
      {
        ok: failing === 0,
        strict,
        omega: omega.omegaSource ?? null,
        counts: {
          pages: pages.size,
          reachedPages,
          unreachable: unreachable.length,
          hidden: hidden.length,
          listedUnlisted: listedUnlisted.length,
          menuItems: menuItemCount,
          tabs: tabCount,
          navLinks: [...reached.values()].reduce((n, r) => n + r.length, 0),
          navMissing: navMissing.length,
          navRedirect: navRedirect.length,
          apiNavMissing: apiMissing.length,
          collisions: collisions.length,
        },
        unreachableBySection: Object.fromEntries(
          [...bySection.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([s, list]) => [s, { total: sectionTotals.get(s), pages: list }]),
        ),
        navMissing,
        navRedirect,
        apiNavMissing: apiMissing,
        hidden,
        staleAllowlist: staleAllow,
        collisions: collisions.map(([route, files]) => ({ route, files })),
        dynamicRoutes: dynamicPages.map(([route, files]) => ({ route, files })),
        navigationWarnings: navWarnings,
      },
      null,
      2,
    ),
  );
  process.exit(failing ? 1 : 0);
}

const out = [];
const say = (s = '') => out.push(s);
say('');
say('  Navigation reachability');
say('  ──────────────────────────────────────────────');
if (omega.omegaSource) say(`  Omega nav:             ${omega.omegaSource.repo}@${String(omega.omegaSource.commit).slice(0, 12)}`);
say(`  Pages (src/pages/docs): ${pages.size}`);
say(`  Menu:                  ${menuItemCount} items, ${tabCount} tabs, ${reached.size} distinct targets`);
say(`  Reached by the nav:    ${reachedPages}`);
const hiddenByRoute = hidden.filter((h) => h.allowedBy === 'src/data/hidden-routes.json').length;
const hiddenByList = hidden.filter((h) => h.allowedBy !== 'frontmatter unlisted: true' && h.allowedBy !== 'src/data/hidden-routes.json').length;
const hiddenUnlisted = hidden.length - hiddenByList - hiddenByRoute;
const hiddenNote = [hiddenByList ? `${hiddenByList} allowlisted in nav-hidden.json` : '', hiddenUnlisted ? `${hiddenUnlisted} unlisted in frontmatter` : '', hiddenByRoute ? `${hiddenByRoute} hidden by route policy` : ''].filter(Boolean).join(', ');
say(`  Unreachable:           ${unreachable.length}${unreachable.length ? '  FAIL' : '  ok'}${hiddenNote ? `   (hidden on purpose: ${hiddenNote})` : ''}`);
if (listedUnlisted.length) say(`  Unlisted but in nav:   ${listedUnlisted.length}  warn`);
say(`  Nav -> missing page:   ${navMissing.length}${navMissing.length ? '  FAIL' : '  ok'}`);
say(`  Nav -> redirect:       ${navRedirect.length}${navRedirect.length ? (strict ? '  FAIL (--strict)' : '  warn') : '  ok'}`);
if (apiMissing.length) say(`  api-navigation.ts -> missing: ${apiMissing.length}  warn (not rendered)`);
if (collisions.length) say(`  Route collisions:      ${collisions.length}  warn`);
say('');

if (navWarnings.length) {
  say('  NAVIGATION WARNINGS (printed by navigation.ts while loading):');
  for (const w of navWarnings) say(`    ${w}`);
  say('');
}

if (navMissing.length) {
  say('  NAV ENTRIES -> MISSING PAGES:');
  for (const t of navMissing) {
    say(`    x ${t.target}`);
    for (const r of t.refs) say(`        ${r.where}  "${r.title}"${r.at ? `  (${r.at})` : ''}`);
  }
  say('');
}

if (navRedirect.length) {
  say(`  NAV ENTRIES -> REDIRECT SOURCES (they work, but link the target instead)${strict ? '' : ' [warn]'}:`);
  for (const t of navRedirect) {
    say(`    ~ ${t.target}  ->  ${t.redirectsTo}`);
    for (const r of t.refs) say(`        ${r.where}  "${r.title}"${r.at ? `  (${r.at})` : ''}`);
  }
  say('');
}

if (unreachable.length) {
  say('  UNREACHABLE PAGES (no menu item, tab or sidebar entry links here), by section:');
  const sections = [...bySection.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [section, list] of sections) {
    if (onlySection && section !== onlySection && !section.startsWith(`${onlySection}/`) && !section.startsWith(`${onlySection} (`)) continue;
    say(`    ${section}  (${list.length} of ${sectionTotals.get(section)} pages)`);
    for (const u of list.slice(0, limit)) say(`      - ${u.route}${u.note ? `   [${u.note}]` : ''}`);
    if (list.length > limit) say(`      ... and ${list.length - limit} more (raise --limit)`);
  }
  say('');
}

if (apiMissing.length) {
  say('  api-navigation.ts ENTRIES -> MISSING PAGES [warn, not rendered navigation]:');
  for (const t of apiMissing.slice(0, limit)) say(`    ? ${t.target}${t.refs[0]?.at ? `  (${t.refs[0].at})` : ''}`);
  if (apiMissing.length > limit) say(`    ... and ${apiMissing.length - limit} more`);
  say('');
}

if (collisions.length) {
  say('  ROUTE COLLISIONS (two files build one route; Astro keeps one) [warn]:');
  for (const [route, files] of collisions) say(`    ! ${route}: ${files.join(', ')}`);
  say('');
}

if (dynamicPages.length) {
  say('  DYNAMIC ROUTES under src/pages/docs (not audited: routes come from getStaticPaths):');
  for (const [route, files] of dynamicPages) say(`    ${route}  (${files.join(', ')})`);
  say('');
}

if (listedUnlisted.length) {
  say('  PAGES MARKED unlisted: true THAT THE NAVIGATION LINKS ANYWAY [warn]:');
  for (const u of listedUnlisted.slice(0, limit)) say(`    ~ ${u.route}  (${u.file})`);
  say('');
}

if (staleAllow.length) {
  say('  STALE ALLOWLIST ENTRIES in scripts/tools/nav-hidden.json [warn]:');
  for (const s of staleAllow) say(`    ${s.path}: ${s.why}`);
  say('');
}

if (!failing) say('  All pages are reachable from the navigation and every nav entry resolves.\n');
else if (unreachable.length)
  say('  To fix: add the page to a sidebar group (src/lib/navigation.ts, or the Omega sync for omega pages),\n  or, if it is deliberately hidden, add it to scripts/tools/nav-hidden.json with a reason.\n');

console.log(out.join('\n'));
process.exit(failing ? 1 : 0);
