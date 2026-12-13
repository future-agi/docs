#!/usr/bin/env node
/**
 * Internal link and anchor checker for the BUILT site.
 *
 * scripts/audit-links.mjs reads MDX sources and drops every `#anchor`, so it
 * cannot see a link to a heading that does not exist, links written by
 * components and layouts, or links in generated pages. This tool reads the
 * build output instead: for every HTML page under the dist directory it checks
 * that each internal `<a href>` (and `<area href>`) resolves to a built page or
 * file, and that each `#fragment` names an element `id` (or `<a name>`) on the
 * target page.
 *
 * Usage (build first: `npm run build`, or `npx astro build --outDir <dir>`):
 *   node scripts/tools/internal-links.mjs                      # check ./dist
 *   node scripts/tools/internal-links.mjs --dist <dir>         # check another build output
 *   node scripts/tools/internal-links.mjs --from /docs/omega   # only check links ON pages under this path
 *   node scripts/tools/internal-links.mjs --assets             # also check <link href> and src= (img, script, source, iframe, ...)
 *   node scripts/tools/internal-links.mjs --strict             # also fail on links to redirect pages
 *   node scripts/tools/internal-links.mjs --limit 50           # targets listed per category (default 40; 0 = all)
 *   node scripts/tools/internal-links.mjs --sources 5          # linking pages shown per target (default 3)
 *   node scripts/tools/internal-links.mjs --json               # machine-readable report on stdout
 *
 * Exit codes:
 *   0  every internal link and anchor resolves
 *   1  findings: links to missing pages/files, or #anchors missing on the target page
 *      (with --strict, also links that land on a redirect page)
 *   2  the tool could not run (no dist, or a dist that looks half-written)
 *
 * Rules:
 *   - Internal = root-relative (`/docs/x`), page-relative (`x`, `../x`), fragment-only
 *     (`#x`), or absolute on the site origin (https://docs.futureagi.com, from
 *     astro.config.mjs `site`). mailto:, tel:, javascript:, data: and other origins are skipped.
 *   - A route resolves when dist has `<route>/index.html`, `<route>.html`, or the exact
 *     file (for /llms.txt, images, ...). Trailing slashes, `/index.html` and `.html`
 *     are ignored; `?query` is ignored.
 *   - Redirect pages (Astro writes `<meta http-equiv="refresh">` pages for
 *     src/lib/redirects.ts) resolve, are reported as a warning, and are followed
 *     (up to 5 hops) for the anchor check.
 *   - `#` and `#top` always resolve (the HTML spec scrolls to the top); `#:~:text=`
 *     fragments are skipped.
 *   - Page-relative hrefs are resolved against the page URL WITHOUT a trailing slash
 *     (the form the navigation links to). One that only resolves WITH a trailing
 *     slash is reported as a warning, since it breaks depending on how the host
 *     serves directory pages.
 *   - `<script>`, `<style>`, `<template>` and comments are ignored. Ids created by
 *     client-side JavaScript are not in the HTML, so an anchor that only works after
 *     hydration is reported as missing.
 *   - A broken target linked from most pages is labelled "site chrome": it comes from
 *     the header, sidebar or footer, so fix it once in src/components or src/lib.
 *
 * Memory: pages are processed one at a time and never all held at once (the
 * site has ~25k pages, ~23k of them under /reference). A first pass records the
 * redirect pages; the second checks each page's links as it reads it and queues
 * only #anchors on OTHER pages, by target; a third reads just those targets for
 * their ids. Peak memory is the route index plus the anchor queue, not the
 * whole site, so the check fits the CI build heap (--max-old-space-size=4096).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

// ── Arguments ───────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
function option(name, fallback) {
  const i = argv.indexOf(name);
  if (i === -1) return fallback;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) fail(`${name} needs a value`);
  return v;
}
function fail(message) {
  console.error(`internal-links: ${message}`);
  process.exit(2);
}
if (flag('--help') || flag('-h')) {
  const src = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
  console.log(src.slice(src.indexOf('/**') + 3, src.indexOf('*/')).replace(/^ \* ?/gm, ''));
  process.exit(0);
}
const DIST = path.resolve(ROOT, option('--dist', 'dist'));
const asJson = flag('--json');
const strict = flag('--strict');
const checkAssets = flag('--assets');
const fromPrefix = option('--from');
const limitArg = Number(option('--limit', '40'));
const LIMIT = limitArg === 0 ? Infinity : limitArg;
const SOURCES = Number(option('--sources', '3'));
if (Number.isNaN(LIMIT) || Number.isNaN(SOURCES)) fail('--limit and --sources must be numbers');

