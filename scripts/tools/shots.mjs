#!/usr/bin/env node
/**
 * shots.mjs: screenshot a built docs site and check each page for layout bugs.
 *
 * It serves a build output with scripts/tools/serve-dist.mjs (or uses a server
 * you already run), opens every URL at every width in light and dark theme with
 * Playwright + Chromium, saves a PNG per combination, opens the lifecycle menu
 * for one extra set of shots, and writes report.json with, per shot:
 *   - status / resolvedFile   HTTP status of the page and the dist file served
 *   - effectiveTheme          html[data-theme] after load (proof the theme took)
 *   - headerClipped           header links and buttons past the screen edge (the
 *                             header clips its row, so scrollWidth cannot see it)
 *   - menuLabelTruncated      the lifecycle menu button's visible label cut with an
 *                             ellipsis (its text is wider than its box)
 *   - overflow                scrollWidth > innerWidth, plus the outermost
 *                             elements that stick out past the right edge
 *   - consoleErrors           console.error + failed loads, each tagged
 *                             external: true/false by origin
 *   - pageErrors              uncaught exceptions
 *   - brokenImages            <img> that failed to decode, or image responses >= 400
 *   - httpErrors / failedRequests   every response >= 400 and every failed request
 *
 * Usage (run from anywhere: the default --dist is <repo>/dist; paths you pass are
 * resolved against the current directory)
 *   npx astro build                           # or: npm run build; produces ./dist
 *   node scripts/tools/shots.mjs              # default URL list, 1440 + 390 px, light + dark
 *
 *   node scripts/tools/shots.mjs --dist /tmp/my-build --out /tmp/shots
 *   node scripts/tools/shots.mjs --urls /docs,/docs/observe --widths 1280,768,390 --themes dark
 *   node scripts/tools/shots.mjs --urls-file urls.txt       # one path or URL per line, # comments
 *   node scripts/tools/shots.mjs --base-url http://localhost:4321   # use a running server (astro dev/preview)
 *   node scripts/tools/shots.mjs --offline --strict          # block third-party requests; exit 1 on findings
 *
 * Options
 *   --dist <dir>              build output to serve (default: <repo>/dist)
 *   --base-url <url>          skip the built-in server and capture this origin instead
 *   --urls <a,b,c>            paths or full URLs (default: the list in DEFAULT_URLS below)
 *   --urls-file <file>        read paths from a file instead
 *   --widths <1440,390>       viewport widths in px
 *   --themes <light,dark>     themes; also accepts "system" (captured with prefers-color-scheme: dark)
 *   --out <dir>               output directory (default: <os tmp>/unified-docs-shots/<timestamp>)
 *   --concurrency <n>         shots captured in parallel (default: 4)
 *   --max-height <px>         full-page shots are cut at this height (default: 6000; 0 = no cap)
 *   --viewport-only           capture only the first screen instead of the full page
 *   --scale <n>               deviceScaleFactor (default: 1)
 *   --menu-selector <css>     lifecycle menu trigger (default: [data-product-menu-trigger])
 *   --menu-panel-selector <css>  element that must be visible once open (default: [data-product-menu-panel])
 *   --menu-url <path>         page used for the menu shots (default: /docs)
 *   --no-menu                 skip the menu shots
 *   --offline                 abort every request to another origin (fonts, analytics, GitHub API)
 *   --timeout <ms>            per-navigation timeout (default: 30000)
 *   --settle <ms>             pause before each screenshot (default: 400)
 *   --strict                  exit 1 when any finding is recorded
 *   --playwright <dir>        playwright package directory (see "Playwright" below)
 *   --chromium <path>         Chromium executable (see "Chromium" below)
 *   --quiet                   only print the summary
 *
 * Theme
 *   Set exactly the way ThemeSwitcher does it: localStorage.theme = "light" | "dark"
 *   | "system" before any page script runs; BaseLayout's head script
 *   (window.__applyTheme) turns that into html[data-theme]. The browser's
 *   prefers-color-scheme is set to the same value for light and dark; "system"
 *   is captured with prefers-color-scheme: dark, so it renders dark.
 *
 * Playwright
 *   This repo does not depend on Playwright. The script tries, in order:
 *   --playwright, $PLAYWRIGHT_PATH, a normal `import('playwright')`, any
 *   node_modules/.pnpm/playwright@* inside a sibling omega checkout (any ../omega*
 *   directory next to this repository), then the npx cache (~/.npm/_npx/<id>/node_modules/playwright).
 *
 * Chromium
 *   --chromium or $CHROMIUM_PATH wins. Otherwise Playwright's own revision is
 *   used when installed; if not, the newest chromium_headless_shell-* and then
 *   chromium-* build in $PLAYWRIGHT_BROWSERS_PATH or the default cache
 *   (~/Library/Caches/ms-playwright on macOS, ~/.cache/ms-playwright on Linux).
 *
 * Output
 *   <out>/<slug>.<width>.<theme>.png            one per URL x width x theme
 *   <out>/menu--<slug>.<width>.<theme>.png      lifecycle menu open (viewport only)
 *   <out>/report.json                           everything above, plus a summary
 *   Slugs: "/" -> "home", "/docs/omega/chat/index" -> "docs--omega--chat--index".
 *
 * Exit codes: 0 done (findings are in the report), 1 findings with --strict, 2 could not run.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startServer } from './serve-dist.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const DEFAULT_URLS = [
  '/',
  '/docs',
  '/docs/omega/get-started/quickstart',
  '/docs/omega/orchestration/society',
  '/docs/omega/chat/index',
  '/docs/omega/components/tools',
  '/docs/evaluation',
  '/docs/observe',
  '/docs/get-started/choose-your-path',
  '/docs/integrations/omega',
];

const VIEWPORT_HEIGHT = { desktop: 900, mobile: 844 };

// ───────────────────────────── arguments ─────────────────────────────

function parseArgs(argv) {
  const flags = new Set(['help', 'no-menu', 'offline', 'strict', 'viewport-only', 'quiet']);
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') { out.help = true; continue; }
    if (!a.startsWith('--')) throw new Error(`Unexpected argument: ${a}`);
    const eq = a.indexOf('=');
    const key = eq > 0 ? a.slice(2, eq) : a.slice(2);
    if (flags.has(key)) { out[key] = true; continue; }
    const val = eq > 0 ? a.slice(eq + 1) : argv[++i];
    if (val === undefined) throw new Error(`Missing value for --${key}`);
    out[key] = val;
  }
  return out;
}

const list = (s) => String(s).split(',').map((x) => x.trim()).filter(Boolean);

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function buildOptions(args) {
  let urls = DEFAULT_URLS;
  if (args['urls-file']) {
    urls = fs.readFileSync(path.resolve(args['urls-file']), 'utf8')
      .split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
  } else if (args.urls) {
    urls = list(args.urls);
  }
  const widths = list(args.widths || '1440,390').map(Number);
  if (widths.some((w) => !Number.isFinite(w) || w < 200)) throw new Error(`Bad --widths: ${args.widths}`);
  const themes = list(args.themes || 'light,dark');
  for (const t of themes) if (!['light', 'dark', 'system'].includes(t)) throw new Error(`Bad theme: ${t}`);
  const num = (k, d) => (args[k] !== undefined ? Number(args[k]) : d);
  return {
    dist: path.resolve(args.dist || path.join(REPO_ROOT, 'dist')),
    baseUrl: args['base-url'] ? args['base-url'].replace(/\/+$/, '') : null,
    urls,
    widths,
    themes,
    out: path.resolve(args.out || path.join(os.tmpdir(), 'unified-docs-shots', timestamp())),
    concurrency: Math.max(1, num('concurrency', 4)),
    maxHeight: Math.max(0, num('max-height', 6000)),
    viewportOnly: !!args['viewport-only'],
    scale: num('scale', 1),
    menu: !args['no-menu'],
    menuSelector: args['menu-selector'] || '[data-product-menu-trigger]',
    menuPanelSelector: args['menu-panel-selector'] || '[data-product-menu-panel]',
    menuUrl: args['menu-url'] || '/docs',
    offline: !!args.offline,
    timeout: num('timeout', 30000),
    settle: num('settle', 400),
    strict: !!args.strict,
    playwright: args.playwright || process.env.PLAYWRIGHT_PATH || null,
    chromium: args.chromium || process.env.CHROMIUM_PATH || null,
    quiet: !!args.quiet,
  };
}

// ───────────────────────────── discovery ─────────────────────────────

function readVersion(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
  } catch {
    return null;
  }
}

function compareVersions(a, b) {
  const pa = String(a).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function safeReaddir(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

/** Sibling omega* checkouts first, then the npx cache; newest version first within each group. */
function playwrightCandidates() {
  const found = [];
  const cached = [];
  const parent = path.dirname(REPO_ROOT);
  for (const sib of safeReaddir(parent)) {
    if (!/^omega/i.test(sib)) continue;
    const store = path.join(parent, sib, 'node_modules', '.pnpm');
    for (const e of safeReaddir(store)) {
      if (!/^playwright@\d/.test(e)) continue;
      const dir = path.join(store, e, 'node_modules', 'playwright');
      if (fs.existsSync(path.join(dir, 'index.mjs'))) found.push(dir);
    }
    const flat = path.join(parent, sib, 'node_modules', 'playwright');
    if (fs.existsSync(path.join(flat, 'index.mjs'))) found.push(flat);
  }
  const npxCache = path.join(os.homedir(), '.npm', '_npx');
  for (const id of safeReaddir(npxCache)) {
    const dir = path.join(npxCache, id, 'node_modules', 'playwright');
    if (fs.existsSync(path.join(dir, 'index.mjs'))) cached.push(dir);
  }
  const newestFirst = (dirs) =>
    [...new Set(dirs.map((d) => fs.realpathSync(d)))].sort((a, b) => compareVersions(readVersion(b), readVersion(a)));
  return [...new Set([...newestFirst(found), ...newestFirst(cached)])];
}

