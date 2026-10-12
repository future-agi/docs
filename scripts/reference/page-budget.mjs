#!/usr/bin/env node
/**
 * Page-size budgets of the built reference (design §3.3): the median page at
 * most 60 kB of HTML and the largest at most 400 kB (decimal: 1 kB = 1,000
 * bytes). Reads dist/reference/**\/*.html except /reference/-/ (fragments the
 * pages load, not pages).
 *
 *   node scripts/reference/page-budget.mjs [--dist dist] [--json]
 * Exit 0 within budget, 1 over budget, 2 no reference pages in the dist.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BUDGET = { median: 60_000, max: 400_000 };

/** Sizes of the reference pages in a dist: { pages, median, p95, max, largest: [{ file, bytes }] }. */
export function pageStats(dist) {
  const root = path.join(dist, 'reference');
  const sizes = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!(dir === root && e.name === '-')) walk(full); }
      else if (e.name.endsWith('.html')) sizes.push({ file: path.relative(dist, full).split(path.sep).join('/'), bytes: fs.statSync(full).size });
    }
  };
  if (fs.existsSync(root)) walk(root);
  sizes.sort((a, b) => a.bytes - b.bytes || (a.file < b.file ? -1 : 1));
  const at = (q) => (sizes.length ? sizes[Math.min(sizes.length - 1, Math.floor(q * sizes.length))].bytes : 0);
  return { pages: sizes.length, median: at(0.5), p95: at(0.95), max: sizes.at(-1)?.bytes ?? 0, largest: sizes.slice(-5).reverse() };
}

export function overBudget(stats, budget = BUDGET) {
  const out = [];
  if (stats.median > budget.median) out.push(`median page ${kb(stats.median)} exceeds ${kb(budget.median)}`);
  if (stats.max > budget.max) out.push(`largest page ${kb(stats.max)} (${stats.largest[0].file}) exceeds ${kb(budget.max)}`);
  return out;
}

const kb = (n) => `${(n / 1000).toFixed(1)} kB`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--dist');
  const dist = path.resolve(i < 0 ? 'dist' : process.argv[i + 1]);
  const stats = pageStats(dist);
  if (!stats.pages) { console.error(`page-budget: no reference pages under ${dist}/reference (build first)`); process.exit(2); }
  const bad = overBudget(stats);
  if (process.argv.includes('--json')) console.log(JSON.stringify({ ...stats, budget: BUDGET, problems: bad }, null, 2));
  else {
    console.log(`reference pages: ${stats.pages}; median ${kb(stats.median)} (budget ${kb(BUDGET.median)}), p95 ${kb(stats.p95)}, max ${kb(stats.max)} (budget ${kb(BUDGET.max)})`);
    for (const l of stats.largest) console.log(`  ${kb(l.bytes).padStart(9)}  ${l.file}`);
    for (const b of bad) console.error(`page-budget: ${b}`);
  }
  process.exit(bad.length ? 1 : 0);
}