function siteOrigin() {
  try {
    const cfg = fs.readFileSync(path.join(ROOT, 'astro.config.mjs'), 'utf8');
    const m = cfg.match(/\bsite\s*:\s*['"]([^'"]+)['"]/);
    if (m) return new URL(m[1]).origin;
  } catch {}
  return 'https://docs.futureagi.com';
}
const ORIGIN = siteOrigin();
const distLabel = () => {
  const rel = path.relative(ROOT, DIST);
  return rel === '' ? '.' : rel.startsWith('..') ? DIST : rel;
};
const ORIGIN_HOSTS = new Set([new URL(ORIGIN).host, `www.${new URL(ORIGIN).host}`]);

// ── Sanity checks on the dist directory ─────────────────────────────────────

if (!fs.existsSync(DIST)) fail(`${DIST} does not exist; build the site first (npm run build)`);
if (!fs.existsSync(path.join(DIST, 'index.html')) || !fs.existsSync(path.join(DIST, '_astro'))) {
  fail(`${DIST} has no index.html or _astro/: it is not a finished Astro build (a build may still be writing it)`);
}

// ── 1. Index the build ──────────────────────────────────────────────────────

/** route ("/docs/x", "/") → html file; exact file path ("/llms.txt") → file */
const routes = new Map();
const files = new Set();
const htmlFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    if (/\.(gz|br)$/.test(entry.name)) continue; // vite-plugin-compression copies
    const rel = `/${path.relative(DIST, full).split(path.sep).join('/')}`;
    files.add(rel);
    if (entry.name.endsWith('.html')) {
      htmlFiles.push(full);
      const route = entry.name === 'index.html' ? rel.slice(0, -'/index.html'.length) || '/' : rel.slice(0, -'.html'.length);
      if (!routes.has(route) || entry.name === 'index.html') routes.set(route, full);
    }
  }
}
walk(DIST);

function normalizePath(p) {
  let h = p;
  try {
    h = decodeURI(h);
  } catch {}
  h = h.replace(/\/index\.html$/, '').replace(/\.html$/, '').replace(/\/+$/, '');
  return h || '/';
}
function resolveFile(pathname) {
  let raw = pathname;
  try {
    raw = decodeURI(raw);
  } catch {}
  if (files.has(raw) && !raw.endsWith('.html')) return { kind: 'file', file: raw };
  const route = normalizePath(pathname);
  if (routes.has(route)) return { kind: 'page', route, file: routes.get(route) };
  return null;
}