async function importPlaywrightDir(dir) {
  const entry = fs.existsSync(path.join(dir, 'index.mjs')) ? path.join(dir, 'index.mjs') : path.join(dir, 'index.js');
  const mod = await import(pathToFileURL(entry).href);
  const pw = mod.chromium ? mod : mod.default;
  if (!pw || !pw.chromium) throw new Error(`no chromium export in ${entry}`);
  return { pw, from: dir, version: readVersion(dir) };
}

async function loadPlaywright(explicit) {
  const errors = [];
  if (explicit) return importPlaywrightDir(path.resolve(explicit));
  try {
    const mod = await import('playwright');
    const pw = mod.chromium ? mod : mod.default;
    if (pw?.chromium) return { pw, from: 'playwright (node resolution)', version: null };
  } catch (e) {
    errors.push(`import('playwright'): ${e.code || e.message}`);
  }
  for (const dir of playwrightCandidates()) {
    try {
      return await importPlaywrightDir(dir);
    } catch (e) {
      errors.push(`${dir}: ${e.message}`);
    }
  }
  throw new Error(`Playwright not found. Pass --playwright <dir> or set PLAYWRIGHT_PATH.\n  ${errors.join('\n  ')}`);
}

function browsersCacheDir() {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH && process.env.PLAYWRIGHT_BROWSERS_PATH !== '0') {
    return process.env.PLAYWRIGHT_BROWSERS_PATH;
  }
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA || os.homedir(), 'ms-playwright');
  return path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'ms-playwright');
}

