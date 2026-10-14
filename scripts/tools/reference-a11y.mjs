#!/usr/bin/env node
/**
 * Accessibility, overflow and screenshot checks for /reference against a running
 * site (a served dist, astro preview or dev). Reference v2 spec 7.1.
 *
 *   node scripts/tools/reference-a11y.mjs --base http://127.0.0.1:4411 --out <dir> [--screens] [--routes a,b,c]
 *     [--playwright <dir with node_modules/playwright>] [--axe <axe.min.js>] [--exe <chromium binary>]
 *
 * - axe-core (WCAG 2.0/2.1/2.2 A and AA tags) on every sample route in dark and
 *   light: fails on any serious or critical result. The site header and the search
 *   modal are shared chrome, audited with the site, so they are excluded.
 * - no horizontal scroll at 375, 768, 1280 and 1440 px.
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
const EXCLUDE = ['#site-header', '#search-modal'];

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
const VIEWPORTS = [[375, 800], [768, 900], [1280, 900], [1440, 1000]];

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
    return async (page) => {
      let b = new AxeBuilder({ page }).withTags(TAGS);
      for (const x of EXCLUDE) b = b.exclude(x);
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
  return async (page) => {
    if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: source });
    return page.evaluate(async ({ tags, exclude }) => {
      const r = await window.axe.run({ exclude: exclude.map((x) => [x]) }, { runOnly: { type: 'tag', values: tags } });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => ({ target: n.target, html: n.html, summary: n.failureSummary })) }));
    }, { tags: TAGS, exclude: EXCLUDE });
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
  for (const [type, route] of Object.entries(routes)) {
    await page.setViewportSize({ width: 1280, height: 900 });
    const res = await page.goto(base + route, { waitUntil: 'load', timeout: 180000 });
    if (!res || res.status() !== 200) { console.error(`FAIL ${route}: HTTP ${res?.status()}`); failed++; continue; }
    await page.waitForTimeout(400);
    const violations = await runAxe(page);
    const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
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
    report.push({ theme, route, serious: bad.length, total: violations.length, violations: bad.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 5) })) });
  }
  await ctx.close();
}
await browser.close();
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'a11y.json'), JSON.stringify(report, null, 2));
console.log(failed ? `${failed} problems` : `ok: ${report.length} page views clean (0 serious or critical axe results, no horizontal scroll)`);
process.exit(failed ? 1 : 0);
