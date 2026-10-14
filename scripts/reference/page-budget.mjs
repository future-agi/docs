#!/usr/bin/env node
/**
 * Budgets of the built reference (Reference v2 spec 1.2, 6.5), on dist/:
 *   page sizes     median page at most 60 kB of HTML, the largest at most 400 kB
 *                  (decimal: 1 kB = 1,000 bytes); redirect stubs are not pages
 *   words, links   per page type, from <main data-ref-type>: home at most 200
 *                  words and 40 links, interface 300 / 60, package 450 / 80;
 *                  group pages at most 60 kB. Counted over the article, code
 *                  included, the inline actions/TOC strip left out.
 *   redirects      every v1 route (HTML and .md) exists in dist and points at a
 *                  page that exists
 *   search index   each /reference/-/search/<lang>.json at most 3.5 MB raw
 * Reads dist/reference/**\/*.html except /reference/-/ (fragments, not pages).
 *
 *   node scripts/reference/page-budget.mjs [--dist dist] [--json] [--no-redirects]
 * Exit 0 within budget, 1 over budget, 2 no reference pages in the dist.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const BUDGET = { median: 60_000, max: 400_000, searchIndex: 3_500_000, group: 60_000 };
export const WORDS = { home: { words: 200, links: 40 }, interface: { words: 300, links: 60 }, package: { words: 450, links: 80 } };

export const isStub = (html) => /<html[^>]*data-pagefind-ignore="all"/.test(html) && /http-equiv="refresh"/.test(html);

/** Text and link count of the article of a reference page, or null when it has none. */
export function articleStats(html) {
  const a = html.indexOf('<article class="ref-article"');
  if (a < 0) return null;
  let body = html.slice(a, html.indexOf('</article>', a));
  body = body.replace(/<script\b[\s\S]*?<\/script>/g, '').replace(/<style\b[\s\S]*?<\/style>/g, '');
  const strip = (marker) => {
    const i = body.indexOf(marker);
    if (i < 0) return;
    let depth = 0;
    const re = /<(\/?)div\b[^>]*>/g;
    re.lastIndex = i;
    let m;
    while ((m = re.exec(body))) {
      depth += m[1] ? -1 : 1;
      if (depth === 0) { body = body.slice(0, i) + body.slice(re.lastIndex); return; }
    }
  };
  strip('<div class="ref-rail-inline"');
  body = body.replace(/<p class="ref-from-notice"[^>]*hidden[^>]*><\/p>/, '');
  const links = (body.match(/<a\s/g) || []).length;
  const text = body.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const type = html.match(/<main[^>]*data-ref-type="([^"]+)"/)?.[1] || null;
  return { type, words, links };
}

/** Sizes and word counts of the reference pages in a dist. */
export function pageStats(dist) {
  const root = path.join(dist, 'reference');
  const sizes = [];
  const words = [];
  let stubs = 0;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!(dir === root && e.name === '-')) walk(full); continue; }
      if (!e.name.endsWith('.html')) continue;
      const html = fs.readFileSync(full, 'utf8');
      const file = path.relative(dist, full).split(path.sep).join('/');
      if (isStub(html)) { stubs++; continue; }
      const bytes = Buffer.byteLength(html);
      sizes.push({ file, bytes });
      const s = articleStats(html);
      if (s) words.push({ file, bytes, ...s });
    }
  };
  if (fs.existsSync(root)) walk(root);
  sizes.sort((a, b) => a.bytes - b.bytes || (a.file < b.file ? -1 : 1));
  const at = (q) => (sizes.length ? sizes[Math.min(sizes.length - 1, Math.floor(q * sizes.length))].bytes : 0);
  return { pages: sizes.length, stubs, median: at(0.5), p95: at(0.95), max: sizes.at(-1)?.bytes ?? 0, largest: sizes.slice(-5).reverse(), words };
}

export function overBudget(stats, budget = BUDGET) {
  const out = [];
  if (stats.median > budget.median) out.push(`median page ${kb(stats.median)} exceeds ${kb(budget.median)}`);
  if (stats.max > budget.max) out.push(`largest page ${kb(stats.max)} (${stats.largest[0].file}) exceeds ${kb(budget.max)}`);
  for (const w of stats.words || []) {
    const b = WORDS[w.type];
    if (b && w.words > b.words) out.push(`${w.file}: ${w.words} words (a ${w.type} page has at most ${b.words})`);
    if (b && w.links > b.links) out.push(`${w.file}: ${w.links} links (a ${w.type} page has at most ${b.links})`);
    if (w.type === 'group' && w.bytes > budget.group) out.push(`${w.file}: ${kb(w.bytes)} (a group page has at most ${kb(budget.group)})`);
  }
  return out;
}