const HEADLESS_SHELL_EXES = [
  'chrome-headless-shell-mac-arm64/chrome-headless-shell',
  'chrome-headless-shell-mac-x64/chrome-headless-shell',
  'chrome-headless-shell-linux64/chrome-headless-shell',
  'chrome-headless-shell-linux-arm64/chrome-headless-shell',
  'chrome-headless-shell-win64/chrome-headless-shell.exe',
  'chrome-linux/headless_shell',
];
const CHROMIUM_EXES = [
  'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
  'chrome-linux64/chrome',
  'chrome-linux/chrome',
  'chrome-win64/chrome.exe',
  'chrome-win/chrome.exe',
];

/** Returns { executablePath (undefined = Playwright's own), source }. */
function findChromium(pw, explicit) {
  if (explicit) {
    if (!fs.existsSync(explicit)) throw new Error(`--chromium does not exist: ${explicit}`);
    return { executablePath: explicit, source: 'explicit' };
  }
  try {
    const own = pw.chromium.executablePath();
    if (own && fs.existsSync(own)) return { executablePath: undefined, source: own };
  } catch {
    /* fall through to the cache scan */
  }
  const cache = browsersCacheDir();
  const byRevision = (prefix) =>
    safeReaddir(cache)
      .map((d) => ({ d, m: d.match(new RegExp(`^${prefix}-(\\d+)$`)) }))
      .filter((x) => x.m)
      .sort((a, b) => Number(b.m[1]) - Number(a.m[1]))
      .map((x) => path.join(cache, x.d));
  for (const [prefix, exes] of [['chromium_headless_shell', HEADLESS_SHELL_EXES], ['chromium', CHROMIUM_EXES]]) {
    for (const dir of byRevision(prefix)) {
      for (const rel of exes) {
        const exe = path.join(dir, rel);
        if (fs.existsSync(exe)) return { executablePath: exe, source: exe };
      }
    }
  }
  throw new Error(`No Chromium found in ${cache}. Install one (npx playwright install chromium) or pass --chromium <path>.`);
}

// ───────────────────────────── helpers ─────────────────────────────