// ── 2. Parse every page: ids, links, redirect target ────────────────────────

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const TAG_RE = /<([a-zA-Z][a-zA-Z0-9:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
const ATTR_RE = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const STRIP_RE = /<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<template\b[\s\S]*?<\/template\s*>|<!--[\s\S]*?-->/gi;
const SRC_TAGS = new Set(['img', 'script', 'source', 'iframe', 'video', 'audio', 'track', 'embed', 'input']);

/** → { ids:Set, links:Map<raw, attr>, redirect?:string } for one page */
function parsePage(file) {
  const html = fs.readFileSync(file, 'utf8');
  const ids = new Set();
  const links = new Map();
  let redirect;
  // Script/style/template bodies can contain markup-looking strings; drop them, but
  // keep <script src>/<link> tags themselves for --assets by scanning the opening tags first.
  if (checkAssets) {
    for (const m of html.matchAll(/<script\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
      const src = attrs(m[1]).get('src');
      if (src) links.set(src, 'script src');
    }
  }
  const body = html.replace(STRIP_RE, ' ');
  for (const m of body.matchAll(TAG_RE)) {
    const tag = m[1].toLowerCase();
    if (!m[2]) continue;
    const a = attrs(m[2]);
    const id = a.get('id');
    if (id) ids.add(id);
    if (tag === 'a' && a.get('name')) ids.add(a.get('name'));
    if ((tag === 'a' || tag === 'area') && a.has('href')) links.set(a.get('href'), tag);
    else if (tag === 'meta' && /^refresh$/i.test(a.get('http-equiv') ?? '')) {
      const r = (a.get('content') ?? '').match(/url\s*=\s*['"]?([^'";]+)/i);
      if (r) redirect = r[1].trim();
    } else if (checkAssets && tag === 'link' && a.get('href') && !/\b(preconnect|dns-prefetch)\b/i.test(a.get('rel') ?? '')) {
      links.set(a.get('href'), `link ${a.get('rel') ?? ''}`.trim());
    } else if (checkAssets && SRC_TAGS.has(tag) && a.get('src')) {
      links.set(a.get('src'), `${tag} src`);
    }
  }
  return { ids, links, redirect };
}
function attrs(s) {
  const out = new Map();
  for (const m of s.matchAll(ATTR_RE)) {
    const name = m[1].toLowerCase();
    if (out.has(name)) continue;
    out.set(name, decodeEntities(m[2] ?? m[3] ?? m[4] ?? ''));
  }
  return out;
}

const routeOfFile = new Map([...routes.entries()].map(([r, f]) => [f, r]));
const routeOf = (file) => routeOfFile.get(file) ?? normalizePath(`/${path.relative(DIST, file).split(path.sep).join('/')}`);

/** Pass 1: html file → its <meta http-equiv="refresh"> target, for redirect pages only. */
const redirectOf = new Map();
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  if (!/http-equiv/i.test(html)) continue; // cheap pre-filter; parsePage decides
  const { redirect } = parsePage(file);
  if (redirect) redirectOf.set(file, redirect);
}

// ── 3. Check every link ─────────────────────────────────────────────────────

const SKIP_SCHEME = /^(mailto|tel|sms|javascript|data|blob|about|file|ftp|chrome|vscode|cursor|windsurf|claude)[:]/i;

/** key → { target, anchor?, count, sources:Set, kind, redirectTo? } */
const findings = { missingPage: new Map(), missingAnchor: new Map(), redirect: new Map(), slashOnly: new Map() };
let checkedLinks = 0;
let checkedAnchors = 0;
let pagesScanned = 0;
let relativeLinks = 0;

function record(bucket, key, data, sourceRoute) {
  const m = findings[bucket];
  if (!m.has(key)) m.set(key, { ...data, count: 0, sources: new Set() });
  const f = m.get(key);
  f.count++;
  f.sources.add(sourceRoute);
}

/** Follow redirect pages; returns { page, hops, chain } or { missing } */
function follow(res) {
  const chain = [];
  let cur = res;
  for (let i = 0; i < 5 && cur?.kind === 'page'; i++) {
    const redirect = redirectOf.get(cur.file);
    if (!redirect) return { res: cur, chain };
    chain.push(redirect);
    let next;
    try {
      const u = new URL(redirect, `${ORIGIN}${cur.route}`);
      next = ORIGIN_HOSTS.has(u.host) ? resolveFile(u.pathname) : { kind: 'external' };
    } catch {
      next = null;
    }
    if (!next) return { res: null, chain };
    if (next.kind === 'external') return { res: next, chain };
    cur = next;
  }
  return { res: cur, chain };
}

/** #anchors on other pages, checked in pass 3: target file → fragment → { route, kind, sources: [route, …] } (in link order) */
const pendingAnchors = new Map();

// Pass 2: every page, one at a time.
for (const file of htmlFiles) {
  const route = routeOf(file);
  if (fromPrefix && !(route === fromPrefix || route.startsWith(`${fromPrefix.replace(/\/$/, '')}/`))) continue;
  if (redirectOf.has(file)) continue; // a redirect page's only link is its target (checked from the linking side)
  const page = { route, ...parsePage(file) };
  pagesScanned++;
  for (const [rawHref, kind] of page.links) {
    const href = rawHref.trim();
    if (!href || href === '#' || SKIP_SCHEME.test(href)) continue;
    let url;
    const isRelative = !/^([a-z][a-z0-9+.-]*:|\/\/|\/|#|\?)/i.test(href);
    try {
      url = new URL(href, `${ORIGIN}${page.route}`);
    } catch {
      record('missingPage', href, { target: href, kind, note: 'unparseable URL' }, page.route);
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || !ORIGIN_HOSTS.has(url.host)) continue;
    checkedLinks++;
    if (isRelative) relativeLinks++;

    const samePage = href.startsWith('#');
    let res = samePage ? { kind: 'page', route: page.route, file } : resolveFile(url.pathname);
    if (!res && isRelative) {
      // Would it resolve if the host served this page with a trailing slash?
      const alt = new URL(href, `${ORIGIN}${page.route === '/' ? '/' : `${page.route}/`}`);
      if (resolveFile(alt.pathname)) {
        record('slashOnly', `${page.route} -> ${href}`, { target: href, kind, resolvesTo: normalizePath(alt.pathname) }, page.route);
        continue;
      }
    }
    if (!res) {
      record('missingPage', normalizePath(url.pathname), { target: normalizePath(url.pathname), kind }, page.route);
      continue;
    }
    if (res.kind === 'page' && !samePage) {
      const followed = follow(res);
      if (followed.chain.length) {
        const target = res.route;
        record('redirect', target, { target, kind, redirectTo: followed.chain.at(-1) }, page.route);
        if (!followed.res) {
          record('missingPage', `${target} (redirect -> ${followed.chain.at(-1)})`, { target: `${target} -> ${followed.chain.at(-1)}`, kind, note: 'redirect target missing' }, page.route);
          continue;
        }
        res = followed.res;
      }
    }
    // Anchor check
    let frag = url.hash.slice(1);
    if (!frag || res.kind !== 'page') continue;
    if (frag.startsWith(':~:')) continue;
    try {
      frag = decodeURIComponent(frag);
    } catch {}
    if (/^top$/i.test(frag)) continue;
    checkedAnchors++;
    if (res.file === file) {
      if (!page.ids.has(frag)) record('missingAnchor', `${res.route}#${frag}`, { target: res.route, anchor: frag, kind }, page.route);
      continue;
    }
    let byFrag = pendingAnchors.get(res.file);
    if (!byFrag) pendingAnchors.set(res.file, (byFrag = new Map()));
    const q = byFrag.get(frag);
    if (q) q.sources.push(page.route);
    else byFrag.set(frag, { route: res.route, kind, sources: [page.route] });
  }
}

// Pass 3: the ids of each page that other pages link into with an #anchor.
for (const [targetFile, byFrag] of pendingAnchors) {
  let ids;
  try {
    ids = parsePage(targetFile).ids;
  } catch {
    continue; // unreadable now: the page check above already resolved it
  }
  for (const [frag, q] of byFrag) {
    if (ids.has(frag)) continue;
    for (const source of q.sources) record('missingAnchor', `${q.route}#${frag}`, { target: q.route, anchor: frag, kind: q.kind }, source);
  }
}
pendingAnchors.clear();

// ── 4. Report ───────────────────────────────────────────────────────────────

const chromeThreshold = Math.max(20, Math.floor(pagesScanned * 0.5));
function list(bucket) {
  return [...findings[bucket].values()]
    .map((f) => ({ ...f, sources: [...f.sources].sort(), pages: f.sources.size, chrome: f.sources.size >= chromeThreshold }))
    .sort((a, b) => b.pages - a.pages || String(a.target).localeCompare(String(b.target)) || String(a.anchor ?? '').localeCompare(String(b.anchor ?? '')));
}
const missingPage = list('missingPage');
const missingAnchor = list('missingAnchor');
const redirects = list('redirect');
const slashOnly = list('slashOnly');
const failing = missingPage.length + missingAnchor.length + (strict ? redirects.length : 0);

const distStamp = fs.statSync(path.join(DIST, 'index.html')).mtime;
function newestSource(dir) {
  let newest = 0;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    if (!fs.existsSync(d)) continue;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) stack.push(f);
      else newest = Math.max(newest, fs.statSync(f).mtimeMs);
    }
  }
  return newest;
}
const srcNewest = newestSource(path.join(ROOT, 'src'));
const stale = srcNewest > distStamp.getTime();

if (asJson) {
  const strip = (arr) => arr.map((f) => ({ ...f, sources: f.sources.slice(0, Math.max(SOURCES, 1)) }));
  console.log(
    JSON.stringify(
      {
        ok: failing === 0,
        strict,
        dist: distLabel(),
        distBuiltAt: distStamp.toISOString(),
        srcNewerThanDist: stale,
        counts: {
          htmlPages: htmlFiles.length,
          pagesScanned,
          internalLinksChecked: checkedLinks,
          anchorsChecked: checkedAnchors,
          relativeLinks,
          missingPageTargets: missingPage.length,
          missingAnchorTargets: missingAnchor.length,
          redirectTargets: redirects.length,
          slashOnlyRelative: slashOnly.length,
        },
        missingPage: strip(missingPage),
        missingAnchor: strip(missingAnchor),
        redirect: strip(redirects),
        slashOnlyRelative: strip(slashOnly),
      },
      null,
      2,
    ),
  );
  process.exit(failing ? 1 : 0);
}

const out = [];
const say = (s = '') => out.push(s);
const refs = (f) => {
  const shown = f.sources.slice(0, SOURCES).join(', ');
  const more = f.sources.length > SOURCES ? ` +${f.sources.length - SOURCES} more` : '';
  return f.chrome ? `site chrome: on ${f.pages} pages (e.g. ${f.sources.slice(0, 2).join(', ')})` : `from ${shown}${more}`;
};
function section(title, arr, fmt) {
  if (!arr.length) return;
  say(`  ${title} (${arr.length}):`);
  for (const f of arr.slice(0, LIMIT)) {
    say(`    ${fmt(f)}`);
    say(`        ${refs(f)}`);
  }
  if (arr.length > LIMIT) say(`    ... and ${arr.length - LIMIT} more (--limit 0 lists all, --json for everything)`);
  say('');
}

say('');
say('  Internal links and anchors (built site)');
say('  ──────────────────────────────────────────────');
say(`  Dist:                  ${distLabel()} (built ${distStamp.toISOString().replace('T', ' ').slice(0, 19)} UTC)`);
if (stale) say('  Note:                  src/ has changed since this build; rebuild for current results');
say(`  HTML pages:            ${htmlFiles.length}${fromPrefix ? ` (scanned ${pagesScanned} under ${fromPrefix})` : ` (scanned ${pagesScanned}, redirect pages skipped)`}`);
say(`  Internal links:        ${checkedLinks} checked (${relativeLinks} page-relative), ${checkedAnchors} with #anchors`);
say(`  Missing pages/files:   ${missingPage.length} targets${missingPage.length ? '  FAIL' : '  ok'}`);
say(`  Missing #anchors:      ${missingAnchor.length} targets${missingAnchor.length ? '  FAIL' : '  ok'}`);
say(`  Links to redirects:    ${redirects.length} targets${redirects.length ? (strict ? '  FAIL (--strict)' : '  warn') : '  ok'}`);
if (slashOnly.length) say(`  Relative, slash-only:  ${slashOnly.length}  warn`);
say('');

section('LINKS TO MISSING PAGES OR FILES', missingPage, (f) => `x ${f.target}${f.note ? `  [${f.note}]` : ''}${f.kind !== 'a' ? `  <${f.kind}>` : ''}`);
section('LINKS TO MISSING #ANCHORS', missingAnchor, (f) => `# ${f.target}#${f.anchor}`);
section(`LINKS TO REDIRECT PAGES (they work; link the target instead)${strict ? '' : ' [warn]'}`, redirects, (f) => `~ ${f.target}  ->  ${f.redirectTo}`);
section('PAGE-RELATIVE LINKS THAT ONLY RESOLVE WITH A TRAILING SLASH [warn]', slashOnly, (f) => `? ${f.target}  (resolves to ${f.resolvesTo} only as a directory URL)`);

if (!failing) say('  Every internal link and anchor resolves.\n');
console.log(out.join('\n'));
process.exit(failing ? 1 : 0);