/** Each per-interface search index within budget: [{ file, bytes, gzip }], problems. */
export function searchIndexStats(dist, budget = BUDGET) {
  const d = path.join(dist, 'reference', '-', 'search');
  const files = fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')) : [];
  const out = files.map((f) => { const buf = fs.readFileSync(path.join(d, f)); return { file: f, bytes: buf.length, gzip: zlib.gzipSync(buf).length }; });
  const problems = out.filter((x) => x.bytes > budget.searchIndex).map((x) => `search index ${x.file} is ${(x.bytes / 1e6).toFixed(2)} MB (budget ${(budget.searchIndex / 1e6).toFixed(1)} MB)`);
  if (!files.length) problems.push('no search indexes under dist/reference/-/search');
  return { files: out, problems };
}

/** Every v1 route has an HTML stub and a .md stub, and its target exists. */
export function redirectProblems(dist, legacy) {
  const out = [];
  const page = (r) => fs.existsSync(path.join(dist, r, 'index.html')) || fs.existsSync(path.join(dist, `${r}.html`));
  let n = 0;
  for (const [from, to] of legacy) {
    n++;
    if (!page(from)) out.push(`redirect: no stub for ${from}`);
    if (!fs.existsSync(path.join(dist, `${from}.md`))) out.push(`redirect: no .md stub for ${from}.md`);
    if (!page(to.split('#')[0].split('?')[0])) out.push(`redirect: ${from} points at ${to}, which is not built`);
    if (out.length > 20) break;
  }
  return { checked: n, problems: out };
}

const kb = (n) => `${(n / 1000).toFixed(1)} kB`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--dist');
  const dist = path.resolve(i < 0 ? 'dist' : process.argv[i + 1]);
  const stats = pageStats(dist);
  if (!stats.pages) { console.error(`page-budget: no reference pages under ${dist}/reference (build first)`); process.exit(2); }
  const bad = overBudget(stats);
  const search = searchIndexStats(dist);
  bad.push(...search.problems);
  let redirects = { checked: 0, problems: [] };
  if (!process.argv.includes('--no-redirects')) {
    const { getModel } = await import('../../src/lib/reference/load.mjs');
    const { legacyRoutes } = await import('../../src/lib/reference/routes.mjs');
    redirects = redirectProblems(dist, legacyRoutes(getModel()));
    bad.push(...redirects.problems);
  }
  const byType = {};
  for (const w of stats.words) { const t = (byType[w.type] ||= { pages: 0, maxWords: 0, maxLinks: 0 }); t.pages++; t.maxWords = Math.max(t.maxWords, w.words); t.maxLinks = Math.max(t.maxLinks, w.links); }
  if (process.argv.includes('--json')) console.log(JSON.stringify({ ...stats, words: undefined, byType, search: search.files, redirects: redirects.checked, budget: BUDGET, problems: bad }, null, 2));
  else {
    console.log(`reference pages: ${stats.pages} (+${stats.stubs} redirect stubs); median ${kb(stats.median)} (budget ${kb(BUDGET.median)}), p95 ${kb(stats.p95)}, max ${kb(stats.max)} (budget ${kb(BUDGET.max)})`);
    for (const l of stats.largest) console.log(`  ${kb(l.bytes).padStart(9)}  ${l.file}`);
    for (const [t, x] of Object.entries(byType)) console.log(`  ${t.padEnd(10)} ${String(x.pages).padStart(6)} pages, max ${x.maxWords} words, ${x.maxLinks} links${WORDS[t] ? ` (budget ${WORDS[t].words} / ${WORDS[t].links})` : ''}`);
    for (const s of search.files) console.log(`  search ${s.file}: ${(s.bytes / 1e6).toFixed(2)} MB raw, ${(s.gzip / 1e3).toFixed(0)} kB gzip`);
    if (redirects.checked) console.log(`  redirects: ${redirects.checked} v1 routes checked (HTML and .md stubs, targets built)`);
    for (const b of bad) console.error(`page-budget: ${b}`);
  }
  process.exit(bad.length ? 1 : 0);
}