export function slugFor(u) {
  let p = u;
  try {
    p = new URL(u, 'http://x').pathname;
  } catch {
    /* keep */
  }
  const s = p.replace(/^\/+|\/+$/g, '').replace(/\/+/g, '--').replace(/[^a-zA-Z0-9._-]+/g, '_');
  return s || 'home';
}

function absoluteUrl(base, u) {
  return /^https?:\/\//i.test(u) ? u : base + (u.startsWith('/') ? u : '/' + u);
}

function clip(s, n = 500) {
  s = String(s ?? '');
  return s.length > n ? s.slice(0, n) + '…' : s;
}

function withTimeout(promise, ms, what) {
  let t;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      t = setTimeout(() => reject(new Error(`${what} timed out after ${ms} ms`)), ms);
    }),
  ]).finally(() => clearTimeout(t));
}

function pushDedup(arr, entry, key) {
  const hit = arr.find((e) => e[key] === entry[key] && e.url === entry.url);
  if (hit) hit.count = (hit.count || 1) + 1;
  else arr.push(entry);
}

// ── in-page probes (run inside the browser; must be self-contained) ──

async function autoScroll({ maxSteps, stepDelay }) {
  const step = Math.max(200, window.innerHeight);
  let y = 0;
  for (let i = 0; i < maxSteps; i++) {
    y += step;
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, stepDelay));
    if (y + window.innerHeight >= document.documentElement.scrollHeight) break;
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

async function waitForImages(ms) {
  const pending = [...document.images].filter((i) => !i.complete);
  await Promise.race([
    Promise.all(pending.map((i) => new Promise((r) => {
      i.addEventListener('load', r, { once: true });
      i.addEventListener('error', r, { once: true });
    }))),
    new Promise((r) => setTimeout(r, ms)),
  ]);
  if (document.fonts && document.fonts.ready) {
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, ms))]);
  }
}

async function probePage() {
  const describe = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    const cls = typeof el.className === 'string' ? el.className : el.getAttribute('class') || '';
    const parts = cls.split(/\s+/).filter(Boolean).slice(0, 4);
    if (parts.length) s += '.' + parts.join('.');
    return s;
  };
  const pathOf = (el) => {
    const chain = [];
    for (let n = el; n && n !== document.body && chain.length < 4; n = n.parentElement) chain.unshift(describe(n));
    return chain.join(' > ');
  };

  const innerWidth = window.innerWidth;
  const scrollWidth = document.documentElement.scrollWidth;
  const bodyScrollWidth = document.body ? document.body.scrollWidth : 0;
  const overflowing = scrollWidth > innerWidth;

  const offenders = [];
  let offenderCount = 0;
  if (overflowing && document.body) {
    const clipCache = new Map();
    // true when el, or an ancestor below <body>, clips horizontally or is position:fixed
    const contained = (el) => {
      const chain = [];
      let result = false;
      for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        if (clipCache.has(n)) { result = clipCache.get(n); break; }
        chain.push(n);
        const cs = getComputedStyle(n);
        if (cs.position === 'fixed' || (cs.overflowX !== 'visible' && cs.overflowX !== '')) { result = true; break; }
      }
      for (const n of chain) clipCache.set(n, result);
      return result;
    };
    const hits = new Set();
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.right <= innerWidth + 1) continue;
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.display === 'none') continue;
      if (contained(el)) continue;
      hits.add(el);
    }
    const outermost = [...hits].filter((el) => {
      for (let n = el.parentElement; n; n = n.parentElement) if (hits.has(n)) return false;
      return true;
    });
    offenderCount = outermost.length;
    // widest first: the first offender is the one that sets scrollWidth
    outermost.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
    for (const el of outermost.slice(0, 10)) {
      const r = el.getBoundingClientRect();
      offenders.push({
        selector: describe(el),
        path: pathOf(el),
        right: Math.round(r.right),
        width: Math.round(r.width),
        text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      });
    }
  }

  // The site header clips its row, so a header too wide for the screen never shows up
  // in scrollWidth: it hides its own right end (the menu button) instead. Check its
  // visible parts directly.
  const headerClipped = [];
  const header = document.getElementById('site-header');
  if (header) {
    for (const el of header.querySelectorAll('a, button, [data-product-menu]')) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || el.closest('[hidden], #product-menu-panel')) continue;
      if (r.right > innerWidth + 0.5 || r.left < -0.5) headerClipped.push({ selector: describe(el), right: Math.round(r.right), text: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) });
    }
  }
  // The menu button's label truncates (never overflows) when its slot is short of room,
  // which no edge check sees: "Build" becomes "B…". Report the visible label when cut.
  const label = header ? [...header.querySelectorAll('.product-menu-label')].find((el) => el.offsetParent !== null) : null;
  const menuLabelTruncated = label && label.scrollWidth > label.clientWidth + 1
    ? { text: label.textContent.trim(), shown: label.clientWidth, needs: label.scrollWidth }
    : null;

  const images = [...document.images].map((img) => ({
    el: img,
    src: img.currentSrc || img.getAttribute('src') || '',
    alt: img.getAttribute('alt'),
    complete: img.complete,
    naturalWidth: img.naturalWidth,
    loading: img.loading,
    rendered: img.getClientRects().length > 0 && getComputedStyle(img).visibility !== 'hidden',
  }));
  const brokenImages = [];
  const notLoaded = [];
  let placeholders = 0;
  for (const i of images) {
    if (!i.src) {
      // A hidden <img> without src is a placeholder (e.g. ImageZoom's overlay); only a shown one is broken.
      if (i.rendered) brokenImages.push({ src: '', alt: i.alt, reason: 'no src (rendered)', selector: describe(i.el) });
      else placeholders++;
      continue;
    }
    if (!i.complete) {
      notLoaded.push({ src: i.src, loading: i.loading });
      continue;
    }
    if (i.naturalWidth === 0) {
      // SVGs without intrinsic size can report 0 and still be fine; decode() settles it.
      const failed = await i.el.decode().then(() => false, () => true);
      if (failed) brokenImages.push({ src: i.src, alt: i.alt, reason: 'failed to load or decode' });
    }
  }

  return {
    title: document.title,
    effectiveTheme: document.documentElement.getAttribute('data-theme'),
    storedTheme: (() => { try { return localStorage.getItem('theme'); } catch { return null; } })(),
    scrollHeight: Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0),
    overflow: { overflowing, scrollWidth, innerWidth, bodyScrollWidth, offenderCount, offenders },
    headerClipped,
    menuLabelTruncated,
    images: { total: images.length, hiddenPlaceholders: placeholders, notLoaded },
    brokenImages,
  };
}

