#!/usr/bin/env node
/**
 * reference-ui-check.mjs: browser checks of a built reference (Reference v2
 * spec 7.3-7.5). Not in CI by default: it needs Playwright and a browser.
 *
 *   node scripts/tools/reference-ui-check.mjs --base http://127.0.0.1:4412 --out <dir>
 *     [--playwright <dir with node_modules/playwright>] [--exe <chromium binary>] [--langchain <dir>] [--ours <dir>] [--quick]
 *
 * Writes <out>/report.json and <out>/pairs.html (ours v2 next to LangChain and
 * ours v1), and screenshots <id>-ours-<width>[-light].png of the pairs.
 *   U1  no horizontal page scroll at 390 on every sampled page, both themes
 *   U2  words and links of home / interface / package pages within budget
 *   U3  home at most 1,800 px tall at 1280
 *   U4  block ids per kind (#sec-parameters on functions with parameters, ...)
 *   U5  v1 HTML URLs land on the v2 URL; v1 .md stubs name an existing twin; #member survives
 *   U6  "Show all N" in the On this page rail reveals every member (OmegaClient)
 *   U7  sidebar: no symbol links, at most 130 links
 *   U8  interface tabs at 1280, drawer switch at 390, "Reference" current
 *   U9  Copy page copies the .md twin
 *   U10 the Copy page menu is fully visible at 1280, 1440, 1920 and 390 (elementFromPoint at both ends of each item)
 *   L1-L5 interface switch targets, the ?from= notice, the /reference 404 helper
 *   S1-S8 symbol search (the ranker over the built indexes) and the modal;
 *       S7 times the modal in the page: warm keystroke to symbol rows at most 100 ms,
 *       cold open to the first result at most 1.5 s at 4x CPU throttle
 * Exit 1 when a check fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (k, d = null) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const BASE = (arg('base') || 'http://127.0.0.1:4412').replace(/\/$/, '');
const OUT = path.resolve(arg('out') || path.join(REPO, '.cache/reference-ui'));
const LC = arg('langchain') || path.join(OUT, '..', 'langchain');
const V1 = arg('ours') || path.join(OUT, '..', 'ours');
const QUICK = process.argv.includes('--quick');
fs.mkdirSync(OUT, { recursive: true });

const pw = arg('playwright') || process.env.PLAYWRIGHT_PATH;
const { chromium } = pw ? createRequire(path.join(pw, 'x.js'))('playwright') : await import('playwright');

/** The screenshot pairs of spec 7.5: [id, type, LangChain file prefix, v2 URL, v1 file prefix]. */
export const PAIRS = [
  ['P01', 'Home', '01-home', '/reference', '01-home'],
  ['P02', 'Interface', '02a-package-py-langchain-group', '/reference/typescript', '02-lang-typescript'],
  ['P03', 'Package (big)', '02b-package-py-langchain-core', '/reference/typescript/omega-core', '03-pkg-ts-omega-core'],
  ['P04', 'Package (other language)', '02c-package-js-langchain-core', '/reference/python/futureagi', '08-pkg-py-platform-futureagi'],
  ['P05', 'Group', '02d-integrations-overview-py', '/reference/typescript/-/tracing', null],
  ['P06', 'Topic', '03b-section-py-langchain-models', '/reference/typescript/omega-core/-/runtime', '22-listing-omega-core-index-src'],
  ['P07', 'Module', '03a-module-py-chat_models', '/reference/python/futureagi/datasets/dataset', '32-module-py-futureagi-datasets'],
  ['P08', 'Class (base)', '04a-class-py-BaseChatModel', '/reference/typescript/omega-core/OmegaRuntime', '23-class-ts-OmegaRuntime'],
  ['P09', 'Class (long)', '04b-class-py-ChatOpenAI', '/reference/python/omega-agents/OmegaClient', '29-class-py-OmegaClient'],
  ['P10', 'Class (other language)', '04c-class-js-BaseChatModel', '/reference/python/futureagi/datasets/dataset/Dataset', '30-class-py-Dataset'],
  ['P11', 'Member / method', '04d-method-py-bind_tools', '/reference/python/futureagi/datasets/dataset/Dataset#create', null],
  ['P12', 'Function', '05a-function-py-init_chat_model', '/reference/typescript/omega-core/framework/agent', '26-function-ts-agent'],
  ['P13', 'Function (2)', '05b-function-js-createAgent', '/reference/typescript/omega-core/defineTool', '27-function-ts-defineTool'],
  ['P14', 'TypedDict', '06a-typeddict-py-RunnableConfig', '/reference/python/agentcc/types/chat/chat_completion_message/ChatCompletionAssistantMessageParam', null],
  ['P15', 'Enum', '06b-enum-py-MermaidDrawMethod', '/reference/python/agent-learning-kit/cli/assertions/conditions/MetricType', null],
  ['P16', 'Type alias', '06c-typealias-py-LanguageModelInput', '/reference/typescript/omega-core/framework/HandoffApprovalHandler', '28-type-ts-HandoffApprovalHandler'],
  ['P17', 'Interface', '06d-interface-js-ChatOpenAIFields', '/reference/typescript/omega-core/ToolDefinition', '33-interface-ts-ToolDefinition'],
  ['P18', 'Search (desktop)', '07-search-chatopenai', '/reference/python/omega-agents/OmegaClient?search=OmegaClient', '40-search-OmegaClient'],
  ['P19', 'Search (mobile)', '07b-search-init_chat_model', '/reference/typescript/omega-core?search=createOmega', '40-search-createOmega'],
  ['P20', 'Mobile drawer', '08a-leftnav-mobile-drawer-navigation', '/reference/typescript/omega-core/OmegaRuntime?drawer=1', '50-sidebar-omega-core-class'],
  ['P21', 'Language switch', '08c-leftnav-language-dropdown', '/reference/python/omega-agents?from=typescript%3Aomega-core%2Findex%2FdefineTool', null],
  ['P22', 'Sidebar expanded', '08d-leftnav-expanded', '/reference/typescript/omega-core/OmegaRuntime', '50-sidebar-omega-core-class'],
  ['P23', 'Theme', '09-class-py-BaseChatModel-dark', '/reference/typescript/omega-core/OmegaRuntime', '23-class-ts-OmegaRuntime'],
  ['P24', 'Version', '10-version-menu', '/reference/typescript/omega-core/OmegaRuntime', null],
  ['P25', 'Constant', null, '/reference/typescript/omega-core/connectors/OMEGA_CONNECTOR_CATALOG', null],
  ['P26', 'CLI command', null, '/reference/cli/omega/mcp', '12-cli-family-mcp'],
  ['P27', 'REST endpoint', null, '/reference/rest/futureagi/agent-playground/agent-playground_graphs_dataset_read', '15-rest-operation'],
  ['P28', 'MCP tool', null, '/reference/mcp/futureagi/agents/get_agent', '19-mcp-tool'],
  ['P29', 'Not found', null, '/reference/javascript/omega-core/x/y/Nope', null],
];
const WORD_BUDGET = { home: [200, 40], interface: [300, 60], package: [450, 80] };

