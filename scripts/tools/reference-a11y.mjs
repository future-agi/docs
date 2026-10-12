#!/usr/bin/env node
/**
 * Accessibility, overflow and screenshot checks for /reference against a running
 * site (astro preview or dev).
 *   node scripts/tools/reference-a11y.mjs --base http://localhost:4321 --out <dir> [--screens] [--routes a,b,c]
 * - axe (WCAG 2.2 AA tags) on every sample route in light and dark: fails on serious or critical
 * - no horizontal scroll at 375, 768, 1280 and 1440 px
 * - --screens writes <out>/screens/<type>-<viewport>-<theme>.png
 * Needs `playwright` and `@axe-core/playwright` (devDependencies added by the ingest lane).
 */
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const base = arg('base', 'http://localhost:4321');
const out = path.resolve(arg('out', 'reference-checks'));
const screens = process.argv.includes('--screens');
const SAMPLES = {
  home: '/reference',
  language: '/reference/typescript',
  package: '/reference/typescript/omega-sdk',
  module: '/reference/typescript/omega-sdk/client',
  class: '/reference/typescript/omega-sdk/client/OmegaClient',
  function: '/reference/typescript/omega-sdk/client/createClient',
  python: '/reference/python/omega-agents/index/create_agent',
  cli: '/reference/cli/omega/mcp',
  rest: '/reference/rest/futureagi/datasets/createDataset',
  schema: '/reference/rest/futureagi/schemas/Dataset',
  mcp: '/reference/mcp/futureagi/datasets/list_datasets',
};
const routes = arg('routes') ? Object.fromEntries(arg('routes').split(',').map((r, i) => [`r${i}`, r])) : SAMPLES;
const VIEWPORTS = [[375, 800], [768, 900], [1280, 900], [1440, 1000]];

let chromium, AxeBuilder;
try {
  ({ chromium } = await import('playwright'));
  ({ default: AxeBuilder } = await import('@axe-core/playwright'));
} catch (e) {
  console.error('Install playwright and @axe-core/playwright first:', e.message);
  process.exit(2);
}
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
let failed = 0;
const report = [];
for (const theme of ['dark', 'light']) {
  const ctx = await browser.newContext({ colorScheme: theme, viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript((t) => { try { localStorage.setItem('theme', t); } catch {} }, theme);
  const page = await ctx.newPage();
  for (const [type, route] of Object.entries(routes)) {
    const res = await page.goto(base + route, { waitUntil: 'networkidle' });
    if (!res || res.status() !== 200) { console.error(`FAIL ${route}: HTTP ${res?.status()}`); failed++; continue; }
    // The site header and its search modal are shared chrome (global.css tokens), audited with the site, not here.
    const axe = await new AxeBuilder({ page }).exclude('#site-header').exclude('#search-modal').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    for (const v of bad) { failed++; console.error(`AXE ${theme} ${route}: ${v.id} (${v.impact}) ${v.nodes.length} nodes, e.g. ${v.nodes[0].target.join(' ')}`); }
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(450); // the drawer's slide transition
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 0) { failed++; console.error(`OVERFLOW ${theme} ${route} @${w}: ${over}px`); }
      if (screens && (w === 375 || w === 1440)) {
        fs.mkdirSync(path.join(out, 'screens'), { recursive: true });
        await page.screenshot({ path: path.join(out, 'screens', `${type}-${w === 375 ? 'mobile' : 'desktop'}-${theme}.png`), fullPage: false });
      }
    }
    report.push({ theme, route, serious: bad.length, total: axe.violations.length });
  }
  await ctx.close();
}
await browser.close();
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'a11y.json'), JSON.stringify(report, null, 2));
console.log(failed ? `${failed} problems` : `ok: ${report.length} page views clean`);
process.exit(failed ? 1 : 0);