// ───────────────────────────── one shot ─────────────────────────────

async function captureTask(browser, task, opts, origin) {
  const t0 = Date.now();
  const { url, width, theme, kind } = task;
  const height = width >= 768 ? VIEWPORT_HEIGHT.desktop : VIEWPORT_HEIGHT.mobile;
  const colorScheme = theme === 'system' ? 'dark' : theme;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: opts.scale,
    colorScheme,
    reducedMotion: 'reduce',
  });
  const isExternal = (u) => {
    if (!u) return false;
    try {
      const o = new URL(u).origin;
      return o !== origin && o !== 'null';
    } catch {
      return false;
    }
  };
  const result = {
    kind,
    url,
    width,
    theme,
    file: null,
    status: null,
    resolvedFile: null,
    finalUrl: null,
    title: null,
    effectiveTheme: null,
    themeApplied: null,
    loadTimedOut: false,
    overflow: null,
    consoleErrors: [],
    pageErrors: [],
    brokenImages: [],
    httpErrors: [],
    failedRequests: [],
    images: null,
    menu: undefined,
    error: null,
    ms: 0,
  };

  try {
    // Exactly what ThemeSwitcher does, but before the first paint.
    await context.addInitScript((t) => {
      try { localStorage.setItem('theme', t); } catch (e) { /* storage blocked */ }
    }, theme);
    if (opts.offline) {
      await context.route('**/*', (route) => {
        const u = route.request().url();
        if (u.startsWith('data:') || u.startsWith('blob:') || !isExternal(u)) return route.continue();
        return route.abort('blockedbyclient');
      });
    }
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const loc = msg.location() || {};
      pushDedup(result.consoleErrors, { text: clip(msg.text()), url: loc.url || '', line: loc.lineNumber, external: isExternal(loc.url) }, 'text');
    });
    page.on('pageerror', (err) => {
      pushDedup(result.pageErrors, { message: clip(err.message), url: '', stack: clip(err.stack || '', 800) }, 'message');
    });
    page.on('requestfailed', (req) => {
      const errorText = req.failure()?.errorText || 'failed';
      const entry = {
        url: clip(req.url(), 300),
        resourceType: req.resourceType(),
        errorText,
        external: isExternal(req.url()),
        ignored: /ERR_ABORTED|ERR_BLOCKED_BY_CLIENT/.test(errorText),
      };
      result.failedRequests.push(entry);
      if (entry.resourceType === 'image' && !entry.ignored) {
        result.brokenImages.push({ src: entry.url, alt: null, reason: `request failed: ${errorText}`, external: entry.external });
      }
    });
    page.on('response', (resp) => {
      const status = resp.status();
      if (status < 400) return;
      const req = resp.request();
      const entry = { url: clip(resp.url(), 300), status, resourceType: req.resourceType(), external: isExternal(resp.url()) };
      result.httpErrors.push(entry);
      if (entry.resourceType === 'image') {
        result.brokenImages.push({ src: entry.url, alt: null, reason: `HTTP ${status}`, external: entry.external });
      }
    });

    const target = absoluteUrl(opts.baseUrlResolved, url);
    const resp = await page.goto(target, { waitUntil: 'domcontentloaded', timeout: opts.timeout });
    result.status = resp ? resp.status() : null;
    result.resolvedFile = resp ? (await resp.headerValue('x-resolved-file').catch(() => null)) : null;
    if (result.resolvedFile) result.resolvedFile = decodeURI(result.resolvedFile);
    await page.waitForLoadState('load', { timeout: Math.min(opts.timeout, 15000) }).catch(() => {
      result.loadTimedOut = true;
    });
    result.finalUrl = page.url();

    if (kind === 'page') {
      await page.evaluate(autoScroll, { maxSteps: 40, stepDelay: 60 });
    }
    await page.evaluate(waitForImages, 4000);

    if (kind === 'menu') {
      const trigger = page.locator(opts.menuSelector).first();
      const count = await trigger.count();
      if (!count) {
        result.menu = { opened: false, reason: `no element matches ${opts.menuSelector}` };
      } else if (!(await trigger.isVisible())) {
        result.menu = { opened: false, reason: `${opts.menuSelector} is not visible at ${width}px` };
      } else {
        await trigger.click({ timeout: 5000 });
        let opened = true;
        let reason;
        if (opts.menuPanelSelector) {
          await page.locator(opts.menuPanelSelector).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {
            opened = false;
            reason = `${opts.menuPanelSelector} did not become visible`;
          });
        }
        const expanded = await trigger.getAttribute('aria-expanded').catch(() => null);
        result.menu = { opened, reason, ariaExpanded: expanded };
      }
    }

    await page.waitForTimeout(opts.settle);
    const probe = await page.evaluate(probePage);
    result.title = probe.title;
    result.effectiveTheme = probe.effectiveTheme;
    result.themeApplied = theme === 'system' ? probe.effectiveTheme === colorScheme : probe.effectiveTheme === theme;
    result.overflow = probe.overflow;
    result.headerClipped = probe.headerClipped;
    result.menuLabelTruncated = probe.menuLabelTruncated;
    result.images = probe.images;
    for (const b of probe.brokenImages) {
      if (!result.brokenImages.some((x) => x.src === b.src)) result.brokenImages.push({ ...b, external: isExternal(b.src) });
    }

    const base = `${slugFor(url)}.${width}.${theme}.png`;
    const name = kind === 'menu' ? `menu--${base}` : base;
    const file = path.join(opts.out, name);
    const shot = { path: file, animations: 'disabled', caret: 'hide', timeout: opts.timeout };
    if (kind === 'menu' || opts.viewportOnly) {
      await page.screenshot(shot);
    } else if (opts.maxHeight > 0 && probe.scrollHeight > opts.maxHeight) {
      await page.screenshot({ ...shot, fullPage: true, clip: { x: 0, y: 0, width, height: opts.maxHeight } });
      result.truncatedAt = opts.maxHeight;
    } else {
      await page.screenshot({ ...shot, fullPage: true });
    }
    result.file = name;
  } catch (e) {
    result.error = clip(e.message || String(e), 1000);
  } finally {
    await context.close().catch(() => {});
    result.ms = Date.now() - t0;
  }
  return result;
}

