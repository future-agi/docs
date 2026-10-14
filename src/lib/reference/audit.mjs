#!/usr/bin/env node
/**
 * Link audit for the reference.
 *   model:  every TypeText target, replacement, tool operation, calledBy and member
 *           inheritance id resolves to a page of this reference.
 *   dist:   every internal link in dist/reference/**.html points at a built file, and
 *           every #fragment at an id on that page.
 * CLI: node src/lib/reference/audit.mjs [--data <dir>] [--dist <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getModel } from './load.mjs';
import { hrefOf } from './model.mjs';

export function auditModel(model) {
  const bad = [];
  // A target that publish.exclude hid is printed as plain text on purpose (plan D1), not a broken link.
  const check = (from, target, what) => { if (target && !hrefOf(model, target) && !model.excludedIds?.has(target.split('#')[0])) bad.push(`${from}: ${what} ${target} has no page`); };
  const text = (from, tt) => { for (const r of tt?.refs || []) if (r.target) check(from, r.target, 'type link'); };
  const sig = (from, g) => {
    text(from, g.text); for (const p of [...(g.parameters || []), ...(g.typeParameters || [])]) { text(from, p.type); for (const q of p.properties || []) text(from, q.type); }
    text(from, g.returns?.type); for (const t of g.throws || []) text(from, t.type);
  };
  for (const s of model.symbols.values()) {
    for (const g of s.signatures || []) sig(s.id, g);
    text(s.id, s.type); for (const e of [...(s.extends || []), ...(s.implements || [])]) text(s.id, e);
    for (const m of s.members || []) { text(s.id, m.type); for (const g of m.signatures || []) sig(s.id, g); if (m.inheritedFrom) check(s.id, m.inheritedFrom, 'inheritedFrom'); }
    check(s.id, s.deprecated?.replacement, 'replacement');
    check(s.id, s.tool?.operation, 'tool operation');
    for (const c of s.usages?.calledBy || []) check(s.id, c, 'calledBy');
    if (s.rest) { for (const r of s.rest.responses || []) text(s.id, r.schema); text(s.id, s.rest.requestBody?.schema); }
  }
  return bad;
}

const idsOf = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
export function auditDist(dist) {
  const root = path.join(dist, 'reference');
  const bad = [];
  const cache = new Map();
  const pageIds = (file) => { if (!cache.has(file)) cache.set(file, fs.existsSync(file) ? idsOf(fs.readFileSync(file, 'utf8')) : null); return cache.get(file); };
  const resolve = (href) => { const p = href.replace(/\/$/, ''); return [path.join(dist, p, 'index.html'), path.join(dist, p + '.html')]; };
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!e.name.endsWith('.html')) continue;
      const html = fs.readFileSync(full, 'utf8');
      for (const m of html.matchAll(/<a\s[^>]*?href="(\/[^"#?]*)(#[^"]*)?"/g)) {
        const [, href, frag] = m;
        if (!href.startsWith('/reference') && !href.startsWith('/docs')) continue;
        if (href.startsWith('/reference') && /\.(md|txt|json)$/.test(href)) { if (!fs.existsSync(path.join(dist, href))) bad.push(`${path.relative(dist, full)}: ${href} missing`); continue; }
        const [a, b] = resolve(href);
        const file = fs.existsSync(a) ? a : fs.existsSync(b) ? b : null;
        if (!file) { if (href.startsWith('/reference')) bad.push(`${path.relative(dist, full)}: ${href} missing`); continue; }
        if (frag && frag.length > 1 && href.startsWith('/reference') && !pageIds(file)?.has(frag.slice(1))) bad.push(`${path.relative(dist, full)}: ${href}${frag} has no such id`);
      }
    }
  };
  if (fs.existsSync(root)) walk(root);
  return bad;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? null : process.argv[i + 1]; };
  const model = arg('data') ? getModel({ dir: path.resolve(arg('data')), fresh: true }) : getModel();
  const bad = [...auditModel(model), ...(arg('dist') ? auditDist(path.resolve(arg('dist'))) : [])];
  for (const b of bad.slice(0, 50)) console.error(b);
  console.log(bad.length ? `${bad.length} broken links` : 'link audit ok');
  process.exit(bad.length ? 1 : 0);
}
