#!/usr/bin/env node
/**
 * overflow-scan.mjs: open every page of a build at each width and report any that scroll
 * sideways (document scrollWidth > clientWidth), plus docs tables wider than the content
 * column. A served dist is needed (scripts/tools/serve-dist.mjs or astro preview).
 *
 *   node scripts/tools/overflow-scan.mjs --dist <dir> --base http://127.0.0.1:4417
 *     [--widths 390,768,1024,1280] [--sections docs,hub,reference,root] [--every <n>]
 *     [--concurrency 8] [--playwright <dir>] [--exe <chromium binary>]
 *
 * Pages are the dist's index.html files over 5 kB (smaller ones are redirect stubs).
 * `--every n` keeps every n-th page of /reference (it has tens of thousands of generated
 * pages built from a few templates); the other sections are always scanned in full.
 * Off-site requests are blocked; a navigation that times out is tried once more.
 * Exit 0 clean, 1 problems, 2 missing tools.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const arg = (k, d = null) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const DIST = path.resolve(arg('dist') || 'dist');
const BASE = (arg('base') || 'http://127.0.0.1:4417').replace(/\/$/, '');
const WIDTHS = (arg('widths') || '390,768,1024,1280').split(',').map(Number);
const SECTIONS = new Set((arg('sections') || 'docs,hub,reference,root').split(','));
const EVERY = Number(arg('every') || 1);
const CONCURRENCY = Number(arg('concurrency') || 8);

const pages = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith('_') && e.name !== 'pagefind') walk(f); }
    else if (e.name === 'index.html' && fs.statSync(f).size > 5000) pages.push('/' + path.relative(DIST, path.dirname(f)).split(path.sep).join('/'));
  }
}
walk(DIST);
const sectionOf = (u) => { const s = u.split('/')[1] || ''; return ['docs', 'hub', 'reference'].includes(s) ? s : 'root'; };
let refIndex = 0;
const chosen = pages.filter((u) => SECTIONS.has(sectionOf(u)) && (sectionOf(u) !== 'reference' || refIndex++ % EVERY === 0)).sort();
if (fs.existsSync(path.join(DIST, '404.html')) && SECTIONS.has('root')) chosen.push('/this-page-does-not-exist');

const dir = arg('playwright') || process.env.PLAYWRIGHT_PATH;
let chromium;
try { chromium = dir ? createRequire(path.join(path.resolve(dir), 'x.js'))('playwright').chromium : (await import('playwright')).chromium; }
catch (e) { console.error(`Playwright is not available (${e.message.split('\n')[0]}): pass --playwright <dir with node_modules/playwright>.`); process.exit(2); }
const exe = arg('exe') || process.env.CHROMIUM_PATH;
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const origin = new URL(BASE).origin;
const bad = [];
let views = 0;
for (const width of WIDTHS) {
  let next = 0;
  const worker = async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.route((url) => url.origin !== origin, (route) => route.abort());
    const page = await ctx.newPage();
    while (next < chosen.length) {
      const u = chosen[next++];
      try {
        // One retry: on a loaded machine a single navigation can time out without the page being at fault.
        await page.goto(BASE + u, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => page.goto(BASE + u, { waitUntil: 'domcontentloaded', timeout: 90000 }));
        await page.waitForTimeout(120);
        const r = await page.evaluate(() => {
          const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const col = document.querySelector('.docs-content');
          let tables = 0;
          if (col) { const right = col.getBoundingClientRect().right; for (const t of col.querySelectorAll('table')) if (getComputedStyle(t).display !== 'block' && t.getBoundingClientRect().right > right + 1) tables++; }
          return { over, tables };
        });
        views++;
        if (r.over > 0 || r.tables > 0) bad.push(`@${width} ${u}: ${r.over > 0 ? `scrolls sideways by ${r.over}px` : ''}${r.tables ? ` ${r.tables} table(s) past the column` : ''}`);
      } catch (e) {
        bad.push(`@${width} ${u}: ${e.message.split('\n')[0]}`);
      }
    }
    await ctx.close();
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log(`@${width}: ${chosen.length} pages scanned`);
}
await browser.close();
const counts = [...SECTIONS].map((s) => `${s} ${chosen.filter((u) => sectionOf(u) === s).length}`).join(', ');
if (bad.length) { console.error(bad.join('\n')); console.error(`${bad.length} problems in ${views} page views (${counts}${EVERY > 1 ? `; every ${EVERY}th reference page` : ''})`); process.exit(1); }
console.log(`ok: ${views} page views at ${WIDTHS.join(', ')} px, none scrolls sideways (${counts}${EVERY > 1 ? `; every ${EVERY}th reference page` : ''})`);