// ───────────────────────────── findings ─────────────────────────────

function findingsFor(r) {
  const where = `${r.kind === 'menu' ? 'menu ' : ''}${r.url} @${r.width} ${r.theme}`;
  const out = [];
  if (r.error) out.push(`${where}: capture failed: ${r.error}`);
  if (r.status != null && r.status !== 200) out.push(`${where}: HTTP ${r.status}${r.resolvedFile ? ` (served ${r.resolvedFile})` : ''}`);
  if (r.themeApplied === false) out.push(`${where}: theme not applied (html[data-theme]=${r.effectiveTheme})`);
  if (r.overflow?.overflowing) {
    const top = r.overflow.offenders[0];
    out.push(`${where}: horizontal overflow ${r.overflow.scrollWidth} > ${r.overflow.innerWidth}${top ? ` (e.g. ${top.path}, right=${top.right})` : ''}`);
  }
  for (const h of r.headerClipped || []) out.push(`${where}: header control off screen: ${h.selector} "${h.text}" (right=${h.right})`);
  if (r.menuLabelTruncated) out.push(`${where}: menu label truncated: "${r.menuLabelTruncated.text}" shows ${r.menuLabelTruncated.shown}px of ${r.menuLabelTruncated.needs}px`);
  for (const c of r.consoleErrors.filter((c) => !c.external)) {
    const src = c.url && c.url !== r.finalUrl ? ` [${c.url}${c.line ? ':' + c.line : ''}]` : '';
    out.push(`${where}: console error: ${clip(c.text, 200)}${src}${c.count > 1 ? ` (x${c.count})` : ''}`);
  }
  for (const p of r.pageErrors) out.push(`${where}: uncaught: ${clip(p.message, 200)}`);
  for (const b of r.brokenImages.filter((b) => !b.external)) out.push(`${where}: broken image ${b.src || '(no src)'}: ${b.reason}`);
  for (const h of r.httpErrors.filter((h) => !h.external && h.resourceType !== 'image' && h.resourceType !== 'document')) {
    out.push(`${where}: ${h.resourceType} ${h.url} -> HTTP ${h.status}`);
  }
  if (r.kind === 'menu' && r.menu && !r.menu.opened) out.push(`${where}: menu not opened: ${r.menu.reason}`);
  return out;
}

