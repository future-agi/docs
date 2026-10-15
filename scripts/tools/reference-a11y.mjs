#!/usr/bin/env node
/**
 * Accessibility, overflow and screenshot checks for /reference against a running
 * site (a served dist, astro preview or dev). Reference v2 spec 7.1.
 *
 *   node scripts/tools/reference-a11y.mjs --base http://127.0.0.1:4411 --out <dir> [--screens] [--routes a,b,c]
 *     [--with-chrome] [--axe-widths 390,768,1024,1280] [--widths 375,768,1280,1440]
 *     [--playwright <dir with node_modules/playwright>] [--axe <axe.min.js>] [--exe <chromium binary>]
 *
 * - axe-core (WCAG 2.0/2.1/2.2 A and AA tags) on every sample route in dark and
 *   light, at each --axe-widths width (default 1280): fails on any serious or
 *   critical result. Without --with-chrome the site header and the search modal are
 *   excluded (shared chrome). With --with-chrome they are audited too: the header in
 *   the page run, the search modal opened (and, below 1024 px, the navigation drawer
 *   opened) and audited on its own.
 * - no horizontal scroll at each --widths width (default 375, 768, 1280 and 1440 px).
 * - a route written `<path>@404` must answer 404 (the not-found page); every other route 200.
 * - --screens writes <out>/screens/<type>-<mobile|desktop>-<theme>.png.
 *
 * Playwright: `import('playwright')`, else --playwright <dir> or PLAYWRIGHT_PATH.
 * axe: @axe-core/playwright when installed; otherwise axe-core's axe.min.js is
 * injected into the page (--axe <file>, AXE_CORE_PATH, or `axe-core` resolved
 * from this repo or from the Playwright directory). Nothing is installed.
 * Exit 0 clean, 1 problems, 2 missing tools.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const base = arg('base', 'http://127.0.0.1:4411').replace(/\/$/, '');
const out = path.resolve(arg('out', 'reference-checks'));
const screens = process.argv.includes('--screens');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const WITH_CHROME = process.argv.includes('--with-chrome');
const EXCLUDE = WITH_CHROME ? [] : ['#site-header', '#search-modal'];
const AXE_WIDTHS = (arg('axe-widths') || '1280').split(',').map(Number);

/** One route per page type and symbol kind (v2 URLs, spec 1.3), plus the REST body and schema pages. */
const SAMPLES = {
  home: '/reference',
  interface: '/reference/typescript',
  package: '/reference/typescript/omega-core',
  'package-python': '/reference/python/futureagi',
  'package-rest': '/reference/rest/futureagi',
  group: '/reference/typescript/-/tracing',
  topic: '/reference/typescript/omega-core/-/runtime',
  module: '/reference/python/futureagi/datasets/dataset',
  class: '/reference/typescript/omega-core/OmegaRuntime',
  'class-python': '/reference/python/futureagi/datasets/dataset/Dataset',
  function: '/reference/typescript/omega-core/defineTool',
  interface_sym: '/reference/typescript/omega-core/ToolDefinition',
  typeddict: '/reference/python/agentcc/types/chat/chat_completion_message/ChatCompletionAssistantMessageParam',
  enum: '/reference/python/agent-learning-kit/cli/assertions/conditions/MetricType',
  type: '/reference/typescript/omega-core/framework/HandoffApprovalHandler',
  constant: '/reference/typescript/omega-core/connectors/OMEGA_CONNECTOR_CATALOG',
  cli: '/reference/cli/omega/mcp',
  rest: '/reference/rest/futureagi/agent-playground/agent-playground_graphs_dataset_read',
  'rest-body': '/reference/rest/futureagi/v1/v1_self-hosted_activations_create',
  schema: '/reference/rest/futureagi/schemas/ActivationRequest',
  mcp: '/reference/mcp/futureagi/agents/get_agent',
  // Wide option tables (scrollable regions must be keyboard-reachable) and the folded class.
  'cli-wide': '/reference/cli/omega/delegated-work',
  'cli-eval': '/reference/cli/omega/eval',
  'class-folded': '/reference/python/omega-agents/OmegaClient',
  'constant-python': '/reference/python/futureagi/datasets/dataset/DEFAULT_API_TIMEOUT',
  'interface-cli': '/reference/cli',
  'interface-rest': '/reference/rest',
};
const routes = arg('routes') ? Object.fromEntries(arg('routes').split(',').map((r, i) => [`r${i}`, r])) : SAMPLES;
const VIEWPORTS = arg('widths') ? arg('widths').split(',').map((w) => [Number(w), 900]) : [[375, 800], [768, 900], [1280, 900], [1440, 1000]];

function fail2(msg) { console.error(msg); process.exit(2); }

