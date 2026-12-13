// Offline presentation regressions for static DOCS audit findings 1–12.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const css = read('styles/global.css');
const header = read('scripts/shell/header.js');
const search = read('components/SearchModal.astro');
const explorer = read('components/docs/ApiExplorer.astro');
const playground = read('components/docs/ApiPlayground.astro');
const codeblock = read('components/docs/CodeBlock.astro');
const group = read('components/docs/CodeGroup.astro');
const reference = read('scripts/reference-ui.js');
const fastnav = read('components/FastNav.astro');
function fn(source, name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  assert.fail('Unterminated ' + name);
}
test('P1-01 closed sidebar is hidden and desktop restores visibility', () => {
  assert.match(css, /\.site-sidebar\s*\{[^}]*visibility: hidden;/);
  assert.match(css, /html\.drawer-open \.site-sidebar\s*\{[^}]*visibility: visible;/);
  assert.match(css, /@media \(min-width: 1024px\)\s*\{\s*\.site-sidebar\s*\{[^}]*visibility: visible;/);
});
test('P1-02 overlays isolate focus and release state', () => {
  assert.match(header, /function containDocsFocus\(/);
  assert.match(header, /e\.key !== 'Tab'/);
  assert.match(header, /sidebar\.querySelector\('a\.sidebar-link\[href\]'\)/);
  assert.match(search, /releaseSearchFocus = window\.__containDocsFocus\(\[m\]\)/);
  assert.match(explorer, /releaseExplorerFocus = window\.__containDocsFocus\(/);
  assert.match(explorer, /astro:before-swap/);
});
test('P1-03 copy controls stay visible on keyboard and touch', () => {
  assert.doesNotMatch(codeblock, /transition-all opacity-0/);
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(css, /\.code-wrapper:focus-within \.copy-btn/);
});
test('P1-04 search and language controls have explicit focus rings', () => {
  for (const [source, selector] of [[search, 'search-input'], [explorer, 'apx-lang-btn'], [playground, 'apg-lang-btn']]) {
    assert.ok(source.includes('.' + selector + ':focus-visible'));
    assert.match(source, /outline: 2px solid var\(--color-text-muted\)/);
  }
});
test('P1-05 existing first-run links precede product directory', () => {
  const home = read('pages/docs/index.mdx');
  assert.ok(home.indexOf('## Bring your data in') < home.indexOf('## Explore the platform'));
  assert.match(home, /<Card title="Send your first trace"/);
  assert.match(home, /<p style=\{\{ margin: 0 \}\}><a href="\/docs\/falcon-ai">Explore Falcon<\/a><\/p>/);
});
test('P1-06 code tabs expose names, selection and roving keys', () => {
  for (const term of ["'tablist'", "'tab'", "'tabpanel'", "'aria-selected'", "'aria-controls'", "'aria-labelledby'", "'ArrowRight'", "'ArrowLeft'", "'Home'", "'End'", 'panel.hidden =']) assert.ok(group.includes(term), term);
});
test('P1-07 missing path fields get described errors and focus', () => {
  assert.match(explorer, /Enter .* before sending\./);
  assert.match(explorer, /setAttribute\('aria-invalid', 'true'\)/);
  assert.match(explorer, /setAttribute\('aria-describedby'/);
  assert.match(explorer, /firstInvalid\.focus\(/);
  assert.match(explorer, /clearPathError\(this\)/);
});
test('P1-08 reference widgets expose pending and failure states only on request', () => {
  assert.match(reference, /Loading search…/);
  assert.match(reference, /Search could not load\. Select Search again to retry\./);
  assert.match(reference, /setAttribute\('aria-busy'/);
  assert.match(reference, /if \(pending\) widgetFeedback\(/);
});
test('P1-09 copy success waits for clipboard; failures are visible and live', async () => {
  assert.doesNotMatch(css, /\.docs-copy-status:empty\s*\{[^}]*display:\s*none/);
  assert.doesNotMatch(css, /\.ref-widget-status:empty\s*\{[^}]*display:\s*none/);
  for (const source of [explorer, playground]) {
    const code = fn(source, 'doCopy');
    assert.ok(source.includes('async ' + code));
    let resolve, reject;
    const pending = new Promise((yes, no) => { resolve = yes; reject = no; });
    const classes = new Set();
    const status = { textContent: '', setAttribute() {}, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) } };
    const card = { querySelector: () => status, appendChild() {} };
    const btn = { innerHTML: 'original', parentElement: card, closest: () => card };
    const timers = [];
    const create = new Function('navigator', 'document', 'setTimeout', 'return async ' + code);
    const copy = create({ clipboard: { writeText: () => pending } }, {}, (cb) => timers.push(cb));
    const work = copy(btn, 'sample');
    assert.equal(btn.innerHTML, 'original');
    resolve(); await work;
    assert.notEqual(btn.innerHTML, 'original');
    assert.equal(status.textContent, 'Copied');
    assert.equal(classes.has('docs-copy-status--sr'), true, 'success is announced without a layout bar');
    timers.shift()();
    assert.equal(status.textContent, '', 'reset clears the success announcement');
    const fail = create({}, {}, () => {});
    btn.innerHTML = 'original'; await fail(btn, 'sample');
    assert.equal(btn.innerHTML, 'original');
    assert.equal(status.textContent, 'Could not copy. Select the code and copy it manually.');
    assert.equal(classes.has('docs-copy-status--sr'), false, 'failures remain visible');
    const denied = new Promise((_, no) => { reject = no; });
    const refused = create({ clipboard: { writeText: () => denied } }, {}, () => {})(btn, 'sample');
    reject(new Error('denied')); await refused;
    assert.equal(btn.innerHTML, 'original');
  }
  for (const source of [codeblock, read('components/CodeCopyButtons.astro')]) {
    assert.match(source, /role.*status/);
    assert.match(source, /Could not copy\. Select the code and copy it manually\./);
    assert.match(source, /status\.textContent = 'Copied'/);
    assert.match(source, /status\.classList\.add\('docs-copy-status--sr'\)/);
    assert.match(source, /status\.classList\.remove\('docs-copy-status--sr'\)/);
    assert.match(source, /setTimeout\([\s\S]*?status\.textContent = ''/);
  }
  assert.match(css, /\.docs-copy-status\.docs-copy-status--sr,/);
});
test('review regressions: copy padding and API header keep code and controls unobscured', () => {
  assert.match(css, /\.code-wrapper \.copy-btn \{ opacity: 1; \}/);
  assert.match(css, /@media not all and \(hover: hover\) and \(pointer: fine\)\s*\{\s*\.code-wrapper \.copy-btn \{ min-width: 44px; min-height: 44px; \}\s*\.code-wrapper > \.relative > pre \{ padding-right: 4\.25rem !important; \}/);
  assert.match(playground, /\.apg-card-head \{[^}]*height: 40px;\s*padding: 0 12px;/);
  assert.match(playground, /\.apg-card-right \{[^}]*flex-shrink: 0;/);
  assert.doesNotMatch(playground, /\.apg-card-right \{[^}]*flex-wrap/);
  assert.equal([...playground.matchAll(/<\/div>\s*<\/div>\s*<span class="docs-copy-status"/g)].length, 2, 'both status regions sit outside the header row');
  assert.match(playground, /\.apg-card > \.docs-copy-status \{ color: #e4e4e7; background: transparent; \}/);
});
test('P1-10 forward focus precedes completion; history preserves surviving focus', () => {
  assert.match(fastnav, /function swapContent\(html, href, historyNavigation\)/);
  assert.match(fastnav, /swapContent\(pageCache\[href\], href, true\)/);
  assert.match(fastnav, /focusTarget\.setAttribute\('tabindex', '-1'\)/);
  assert.ok(fastnav.indexOf('focusTarget.focus({ preventScroll: true })') < fastnav.indexOf("window.dispatchEvent(new CustomEvent('fastnav'"));
});
test('P1-11 mobile navigation and search targets have 44px hit areas', () => {
  assert.match(css, /@media \(max-width: 1023\.98px\)\s*\{\s*\.header-icon-btn/);
  assert.match(css, /min-width: 44px/);
  assert.match(css, /\.sidebar-link \{ min-height: 44px/);
  assert.match(search, /\.search-scope button \{ min-height: 44px/);
  assert.match(explorer, /\.apx-close \{ min-width: 44px; min-height: 44px/);
});
test('P1-12 request lifecycle is concise and independent of response body', () => {
  assert.match(explorer, /id="apx-request-status" role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(explorer, /requestStatus\.textContent = 'Sending\.\.\.'/);
  assert.match(explorer, /setAttribute\('aria-busy', 'true'\)/);
  assert.match(explorer, /finally \{\s*finishResponseStatus\(\)/);
  assert.doesNotMatch(explorer, /<pre[^>]*aria-live/);
});
test('edited inline scripts parse without building Astro or making requests', () => {
  for (const source of [search, explorer, playground, fastnav, group, codeblock, read('components/CodeCopyButtons.astro'), read('components/AiChatWidget.astro')]) {
    for (const m of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (!m[2].trim()) continue;
      const body = stripTypeScriptTypes(m[2].replace(/^import .*;$/gm, ''), { mode: 'strip' });
      new Script(body);
    }
  }
  new Script(header);
  new Script(reference);
});