function summarize(results) {
  const pages = results.filter((r) => r.kind === 'page');
  const byUrl = {};
  for (const r of pages) {
    const u = (byUrl[r.url] ||= { status: r.status, resolvedFile: r.resolvedFile, overflow: {}, consoleErrors: 0, externalConsoleErrors: 0, pageErrors: 0, brokenImages: 0, failed: 0 });
    u.overflow[`${r.width}.${r.theme}`] = r.overflow ? (r.overflow.overflowing ? r.overflow.scrollWidth : false) : null;
    u.consoleErrors += r.consoleErrors.filter((c) => !c.external).length;
    u.externalConsoleErrors += r.consoleErrors.filter((c) => c.external).length;
    u.pageErrors += r.pageErrors.length;
    u.brokenImages += r.brokenImages.filter((b) => !b.external).length;
    if (r.error) u.failed += 1;
  }
  const findings = results.flatMap(findingsFor);
  return {
    shots: results.filter((r) => r.file).length,
    failedShots: results.filter((r) => r.error).length,
    pagesNot200: Object.entries(byUrl).filter(([, v]) => v.status !== 200).map(([u, v]) => ({ url: u, status: v.status })),
    overflowShots: results.filter((r) => r.overflow?.overflowing).length,
    consoleErrors: results.reduce((n, r) => n + r.consoleErrors.filter((c) => !c.external).length, 0),
    externalConsoleErrors: results.reduce((n, r) => n + r.consoleErrors.filter((c) => c.external).length, 0),
    pageErrors: results.reduce((n, r) => n + r.pageErrors.length, 0),
    brokenImages: results.reduce((n, r) => n + r.brokenImages.filter((b) => !b.external).length, 0),
    themeMismatches: results.filter((r) => r.themeApplied === false).length,
    menu: results.filter((r) => r.kind === 'menu').map((r) => ({ width: r.width, theme: r.theme, file: r.file, ...(r.menu || {}) })),
    findingCount: findings.length,
    findings,
    byUrl,
  };
}