const results = [];
const fail = [];
const check = (id, ok, detail) => { results.push({ id, ok: !!ok, detail }); if (!ok) fail.push(`${id}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); };

async function measure(page) {
  return page.evaluate(() => {
    const art = document.querySelector('main article');
    const clone = art ? art.cloneNode(true) : null;
    if (clone) clone.querySelectorAll('.ref-rail-inline, script, [hidden]').forEach((x) => x.remove());
    const side = document.querySelector('#sidebar');
    const sideLinks = side ? [...side.querySelectorAll('a')].map((a) => a.getAttribute('href')) : [];
    return {
      sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: document.documentElement.scrollHeight,
      type: document.querySelector('main')?.getAttribute('data-ref-type'), theme: document.documentElement.getAttribute('data-theme'),
      words: clone ? clone.innerText.split(/\s+/).filter(Boolean).length : 0, links: clone ? clone.querySelectorAll('a').length : 0,
      ids: [...document.querySelectorAll('main [id]')].map((e) => e.id), sideLinks, tabs: [...document.querySelectorAll('.nav-tabs-row .nav-tab')].map((a) => ({ t: a.textContent.trim(), href: a.getAttribute('href'), cur: a.classList.contains('is-current') })),
      refCurrent: !!document.querySelector('header a[href="/reference"][aria-current="page"]'), drawerTabs: document.querySelectorAll('.ref-drawer-tabs a').length,
      fromNotice: (() => { const n = document.querySelector('[data-ref-from]'); return n && !n.hidden ? n.textContent : null; })(),
      notFound: (() => { const n = document.getElementById('ref-404'); return n && !n.hidden ? n.querySelectorAll('li').length : null; })(),
    };
  });
}

async function newContext(browser, width, theme) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: theme, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript((t) => { try { localStorage.setItem('theme', t); } catch {} document.documentElement.setAttribute('data-theme', t); }, theme);
  return ctx;
}

async function shoot(page, url, file) {
  const u = new URL(BASE + url);
  const search = u.searchParams.get('search');
  const drawer = u.searchParams.get('drawer');
  if (search || drawer) { u.searchParams.delete('search'); u.searchParams.delete('drawer'); }
  const res = await page.goto(u.href, { waitUntil: 'load', timeout: 180000 });
  await page.waitForTimeout(u.hash ? 700 : 300);
  if (search) {
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
    await page.waitForSelector('#search-input', { state: 'visible', timeout: 20000 }).catch(() => {});
    await page.fill('#search-input', search).catch(() => {});
    await page.waitForSelector('.result-symbol', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(400);
  }
  if (drawer) { await page.click('#mobile-menu-button').catch(() => {}); await page.waitForTimeout(500); }
  const m = await measure(page);
  if (file) await page.screenshot({ path: file, fullPage: false });
  return { status: res?.status(), url: page.url(), ...m };
}

const browser = await chromium.launch({ headless: true, ...(arg('exe') ? { executablePath: arg('exe') } : {}) });
const shots = {};
for (const theme of ['dark', 'light']) {
  for (const width of [1280, 390]) {
    const ctx = await newContext(browser, width, theme);
    const page = await ctx.newPage();
    for (const [id, , , url] of PAIRS) {
      if (width === 1280 && (id === 'P19' || id === 'P20')) continue;
      if (width === 390 && id === 'P18') continue;
      const file = path.join(OUT, `${id}-ours-${width}${theme === 'light' ? '-light' : ''}.png`);
      const m = await shoot(page, url, file);
      (shots[id] ||= {})[`${width}-${theme}`] = path.basename(file);
      if (width === 390) check(`U1 ${id} ${theme}`, m.sw <= 390, { sw: m.sw, url });
      if (width === 1280 && theme === 'dark') {
        const b = WORD_BUDGET[m.type];
        if (b) check(`U2 ${id}`, m.words <= b[0] && m.links <= b[1], { type: m.type, words: m.words, links: m.links });
        if (id === 'P01') check('U3 home height', m.h <= 1800, { h: m.h });
        if (m.type && id !== 'P29') {
          check(`U7 ${id}`, m.sideLinks.length <= 130, { links: m.sideLinks.length });
          check(`U8 ${id}`, m.tabs.length >= 6 && m.tabs.some((t) => t.cur) && m.refCurrent, { tabs: m.tabs.length });
        }
        if (id === 'P21') check('L3 notice', /No Python version of/.test(m.fromNotice || ''), m.fromNotice);
        if (id === 'P29') check('L4 404 helper', m.notFound >= 1, { suggestions: m.notFound });
      }
      if (width === 390 && theme === 'dark' && id === 'P08') check('U8 drawer switch', m.drawerTabs >= 6, { drawerTabs: m.drawerTabs });
    }
    await ctx.close();
  }
}

// U1/U4/U7 on a sample of pages per type (fixed seed), dark and light at 390, ids at 1280.
const { getModel } = await import(path.join(REPO, 'src/lib/reference/load.mjs'));
const { legacyRoutes } = await import(path.join(REPO, 'src/lib/reference/routes.mjs'));
const model = getModel();
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const byType = new Map();
for (const [route, r] of model.routes) {
  const key = r.type === 'symbol' ? `symbol:${model.symbols.get(r.id).kind}` : r.type;
  (byType.get(key) || byType.set(key, []).get(key)).push(route);
}
const sample = [];
for (const [key, list] of byType) { const n = Math.min(list.length, QUICK ? 2 : key.startsWith('symbol') ? 4 : 10); for (let i = 0; i < n; i++) sample.push([key, list[Math.floor(rand() * list.length)]]); }
for (const theme of ['dark', 'light']) {
  const ctx = await newContext(browser, 390, theme);
  const page = await ctx.newPage();
  for (const [key, route] of sample) { const m = await shoot(page, route); check(`U1 sample ${key} ${theme}`, m.sw <= 390, { route, sw: m.sw }); }
  await ctx.close();
}
{
  const ctx = await newContext(browser, 1280, 'dark');
  const page = await ctx.newPage();
  for (const [key, route] of sample.filter(([k]) => k.startsWith('symbol'))) {
    const s = model.symbols.get(model.routes.get(route).id);
    const m = await shoot(page, route);
    // Section ids carry 'sec-' (a member named description or signature keeps its own anchor).
    const want = ['sec-learn'];
    if (['function', 'module-function'].includes(s.kind) && s.signatures?.[0]?.parameters?.length) want.push('sec-parameters');
    if (s.typeParameters?.length && !['function', 'module-function'].includes(s.kind)) want.push('sec-type-parameters');
    if (s.kind === 'enum' && s.members?.some((x) => x.kind === 'enum-member')) want.push('sec-members');
    if (s.kind === 'tool' && s.schema) want.push('sec-input');
    check(`U4 ${key}`, want.every((w) => m.ids.includes(w)), { route, missing: want.filter((w) => !m.ids.includes(w)) });
    check(`U7 sample ${key}`, m.sideLinks.length <= 130 && !m.sideLinks.some((h) => h === route), { route, links: m.sideLinks.length });
  }
  // U5: v1 URLs.
  const legacy = [...legacyRoutes(model)];
  const pick = (n) => Array.from({ length: Math.min(n, legacy.length) }, () => legacy[Math.floor(rand() * legacy.length)]);
  let okHtml = 0;
  const htmlSample = pick(QUICK ? 20 : 200);
  for (const [from, to] of htmlSample) {
    const r = await page.goto(BASE + from, { waitUntil: 'load', timeout: 120000 });
    await page.waitForURL((u) => !u.pathname.startsWith(from) || u.pathname !== from, { timeout: 10000 }).catch(() => {});
    const landed = new URL(page.url()).pathname.replace(/\/$/, '');
    if (landed === to.split('#')[0] && r) okHtml++;
  }
  check('U5 v1 HTML URLs', okHtml === htmlSample.length, { ok: okHtml, of: htmlSample.length });
  let okMd = 0;
  const mdSample = pick(QUICK ? 10 : 50);
  for (const [from] of mdSample) {
    const t = await (await fetch(`${BASE}${from}.md`)).text();
    const first = t.split('\n')[0].replace(/^Moved: https:\/\/docs\.futureagi\.com/, '');
    if (t.startsWith('Moved: ') && (await fetch(BASE + first)).status === 200) okMd++;
  }
  check('U5 v1 .md stubs', okMd === mdSample.length, { ok: okMd, of: mdSample.length });
  const memberLinks = [];
  for (const s of model.symbols.values()) {
    if (memberLinks.length >= 10) break;
    const mod = model.modules.get(s.module);
    if (!mod?.root || s.id.startsWith('cli:')) continue;
    const m = (s.members || []).find((x) => x.kind === 'method' && !x.inheritedFrom && !x.name.startsWith('_'));
    if (m) memberLinks.push([`/reference/${s.id.replace(':', '/')}#${m.anchor || m.name}`, m.anchor || m.name]);
  }
  let okMember = 0;
  for (const [u, anchor] of memberLinks) {
    await page.goto(BASE + u, { waitUntil: 'load', timeout: 120000 });
    await page.waitForTimeout(600);
    const ok = await page.evaluate((a) => location.hash === `#${a}` && !!document.getElementById(a) && Math.abs(document.getElementById(a).getBoundingClientRect().top) < 400, anchor);
    if (ok) okMember++;
  }
  check('U5 #member URLs', okMember === memberLinks.length, { ok: okMember, of: memberLinks.length });
  // U9: Copy page.
  await page.goto(`${BASE}/reference/typescript/omega-core/defineTool`, { waitUntil: 'load' });
  await page.click('.ref-rail .ref-split-main');
  await page.waitForTimeout(800);
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  const twin = await (await fetch(`${BASE}/reference/typescript/omega-core/defineTool.md`)).text();
  check('U9 copy page', clip.replace(/\n+$/, '') === twin.replace(/\n+$/, ''), { clip: clip.length, twin: twin.length });
  // U10: the Copy page menu opens fully visible: both ends of every item are the topmost element there (recheck R0-1).
  const menuBad = [];
  for (const w of [1280, 1440, 1920, 390]) {
    const mctx = await newContext(browser, w, 'light');
    const mp = await mctx.newPage();
    await mp.goto(`${BASE}/reference/typescript/omega-core/framework/createOmega`, { waitUntil: 'load', timeout: 180000 });
    for (const sm of await mp.$$('summary.ref-split-more')) if (await sm.isVisible()) { await sm.click(); break; }
    await mp.waitForTimeout(300);
    const r = await mp.evaluate(() => {
      const d = [...document.querySelectorAll('details.ref-menu[open]')][0];
      if (!d) return { open: false, bad: ['menu did not open'] };
      const bad = [...d.querySelectorAll('.ref-menu-list a, .ref-menu-list button')].filter((a) => {
        const b = a.getBoundingClientRect();
        if (b.left < 0 || b.right > innerWidth || b.bottom > innerHeight) return true;
        return [b.left + 4, b.right - 4].some((x) => { const el = document.elementFromPoint(x, b.top + b.height / 2); return !el || !a.contains(el); });
      }).map((a) => a.textContent.trim());
      return { open: true, bad };
    });
    if (r.bad.length) menuBad.push(`${w}: ${r.bad.join(', ')}`);
    await mctx.close();
  }
  check('U10 Copy page menu visible at 1280, 1440, 1920 and 390', menuBad.length === 0, menuBad.join(' | ') || 'all items visible');
  // U6: "Show all N" on a class with more than 60 members reveals every member.
  await page.goto(`${BASE}/reference/python/omega-agents/OmegaClient`, { waitUntil: 'load', timeout: 180000 });
  const tocCount = () => page.evaluate(() => { const a = [...document.querySelectorAll('.ref-rail .ref-toc-members a')]; return { all: a.length, visible: a.filter((x) => x.offsetParent !== null).length, label: document.querySelector('.ref-rail .ref-toc-all')?.textContent || '' }; });
  const before = await tocCount();
  await page.click('.ref-rail .ref-toc-all').catch(() => {});
  const after = await tocCount();
  const n = Number((before.label.match(/\d+/) || [0])[0]);
  check('U6 Show all', before.visible === 60 && n === before.all && after.visible === before.all, { before, after: after.visible });
  // S7: keystroke to rendered symbol rows (the modal's own path, measured in the page).
  for (const rate of [1, 4]) {
    const cdp = await page.context().newCDPSession(page);
    await page.goto(`${BASE}/reference/typescript/omega-core`, { waitUntil: 'load', timeout: 180000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const t0 = Date.now();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
    await page.waitForSelector('#search-input', { state: 'visible', timeout: 30000 });
    await page.fill('#search-input', 'createOmega');
    await page.waitForSelector('#search-results .result-symbol', { timeout: 60000 }).catch(() => {});
    const cold = Date.now() - t0;
    const warm = await page.evaluate(async () => {
      const input = document.getElementById('search-input');
      const res = document.getElementById('search-results');
      const out = [];
      for (const q of ['OmegaRuntime', 'defineTool', 'agent', 'createOm', 'Dataset', 'memory']) {
        const t = performance.now();
        const done = new Promise((resolve) => { const mo = new MutationObserver(() => { if (res.querySelector('.result-symbol')) { mo.disconnect(); resolve(performance.now() - t); } }); mo.observe(res, { childList: true, subtree: true }); setTimeout(() => { mo.disconnect(); resolve(-1); }, 5000); });
        input.value = q;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        out.push(Math.round(await done));
        await new Promise((r) => setTimeout(r, 400));
      }
      return out;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.detach();
    if (rate === 4) check('S7 cold open to first result (4x CPU)', cold <= 1500, { ms: cold });
    else check('S7 warm keystroke to symbol rows', warm.every((x) => x >= 0 && x <= 100), { warm, cold });
  }
  // L1, L2, L5: tab targets.
  const tabHref = async (route, label) => { await page.goto(BASE + route, { waitUntil: 'load' }); return page.evaluate((l) => [...document.querySelectorAll('.nav-tabs-row .nav-tab')].find((a) => a.textContent.trim() === l)?.getAttribute('href'), label); };
  check('L1 OmegaClient Python -> TypeScript', (await tabHref('/reference/python/omega-agents/OmegaClient', 'TypeScript')) === '/reference/typescript/omega-sdk/client/OmegaClient', await tabHref('/reference/python/omega-agents/OmegaClient', 'TypeScript'));
  const l2 = [...model.symbols.values()].find((s) => s.id.startsWith('python:agentcc/') && s.name === 'redact_callback_request');
  if (l2) { const h = await tabHref(`/reference/${l2.id.replace(':', '/').replace('/index/', '/')}`, 'TypeScript'); check('L2 agentcc redact_callback_request -> TypeScript', /\/typescript\/agentcc-client\/.*redactCallbackRequest$/.test(h || ''), h); }
  // A renamed pair (config counterpartSymbols): defineTool's Python tab is omega_agents.tool.
  check('L3 defineTool -> Python tool', (await tabHref('/reference/typescript/omega-core/defineTool', 'Python')) === '/reference/python/omega-agents/tool', await tabHref('/reference/typescript/omega-core/defineTool', 'Python'));
  // No counterpart: the Python package with ?from=, which shows the notice.
  check('L3 OmegaRuntime -> Python ?from=', /^\/reference\/python\/omega-agents\?from=/.test((await tabHref('/reference/typescript/omega-core/OmegaRuntime', 'Python')) || ''), await tabHref('/reference/typescript/omega-core/OmegaRuntime', 'Python'));
  const wrapped = [...model.toolByOperation.entries()][0];
  if (wrapped) { const [op, tools] = wrapped; const h = await tabHref(`/reference/${op.replace(':', '/')}`, 'MCP'); check('L5 REST -> MCP tool', h === `/reference/${tools[0].replace(':', '/')}`, h); }
  await ctx.close();
}
await browser.close();

// S1-S8: the ranker over the built indexes (the same module the modal bundles).
const { rankSymbols, unpackIndex } = await import(path.join(REPO, 'src/lib/reference/rank.mjs'));
const idx = async (l) => unpackIndex(await (await fetch(`${BASE}/reference/-/search/${l}.json`)).json()).rows;
const top = async (l, q) => (await rankSymbols(await idx(l), q, { limit: 8 }))[0];
const s1 = await top('typescript', 'OmegaRuntime'); check('S1 OmegaRuntime', s1?.[0] === 'OmegaRuntime' && s1?.[2] === '@omega/core', s1?.slice(0, 3));
const s2 = await top('typescript', 'createOmega'); check('S2 createOmega', s2?.[0] === 'createOmega' && s2?.[2] === '@omega/core', s2?.slice(0, 3));
const s3 = await top('python', 'OmegaClient'); check('S3 OmegaClient', s3?.[0] === 'OmegaClient' && s3?.[2] === 'omega-agents', s3?.slice(0, 3));
for (const q of ['Dataset.create', 'dataset create']) { const r = await top('python', q); check(`S4 ${q}`, r?.[0] === 'Dataset.create' && r?.[2] === 'futureagi', r?.slice(0, 3)); }
const s5a = await top('mcp', 'get_agent'); check('S5 get_agent', s5a?.[0] === 'get_agent' && s5a?.[1] === 'tool', s5a?.slice(0, 3));
const s5b = await top('python', 'traceai openai'); check('S5 traceai openai', /traceAI-openai/i.test(s5b?.[2] || ''), s5b?.slice(0, 3));
const s5c = await top('cli', 'omega mcp'); check('S5 omega mcp', s5c?.[0] === 'omega mcp' && s5c?.[1] === 'command', s5c?.slice(0, 3));
const all = (await Promise.all(['typescript', 'python', 'cli', 'rest', 'mcp'].map(idx))).flat();
const queries = ['OmegaRuntime', 'agent', 'tool', 'dataset', 'eval', 'trace', 'memory', 'client', 'run', 'create', 'span', 'prompt', 'model', 'config', 'stream', 'error', 'workflow', 'sandbox', 'list', 'get'];
const dirty = queries.flatMap((q) => rankSymbols(all, q, { limit: 8 })).filter((r) => /`|\{@link|!!!|:meth:|\*\*/.test(r[5]) || (r[0].startsWith('_') && !/^__/.test(r[0])));
check('S6 clean snippets', dirty.length === 0, dirty.slice(0, 3).map((r) => r[0]));
const s8 = rankSymbols(await idx('python'), 'defineTool', { limit: 8 }).length === 0 && rankSymbols(await idx('typescript'), 'defineTool', { limit: 8 }).length > 0;
check('S8 cross-language hint data', s8, 'Python has no defineTool, TypeScript has');

// The contact sheet: ours v2 | LangChain | ours v1.
const lcFiles = fs.existsSync(LC) ? fs.readdirSync(LC) : [];
const v1Files = fs.existsSync(V1) ? fs.readdirSync(V1) : [];
const rel = (dir, f) => path.relative(OUT, path.join(dir, f));
const findShot = (files, dir, prefix, width) => { if (!prefix) return null; const f = files.find((x) => x === `${prefix}-${width}.png`) || files.find((x) => x.startsWith(prefix) && x.includes(`-${width}`) && !x.includes('full')); return f ? rel(dir, f) : null; };
const img = (src, label) => (src ? `<figure><img loading="lazy" src="${src}" alt="${label}"><figcaption>${label}</figcaption></figure>` : `<figure class="none"><figcaption>${label}: none</figcaption></figure>`);
let html = '<!doctype html><meta charset="utf-8"><title>Reference v2 vs LangChain</title><style>body{font:14px/1.5 Inter,system-ui,sans-serif;background:#111;color:#ddd;margin:24px}h2{margin:32px 0 8px}div.row{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}figure{margin:0}img{width:100%;border:1px solid #333}figcaption{font-size:12px;color:#999}.none{border:1px dashed #333;min-height:80px;padding:8px}.ok{color:#4ade80}.bad{color:#f87171}</style>';
html += `<h1>Reference v2 next to LangChain (${new Date().toISOString().slice(0, 10)})</h1><p>${results.filter((r) => r.ok).length} of ${results.length} checks pass. <span class="${fail.length ? 'bad' : 'ok'}">${fail.length} failing</span>.</p>`;
for (const [id, type, lc, url, v1] of PAIRS) {
  for (const w of [1280, 390]) {
    const s = shots[id] || {};
    const mine = s[`${w}-dark`];
    if (!mine) continue;
    html += `<h2>${id} ${type} · ${w}px · <code>${url}</code></h2><div class="row">${img(mine, 'Ours v2 (dark)')}${img(findShot(lcFiles, LC, lc, w), 'LangChain')}${img(findShot(v1Files, V1, v1, w), 'Ours v1')}</div>`;
    if (s[`${w}-light`]) html += `<div class="row">${img(s[`${w}-light`], 'Ours v2 (light)')}</div>`;
  }
}
html += `<h2>Checks</h2><ul>${results.map((r) => `<li class="${r.ok ? 'ok' : 'bad'}">${r.ok ? 'pass' : 'FAIL'} ${r.id} <code>${JSON.stringify(r.detail).slice(0, 200).replace(/</g, '&lt;')}</code></li>`).join('')}</ul>`;
fs.writeFileSync(path.join(OUT, 'pairs.html'), html);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ base: BASE, date: new Date().toISOString(), pass: results.filter((r) => r.ok).length, fail, results }, null, 1));
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks pass; report ${path.join(OUT, 'report.json')}; sheet ${path.join(OUT, 'pairs.html')}`);
for (const f of fail) console.error(`FAIL ${f}`);
process.exit(fail.length ? 1 : 0);
