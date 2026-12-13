#!/usr/bin/env node
/**
 * api-method-check.mjs: every HTTP method badge a reader sees for an API endpoint matches the
 * endpoint page's own method.
 *
 * The page is the true side: its <ApiPlayground method> drives its badge, its code samples and
 * Send, and is rendered as data-method on the page's .apg element. This scans a built site and
 * compares, for every page under docs/api:
 *   - each docs left-nav link (aside#sidebar, also the phone drawer) to an endpoint page: it must
 *     carry exactly one badge, with that page's method as its text and its colour class;
 *   - each entry of the Try it explorer's endpoint list (the sidebarDataJson baked into the page):
 *     its method must be that page's method, and it must point at an endpoint page.
 * A left-nav link to a page with no playground (the API introduction) must carry no badge.
 *
 *   node scripts/tools/api-method-check.mjs [--dist <dir>]     # default: ./dist
 *
 * Exit 0 clean, 1 on any mismatch (each is printed), 2 when the dist has no API pages, nav badges
 * or explorer list to check (a check that saw nothing proves nothing).
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const APG = /<div class="apg"[^>]*\sdata-method="([^"]*)"/g;
const SIDEBAR = /<aside id="sidebar"[\s\S]*?<\/aside>/;
const LINK = /<a href="([^"]*)" class="sidebar-link[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
const BADGE = /<span class="api-method-badge api-method-([a-z]+)">([^<]*)<\/span>/g;
const EXPLORER = /const sidebarDataJson = ("(?:[^"\\]|\\.)*");/;

const norm = (h) => h.split('#')[0].split('?')[0].replace(/\/+$/, '') || '/';

/** Every docs/api page of a dist: href -> its html. */
export function readApiPages(dist) {
  const root = path.join(dist, 'docs/api');
  const pages = new Map();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'index.html') pages.set(norm('/' + path.relative(dist, dir).split(path.sep).join('/')), fs.readFileSync(p, 'utf8'));
    }
  };
  if (fs.existsSync(root)) walk(root);
  return pages;
}

/** Compare every nav and explorer badge in `pages` (href -> html) with the pages' own methods. */
export function checkApiMethods(pages) {
  const problems = [];
  const method = new Map();
  for (const [href, html] of pages) {
    const found = [...html.matchAll(APG)].map((m) => m[1]);
    if (found.length > 1) problems.push(`${href}: ${found.length} playgrounds on one page`);
    if (found.length) method.set(href, found[0]);
  }
  let navBadges = 0;
  let explorerItems = 0;
  const seen = new Set();
  for (const [href, html] of pages) {
    const aside = SIDEBAR.exec(html)?.[0] ?? '';
    for (const [, to, inner] of aside.matchAll(LINK)) {
      const target = norm(to);
      if (!target.startsWith('/docs/api')) continue;
      const badges = [...inner.matchAll(BADGE)].map((m) => ({ css: m[1], text: m[2].trim() }));
      navBadges += badges.length;
      const want = method.get(target);
      const key = `nav ${target} ${badges.map((b) => b.text).join(',')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!want && badges.length) problems.push(`left nav on ${href}: ${badges[0].text} badge on ${target}, a page with no endpoint`);
      else if (want && badges.length !== 1) problems.push(`left nav on ${href}: ${badges.length} badges on ${target} (page method ${want})`);
      else if (want && (badges[0].text !== want || badges[0].css !== want.toLowerCase())) {
        problems.push(`left nav on ${href}: ${badges[0].text} (class api-method-${badges[0].css}) on ${target}, page method ${want}`);
      }
    }
    const raw = EXPLORER.exec(html)?.[1];
    if (!raw) continue;
    let groups;
    try { groups = JSON.parse(JSON.parse(raw)); } catch (e) { problems.push(`${href}: explorer list is not JSON (${e.message})`); continue; }
    for (const g of groups) for (const it of g.items || []) {
      explorerItems++;
      const target = norm(it.href || '');
      const key = `explorer ${target} ${it.method}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const want = method.get(target);
      if (!want) problems.push(`explorer list on ${href}: ${it.method} ${target}, a page with no endpoint`);
      else if (it.method !== want) problems.push(`explorer list on ${href}: ${it.method} on ${target}, page method ${want}`);
    }
  }
  return { pages: pages.size, endpoints: method.size, navBadges, explorerItems, problems };
}

function main() {
  const i = process.argv.indexOf('--dist');
  const dist = path.resolve(i > 0 ? process.argv[i + 1] : 'dist');
  if (!fs.existsSync(dist)) { console.error(`api-method-check: ${dist} does not exist (build the site first)`); process.exit(2); }
  const r = checkApiMethods(readApiPages(dist));
  if (!r.endpoints || !r.navBadges || !r.explorerItems) {
    console.error(`api-method-check: nothing to check in ${dist} (${r.endpoints} endpoint pages, ${r.navBadges} nav badges, ${r.explorerItems} explorer entries)`);
    process.exit(2);
  }
  for (const p of r.problems.slice(0, 80)) console.error(`method mismatch: ${p}`);
  const summary = `${r.endpoints} endpoint pages of ${r.pages}; ${r.navBadges} left-nav badges and ${r.explorerItems} explorer entries compared`;
  console.log(r.problems.length ? `${r.problems.length} false method badge(s); ${summary}` : `ok: every badge matches its page; ${summary}`);
  process.exit(r.problems.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