// ───────────────────────────── main ─────────────────────────────

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  if (args.help) {
    const src = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
    console.log(src.slice(src.indexOf('/**') + 3, src.indexOf('*/')).replace(/^ \* ?/gm, ''));
    return 0;
  }
  const opts = buildOptions(args);
  const log = (...a) => { if (!opts.quiet) console.log(...a); };

  let server = null;
  let browser = null;
  try {
    if (!opts.baseUrl) {
      if (!fs.existsSync(path.join(opts.dist, 'index.html'))) {
        console.error(`No build at ${opts.dist} (index.html missing). Build first, or pass --dist / --base-url.`);
        return 2;
      }
      server = await startServer({ root: opts.dist, port: 0 });
      opts.baseUrlResolved = server.url;
    } else {
      opts.baseUrlResolved = opts.baseUrl;
    }
    const origin = new URL(opts.baseUrlResolved).origin;

    const { pw, from, version } = await loadPlaywright(opts.playwright);
    const chromium = findChromium(pw, opts.chromium);
    browser = await pw.chromium.launch({ headless: true, executablePath: chromium.executablePath });
    fs.mkdirSync(opts.out, { recursive: true });

    const tasks = [];
    for (const url of opts.urls) {
      for (const width of opts.widths) for (const theme of opts.themes) tasks.push({ kind: 'page', url, width, theme });
    }
    if (opts.menu && opts.menuSelector) {
      for (const width of opts.widths) for (const theme of opts.themes) tasks.push({ kind: 'menu', url: opts.menuUrl, width, theme });
    }
    log(`shots: ${tasks.length} captures of ${opts.baseUrlResolved}${server ? ` (serving ${opts.dist})` : ''}`);
    log(`       playwright ${version || ''} from ${from}; chromium ${browser.version()} (${chromium.source})`);
    log(`       ${opts.concurrency} in parallel -> ${opts.out}`);

    const results = new Array(tasks.length);
    let next = 0;
    let done = 0;
    const t0 = Date.now();
    const worker = async () => {
      while (next < tasks.length) {
        const i = next++;
        const task = tasks[i];
        const budget = opts.timeout * 3 + 20000;
        let r = await withTimeout(captureTask(browser, task, opts, origin), budget, 'capture').catch((e) => ({ ...task, error: e.message }));
        if (r.error && !r.file) {
          // one retry for transient failures (crashed renderer, navigation timeout)
          r = await withTimeout(captureTask(browser, task, opts, origin), budget, 'capture').catch((e) => ({ ...task, error: e.message }));
        }
        for (const k of ['consoleErrors', 'pageErrors', 'brokenImages', 'httpErrors', 'failedRequests']) r[k] ||= [];
        results[i] = r;
        done++;
        const flags = [
          r.error ? 'ERROR' : null,
          r.status && r.status !== 200 ? `HTTP ${r.status}` : null,
          r.overflow?.overflowing ? `overflow ${r.overflow.scrollWidth}` : null,
          r.consoleErrors.some((c) => !c.external) ? 'console' : null,
          r.brokenImages.some((b) => !b.external) ? 'img' : null,
          r.themeApplied === false ? 'theme' : null,
          r.headerClipped?.length ? 'header' : null,
          r.menuLabelTruncated ? 'label' : null,
          r.kind === 'menu' && r.menu && !r.menu.opened ? 'menu-closed' : null,
        ].filter(Boolean);
        log(`[${String(done).padStart(String(tasks.length).length)}/${tasks.length}] ${r.kind === 'menu' ? 'menu ' : ''}${task.url} @${task.width} ${task.theme}  ${flags.length ? flags.join(', ') : 'ok'}  ${((r.ms || 0) / 1000).toFixed(1)}s`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(opts.concurrency, tasks.length) }, worker));

    const summary = summarize(results);
    const report = {
      tool: 'scripts/tools/shots.mjs',
      generatedAt: new Date().toISOString(),
      elapsedMs: Date.now() - t0,
      baseUrl: opts.baseUrlResolved,
      dist: server ? opts.dist : null,
      outDir: opts.out,
      playwright: { from, version },
      chromium: { executable: chromium.executablePath || chromium.source, version: browser.version() },
      options: {
        urls: opts.urls, widths: opts.widths, themes: opts.themes, concurrency: opts.concurrency,
        maxHeight: opts.maxHeight, viewportOnly: opts.viewportOnly, scale: opts.scale, offline: opts.offline,
        menu: opts.menu ? { selector: opts.menuSelector, panelSelector: opts.menuPanelSelector, url: opts.menuUrl } : false,
      },
      summary,
      results,
    };
    const reportPath = path.join(opts.out, 'report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');

    console.log(`\n${summary.shots}/${tasks.length} shots in ${(report.elapsedMs / 1000).toFixed(1)}s -> ${opts.out}`);
    console.log(`report: ${reportPath}`);
    console.log(
      `overflow shots: ${summary.overflowShots}, console errors: ${summary.consoleErrors} same-origin / ${summary.externalConsoleErrors} external, ` +
        `uncaught: ${summary.pageErrors}, broken images: ${summary.brokenImages}, pages not 200: ${summary.pagesNot200.length}, failed shots: ${summary.failedShots}`,
    );
    if (summary.findings.length) {
      console.log(`findings (${summary.findings.length}):`);
      for (const f of summary.findings.slice(0, 40)) console.log(`  - ${f}`);
      if (summary.findings.length > 40) console.log(`  … ${summary.findings.length - 40} more in report.json`);
    }
    return opts.strict && summary.findings.length ? 1 : 0;
  } catch (e) {
    console.error(`shots: ${e.stack || e.message || e}`);
    return 2;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await server.close().catch(() => {});
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().then((code) => process.exit(code));
}