async function loadPlaywright() {
  try { return (await import('playwright')).chromium; } catch {}
  const dir = arg('playwright') || process.env.PLAYWRIGHT_PATH;
  if (dir) { try { return createRequire(path.join(path.resolve(dir), 'x.js'))('playwright').chromium; } catch (e) { fail2(`playwright not found under ${dir}: ${e.message}`); } }
  fail2('Playwright is not installed here: pass --playwright <dir with node_modules/playwright> or set PLAYWRIGHT_PATH.');
}

/** A function (page) => violations, from @axe-core/playwright or an injected axe.min.js. */
async function loadAxe() {
  try {
    const { default: AxeBuilder } = await import('@axe-core/playwright');
    return async (page, include) => {
      let b = new AxeBuilder({ page }).withTags(TAGS);
      if (include) b = b.include(include);
      else for (const x of EXCLUDE) b = b.exclude(x);
      return (await b.analyze()).violations;
    };
  } catch {}
  const candidates = [arg('axe'), process.env.AXE_CORE_PATH];
  for (const from of [path.join(REPO, 'x.js'), (arg('playwright') || process.env.PLAYWRIGHT_PATH) && path.join(path.resolve(arg('playwright') || process.env.PLAYWRIGHT_PATH), 'x.js')]) {
    if (!from) continue;
    try { candidates.push(createRequire(from).resolve('axe-core/axe.min.js')); } catch {}
  }
  const file = candidates.find((f) => f && fs.existsSync(f));
  if (!file) fail2('axe is not available: install @axe-core/playwright, or pass --axe <path to axe-core/axe.min.js> (or set AXE_CORE_PATH).');
  const source = fs.readFileSync(file, 'utf8');
  console.log(`axe: injecting ${file}`);
  return async (page, include) => {
    if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: source });
    return page.evaluate(async ({ tags, exclude, include }) => {
      const context = include ? { include: [[include]] } : { exclude: exclude.map((x) => [x]) };
      const r = await window.axe.run(context, { runOnly: { type: 'tag', values: tags } });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => ({ target: n.target, html: n.html, summary: n.failureSummary })) }));
    }, { tags: TAGS, exclude: EXCLUDE, include: include || null });
  };
}

const chromium = await loadPlaywright();
const runAxe = await loadAxe();
const exe = arg('exe') || process.env.CHROMIUM_PATH;
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
let failed = 0;
const report = [];
for (const theme of ['dark', 'light']) {
  const ctx = await browser.newContext({ colorScheme: theme, viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript((t) => { try { localStorage.setItem('theme', t); } catch {} }, theme);
  const page = await ctx.newPage();
  for (const [type, spec] of Object.entries(routes)) {
    const [route, expected] = spec.endsWith('@404') ? [spec.slice(0, -4), 404] : [spec, 200];
    const audit = async (where, include) => {
      const violations = await runAxe(page, include);
      const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      for (const v of bad) { failed++; console.error(`AXE ${theme} ${route} ${where}: ${v.id} (${v.impact}) ${v.nodes.length} nodes, e.g. ${v.nodes[0].target.join(' ')}`); }
      report.push({ theme, route, where, serious: bad.length, total: violations.length, violations: bad.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 5) })) });
    };
    let loaded = true;
    for (const aw of AXE_WIDTHS) {
      await page.setViewportSize({ width: aw, height: 900 });
      const res = await page.goto(base + route, { waitUntil: 'load', timeout: 180000 });
      if (!res || res.status() !== expected) { console.error(`FAIL ${route}: HTTP ${res?.status()} (expected ${expected})`); failed++; loaded = false; break; }
      await page.waitForTimeout(400);
      await audit(`@${aw}`);
      if (WITH_CHROME) {
        // The search modal (/reference loads it on idle), opened with a query so its results are audited too.
        const opened = await page.waitForFunction(() => typeof window.openSearchModal === 'function', null, { timeout: 8000 }).then(() => true, () => false);
        if (!opened) { failed++; console.error(`FAIL ${theme} ${route} @${aw}: no search modal to audit`); }
        else {
          await page.evaluate(() => window.openSearchModal({ query: 'evaluation' }));
          await page.waitForFunction(() => document.getElementById('search-modal')?.style.display === 'flex', null, { timeout: 5000 }).catch(() => {});
          await page.waitForTimeout(1200);
          await audit(`@${aw} search modal`, '#search-modal');
          await page.keyboard.press('Escape');
          await page.waitForTimeout(200);
        }
        // Below lg, the navigation drawer.
        const menu = page.locator('#mobile-menu-button');
        if (aw < 1024 && (await menu.isVisible().catch(() => false))) {
          await menu.click();
          await page.waitForTimeout(400);
          await audit(`@${aw} drawer`, '#sidebar');
          await menu.click();
          await page.waitForTimeout(300);
        }
      }
    }
    if (!loaded) continue;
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
  }
  await ctx.close();
}
await browser.close();
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'a11y.json'), JSON.stringify(report, null, 2));
console.log(failed ? `${failed} problems` : `ok: ${report.length} page views clean (0 serious or critical axe results, no horizontal scroll)`);
process.exit(failed ? 1 : 0);
