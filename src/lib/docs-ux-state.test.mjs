// Runtime checks for presentation state only: no browser, service, or provider calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
function sourceFunction(source, name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  assert.fail(name);
}
function fixture() {
  const listeners = new Map();
  const document = {
    activeElement: null,
    addEventListener(type, handler) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(handler); },
    removeEventListener(type, handler) { listeners.get(type)?.delete(handler); },
    dispatch(type, event) { for (const handler of [...(listeners.get(type) || [])]) handler(event); },
    createElement(tag) { return new El(tag); },
    getElementById(id) { return document.body.walk().find((el) => el.id === id) || null; },
    contains(el) { return document.body.contains(el); },
  };
  class El {
    constructor(tag, attrs = {}) {
      this.tagName = tag.toUpperCase(); this.attrs = { ...attrs }; this.children = [];
      this.parentElement = null; this.inert = false; this.disabled = false;
      this.visible = true; this.style = {}; this.value = ''; this.textContent = '';
      this.tabIndex = /^(BUTTON|INPUT|SUMMARY|A)$/.test(this.tagName) ? 0 : -1;
      this.classList = {
        contains: (name) => (this.attrs.class || '').split(' ').includes(name),
        add: (name) => { this.attrs.class = [...new Set((this.attrs.class || '').split(' ').concat(name))].join(' '); },
        remove: (name) => { this.attrs.class = (this.attrs.class || '').split(' ').filter((x) => x !== name).join(' '); },
        toggle: (name, on) => { this.classList[on ? 'add' : 'remove'](name); },
      };
    }
    get id() { return this.attrs.id; }
    set id(value) { this.attrs.id = value; }
    set className(value) { this.attrs.class = value; }
    getAttribute(name) { return this.attrs[name] ?? null; }
    setAttribute(name, value) { this.attrs[name] = String(value); }
    removeAttribute(name) { delete this.attrs[name]; }
    appendChild(child) { child.remove(); child.parentElement = this; this.children.push(child); return child; }
    remove() { if (this.parentElement) { this.parentElement.children = this.parentElement.children.filter((el) => el !== this); this.parentElement = null; } }
    insertAdjacentElement(position, el) { assert.equal(position, 'afterend'); el.remove(); const p = this.parentElement; p.children.splice(p.children.indexOf(this) + 1, 0, el); el.parentElement = p; }
    walk() { return [this, ...this.children.flatMap((el) => el.walk())]; }
    contains(el) { return this.walk().includes(el); }
    matches(selector) {
      return selector.split(',').some((s) => {
        s = s.trim();
        if (s === '[inert]') return this.inert;
        if (s === '[tabindex]') return 'tabindex' in this.attrs;
        if (s === 'a[href]') return this.tagName === 'A' && 'href' in this.attrs;
        if (s.startsWith('#')) return this.id === s.slice(1);
        if (s.startsWith('.')) return this.classList.contains(s.slice(1));
        return this.tagName === s.toUpperCase();
      });
    }
    closest(selector) { for (let el = this; el; el = el.parentElement) if (el.matches(selector)) return el; return null; }
    querySelectorAll(selector) { return this.walk().slice(1).filter((el) => el.matches(selector)); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    getClientRects() { return this.visible ? [{}] : []; }
    focus() { document.activeElement = this; document.dispatch('focusin', { target: this }); }
  }
  document.body = new El('body');
  const add = (parent, tag, attrs) => parent.appendChild(new El(tag, attrs));
  return { document, add, listeners };
}
test('focus boundaries wrap both directions, suspend underneath, preserve inert, and clean up', () => {
  const { document, add, listeners } = fixture();
  const header = add(document.body, 'header');
  const searchButton = add(header, 'button');
  const menu = add(header, 'button');
  const sidebar = add(document.body, 'aside');
  const first = add(sidebar, 'a', { href: '/docs' });
  const last = add(sidebar, 'summary');
  const main = add(document.body, 'main'); const covered = add(main, 'button');
  const explorer = add(document.body, 'div'); const close = add(explorer, 'button');
  const search = add(document.body, 'div'); const input = add(search, 'input');
  const disabled = add(search, 'button'); disabled.disabled = true;
  const hidden = add(search, 'button'); hidden.visible = false;
  const original = add(document.body, 'section'); original.inert = true;
  const code = read('scripts/shell/header.js');
  const ctx = { document, Map, Set, getComputedStyle: (el) => ({ visibility: el.visible ? 'visible' : 'hidden' }) };
  ctx.window = ctx;
  runInNewContext(code.slice(0, code.indexOf('  (function ()')), ctx);
  const contain = ctx.__containDocsFocus;
  assert.equal(ctx.__docsFocusDepth(), 0);
  const releaseExplorer = contain([header, explorer]);
  assert.equal(ctx.__docsFocusDepth(), 1);
  assert.equal(main.inert, true); assert.equal(sidebar.inert, true);
  const tab = (shiftKey = false) => {
    let prevented = false;
    document.dispatch('keydown', { key: 'Tab', shiftKey, preventDefault() { prevented = true; } });
    return prevented;
  };
  close.focus(); assert.equal(tab(), true); assert.equal(document.activeElement, searchButton);
  searchButton.focus(); assert.equal(tab(true), true); assert.equal(document.activeElement, close);
  const releaseDrawer = contain([sidebar, menu]);
  assert.equal(sidebar.inert, false); assert.equal(explorer.inert, true); assert.equal(searchButton.inert, true);
  menu.focus(); tab(); assert.equal(document.activeElement, first);
  first.focus(); tab(true); assert.equal(document.activeElement, menu);
  covered.focus(); assert.equal(document.activeElement, first);
  last.focus(); assert.equal(tab(), true); assert.equal(document.activeElement, menu, 'the disjoint close action remains inside the Tab boundary');
  const releaseSearch = contain([search]);
  assert.equal(search.inert, false); assert.equal(sidebar.inert, true);
  input.focus(); tab(); assert.equal(document.activeElement, input, 'disabled and hidden controls are skipped');
  releaseSearch(); releaseSearch();
  assert.equal(sidebar.inert, false); assert.equal(explorer.inert, true);
  releaseDrawer();
  assert.equal(explorer.inert, false); assert.equal(main.inert, true);
  document.dispatch('astro:before-swap', {});
  releaseExplorer();
  assert.equal(ctx.__docsFocusDepth(), 0, 'route cleanup releases every boundary');
  assert.equal(main.inert, false); assert.equal(sidebar.inert, false); assert.equal(original.inert, true);
  assert.equal(listeners.get('keydown').size, 0); assert.equal(listeners.get('focusin').size, 0);
});
test('a third explorer root remains interactive before and after a nested search boundary', () => {
  const { document, add } = fixture();
  const header = add(document.body, 'header'); add(header, 'button');
  const explorer = add(document.body, 'div'); add(explorer, 'button');
  const popup = add(document.body, 'div'); const input = add(popup, 'input');
  const main = add(document.body, 'main');
  const search = add(document.body, 'div'); add(search, 'input');
  const ctx = { document, Map, Set, getComputedStyle: () => ({ visibility: 'visible' }) }; ctx.window = ctx;
  const code = read('scripts/shell/header.js');
  runInNewContext(code.slice(0, code.indexOf('  (function ()')), ctx);
  const release = ctx.__containDocsFocus([header, explorer, popup]);
  input.focus(); assert.equal(popup.inert, false); assert.equal(document.activeElement, input); assert.equal(main.inert, true);
  const releaseSearch = ctx.__containDocsFocus([search]); assert.equal(popup.inert, true);
  releaseSearch(); input.focus(); assert.equal(popup.inert, false); assert.equal(document.activeElement, input);
  assert.equal(main.inert, true); release(); assert.equal(main.inert, false);
  assert.match(read('components/docs/ApiExplorer.astro'), /__containDocsFocus\(\[document.getElementById\('site-header'\), explorer, document.getElementById\('ai-chat-popup'\)\]\)/);
});
for (const handoff of [false, true]) test('chat shares the explorer boundary without making visible controls inert: ' + (handoff ? 'search suggestion' : 'header Ask AI'), () => {
  const { document, add } = fixture();
  const header = add(document.body, 'header', { id: 'site-header' });
  const ask = add(header, 'button', { id: 'ask-ai-button' });
  const main = add(document.body, 'main'); const covered = add(main, 'button');
  const popup = add(document.body, 'div', { id: 'ai-chat-popup', class: 'hidden' });
  const input = add(popup, 'input', { id: 'ai-widget-input' }); input.dispatchEvent = () => {};
  const explorer = add(document.body, 'div'); const send = add(explorer, 'button');
  const search = add(document.body, 'div', { id: 'search-modal' }); search.style.display = 'none';
  const searchInput = add(search, 'input', { id: 'search-input' });
  const suggestions = add(search, 'div', { id: 'ai-suggestions' });
  const suggestion = add(suggestions, 'button', { class: 'search-ai-btn', 'data-q': 'Example question' });
  let activate; suggestion.addEventListener = (type, cb) => { if (type === 'click') activate = cb; };
  const ctx = { document, Map, Set, popup, input, isOpen: false, isFullscreen: false, isSidebar: false,
    saveState() {}, applyDefault() {}, setTimeout(cb) { cb(); }, getComputedStyle: () => ({ visibility: 'visible' }),
    getAiSuggestions: () => [], escapeHtml: (s) => s, Event: class {}, searchSeq: 0, activeIndex: -1, returnFocusTo: ask,
  }; ctx.window = ctx;
  const headerCode = read('scripts/shell/header.js');
  runInNewContext(headerCode.slice(0, headerCode.indexOf('  (function ()')), ctx);
  const releaseExplorer = ctx.__containDocsFocus([header, explorer, popup]);
  const chatCode = read('components/AiChatWidget.astro');
  runInNewContext(['open', 'close', 'onChatKeydown'].map((name) => sourceFunction(chatCode, name)).join('\n'), ctx);
  ctx.openAiChat = ctx.open;
  ask.focus();
  if (handoff) {
    const searchCode = read('components/SearchModal.astro');
    ctx.releaseSearchFocus = ctx.__containDocsFocus([search]); search.style.display = 'flex'; searchInput.focus();
    const closeSearch = searchCode.replace('window.closeSearchModal = function(returnFocus)', 'function closeSearchModal(returnFocus)');
    runInNewContext(sourceFunction(closeSearch, 'closeSearchModal') + '\n' + sourceFunction(searchCode, 'updateAiSuggestions'), ctx);
    ctx.updateAiSuggestions('question'); activate.call(suggestion);
    assert.equal(search.style.display, 'none'); assert.equal(input.value, 'Example question');
  } else ctx.open();
  assert.equal(popup.inert, false); assert.equal(document.activeElement, input); assert.equal(explorer.inert, false); assert.equal(header.inert, false);
  covered.focus(); assert.notEqual(document.activeElement, covered); assert.equal(main.inert, true);
  const releaseCoveringSearch = ctx.__containDocsFocus([search]);
  let stoleSearchEscape = false;
  ctx.onChatKeydown({ key: 'Escape', preventDefault() {}, stopImmediatePropagation() { stoleSearchEscape = true; } });
  assert.equal(stoleSearchEscape, false); assert.equal(ctx.isOpen, true, 'a covering search keeps ownership of Escape');
  releaseCoveringSearch(); input.focus();
  let stopped = false;
  ctx.onChatKeydown({ key: 'Escape', preventDefault() {}, stopImmediatePropagation() { stopped = true; } });
  assert.equal(stopped, true, 'Escape closes chat without closing the explorer underneath');
  assert.equal(popup.classList.contains('hidden'), true); assert.equal(explorer.inert, false); assert.equal(main.inert, true);
  assert.equal(document.activeElement, ask, 'the header opener is restored after chat closes without replacing the explorer boundary');
  send.focus(); assert.equal(document.activeElement, send); releaseExplorer(); assert.equal(main.inert, false);
  assert.match(chatCode, /addEventListener\('keydown', onChatKeydown, true\)/);
});
test('opening explorer beneath an already open chat keeps chat usable and resumes explorer on close', () => {
  const { document, add } = fixture();
  const header = add(document.body, 'header', { id: 'site-header' }); add(header, 'button');
  const main = add(document.body, 'main'); const opener = add(main, 'button');
  const popup = add(document.body, 'div', { id: 'ai-chat-popup', class: 'hidden' });
  const input = add(popup, 'input');
  const explorer = add(document.body, 'div', { id: 'api-explorer' }); explorer.inert = true;
  const sendTopBtn = add(explorer, 'button'); const closeButton = add(explorer, 'button', { id: 'apx-close' });
  const ctx = { document, Map, Set, URL, location: new URL('https://offline.invalid/docs'), history: { pushState() {} },
    popup, input, explorer, sendTopBtn, isOpen: false, isFullscreen: false, releaseExplorerFocus: null, openerEl: null,
    saveState() {}, applyDefault() {}, setTimeout(cb) { cb(); }, getComputedStyle: () => ({ visibility: 'visible' }),
    loadPlayground: () => true, buildSidebar() {}, highlightSidebarLink() {}, loadHljs() {}, placeUnderHeader() {}, labelControls() {},
  }; ctx.window = ctx;
  const headerCode = read('scripts/shell/header.js');
  runInNewContext(headerCode.slice(0, headerCode.indexOf('  (function ()')), ctx);
  const chatCode = read('components/AiChatWidget.astro');
  runInNewContext(sourceFunction(chatCode, 'open') + '\n' + sourceFunction(chatCode, 'close'), ctx);
  opener.focus(); ctx.open(); assert.equal(document.activeElement, input);
  const explorerCode = read('components/docs/ApiExplorer.astro').replace('window.openApiExplorer = function()', 'function openApiExplorer()');
  runInNewContext(sourceFunction(explorerCode, 'openApiExplorer'), ctx); ctx.openApiExplorer();
  input.focus(); assert.equal(popup.inert, false); assert.equal(document.activeElement, input); assert.equal(main.inert, true);
  assert.equal(explorer.inert, false, 'a chat opened on an ordinary page holds no boundary, so the explorer opened beneath it stays usable');
  ctx.close(); assert.equal(explorer.inert, false); assert.equal(main.inert, true); assert.equal(document.activeElement, closeButton);
  ctx.releaseExplorerFocus(); assert.equal(main.inert, false);
});
for (const docked of [false, true]) test('ordinary ' + (docked ? 'docked' : 'floating') + ' chat preserves browsing, opener return and other Escape listeners', () => {
  const { document, add } = fixture();
  const header = add(document.body, 'header'); const ask = add(header, 'button');
  const sidebar = add(document.body, 'aside'); const nextPage = add(sidebar, 'a', { href: '/docs/observe' });
  const main = add(document.body, 'main'); const articleLink = add(main, 'a', { href: '/docs/get-started' });
  const popup = add(document.body, 'div', { id: 'ai-chat-popup', class: 'hidden' });
  const input = add(popup, 'input');
  document.querySelector = (selector) => selector === 'main' ? main : null;
  const ctx = { document, Map, Set, popup, input, isOpen: false, isSidebar: false, isFullscreen: false,
    saveState() {}, applyDefault() {}, setTimeout(cb) { cb(); }, getComputedStyle: () => ({ visibility: 'visible' }),
    sessionStorage: { setItem() {} }, SIDEBAR_WIDTH: 420, resizeHandle: null, resizeTop: null, resizeLeft: null, sidebarBtn: {},
  }; ctx.window = ctx;
  const headerCode = read('scripts/shell/header.js');
  runInNewContext(headerCode.slice(0, headerCode.indexOf('  (function ()')), ctx);
  const chatCode = read('components/AiChatWidget.astro');
  runInNewContext(['open', 'close', 'enterSidebar', 'exitSidebar', 'onChatKeydown'].map((name) => sourceFunction(chatCode, name)).join('\n'), ctx);
  ask.focus(); ctx.open(); if (docked) ctx.enterSidebar();
  assert.equal(document.activeElement, input);
  for (const region of [header, sidebar, main]) assert.equal(region.inert, false, 'visible documentation remains interactive');
  for (const link of [articleLink, nextPage]) { link.focus(); assert.equal(document.activeElement, link); }
  if (docked) assert.equal(main.style.marginRight, '420px');
  input.focus();
  let stopped = false, prevented = false;
  ctx.onChatKeydown({ key: 'Escape', preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; } });
  assert.equal(ctx.isOpen, false); assert.equal(popup.classList.contains('hidden'), true);
  assert.equal(stopped, false, 'nonmodal chat does not swallow Escape from other controls');
  assert.equal(prevented, false);
  assert.equal(document.activeElement, ask, 'ordinary close restores the actual chat opener');
  if (docked) assert.equal(main.style.marginRight, '');
});
test('nested search consumes one Escape, preserves explorer form state and restores each opener in order', () => {
  const { document, add, listeners } = fixture();
  const header = add(document.body, 'header'); const searchButton = add(header, 'button');
  const main = add(document.body, 'main'); const tryIt = add(main, 'button');
  const explorer = add(document.body, 'div', { id: 'api-explorer', class: 'apx-open' });
  const field = add(explorer, 'input'); field.value = 'entered-value';
  const search = add(document.body, 'div', { id: 'search-modal' }); search.style.display = 'flex';
  const searchInput = add(search, 'input', { id: 'search-input' });
  add(search, 'div', { id: 'search-results' });
  const ctx = { document, Map, Set, URL, location: new URL('https://offline.invalid/docs?explorer=true'),
    history: { pushState() {} }, explorer, openerEl: tryIt, searchSeq: 0, activeIndex: -1, returnFocusTo: searchButton,
    releaseSearchFocus: null, releaseExplorerFocus: null, setTimeout() {}, getComputedStyle: () => ({ visibility: 'visible' }), doSend() {},
  }; ctx.window = ctx;
  const headerCode = read('scripts/shell/header.js');
  runInNewContext(headerCode.slice(0, headerCode.indexOf('  (function ()')), ctx);
  ctx.releaseExplorerFocus = ctx.__containDocsFocus([header, explorer]);
  ctx.releaseSearchFocus = ctx.__containDocsFocus([search]);
  const searchCode = read('components/SearchModal.astro');
  runInNewContext(sourceFunction(searchCode.replace('window.closeSearchModal = function(', 'function closeSearchModal('), 'closeSearchModal'), ctx);
  const searchEscape = searchCode.slice(searchCode.indexOf('if (!window._escListener)')).match(/document.addEventListener\('keydown', function\(e\) \{[\s\S]*?\n      \}\);/)[0];
  runInNewContext(searchEscape, ctx);
  const explorerCode = read('components/docs/ApiExplorer.astro');
  runInNewContext(sourceFunction(explorerCode, 'closeExplorer'), ctx);
  const explorerEscape = explorerCode.slice(explorerCode.indexOf('// Close\n')).match(/document.addEventListener\('keydown', function\(e\) \{[\s\S]*?\n  \}\);/)[0];
  runInNewContext(explorerEscape, ctx);
  function escape() {
    const event = { key: 'Escape', preventDefault() {}, stopImmediatePropagation() { this.stopped = true; } };
    for (const handler of [...listeners.get('keydown')]) { handler(event); if (event.stopped) break; }
  }
  searchInput.focus(); escape();
  assert.equal(search.style.display, 'none'); assert.equal(explorer.classList.contains('apx-open'), true);
  assert.equal(explorer.inert, false); assert.equal(main.inert, true);
  assert.equal(field.value, 'entered-value'); assert.equal(document.activeElement, searchButton);
  field.focus(); assert.equal(document.activeElement, field);
  escape();
  assert.equal(explorer.classList.contains('apx-open'), false); assert.equal(explorer.inert, true);
  assert.equal(main.inert, false); assert.equal(field.value, 'entered-value'); assert.equal(document.activeElement, tryIt);
});
// Run actual accessibility handlers with queued timers, not synchronous timeout stubs.
function chatLayers() {
  const { document, add, listeners } = fixture();
  const header = add(document.body, 'header', { id: 'site-header' });
  const ask = add(header, 'button'); const menu = add(header, 'button', { id: 'mobile-menu-button' });
  const sidebar = add(document.body, 'aside', { id: 'sidebar' });
  const nav = add(sidebar, 'a', { href: '/docs', class: 'sidebar-link' });
  add(document.body, 'div', { id: 'sidebar-overlay' });
  const main = add(document.body, 'main'); const article = add(main, 'a', { href: '/docs' });
  const tryIt = add(main, 'button', { class: 'apg-try-btn' });
  const popup = add(document.body, 'div', { id: 'ai-chat-popup', class: 'hidden' }); const input = add(popup, 'input');
  const explorer = add(document.body, 'div', { id: 'api-explorer' }); explorer.inert = true;
  const sendTopBtn = add(explorer, 'button'); add(explorer, 'button', { id: 'apx-close' });
  const field = add(explorer, 'input'); field.value = 'entered-value';
  const search = add(document.body, 'div', { id: 'search-modal' }); search.style.display = 'none';
  const searchInput = add(search, 'input', { id: 'search-input' }); add(search, 'div', { id: 'search-results' });
  document.documentElement = add(document.body, 'div');
  document.querySelector = (s) => s === 'main' ? main : null;
  document.querySelectorAll = (s) => document.body.querySelectorAll(s);
  let now = 0; const timers = [];
  const ctx = { document, Map, Set, URL, popup, input, explorer, sendTopBtn,
    isOpen: false, isSidebar: false, isFullscreen: false, releaseExplorerFocus: null, openerEl: null,
    releaseDrawerFocus: null, releaseSearchFocus: null, searchSeq: 0, activeIndex: -1, returnFocusTo: ask,
    location: new URL('https://offline.invalid/docs'), history: { pushState() {} }, doSend() {},
    saveState() {}, applyDefault() {}, getComputedStyle: () => ({ visibility: 'visible' }),
    loadPlayground: () => true, buildSidebar() {}, highlightSidebarLink() {}, loadHljs() {}, placeUnderHeader() {}, labelControls() {},
    sessionStorage: { setItem() {} }, SIDEBAR_WIDTH: 420, resizeHandle: null, resizeTop: null, resizeLeft: null, sidebarBtn: {},
    setTimeout(cb, ms = 0) { timers.push({ cb, at: now + ms }); }, ac: { signal: {} },
  }; ctx.window = ctx;
  const h = read('scripts/shell/header.js');
  runInNewContext(h.slice(0, h.indexOf('  (function ()')), ctx);
  runInNewContext(['setDrawerA11y', 'openDrawer', 'closeDrawer'].map((n) => sourceFunction(h, n)).join('\n'), ctx);
  const chat = read('components/AiChatWidget.astro');
  runInNewContext(['open', 'close', 'onChatKeydown', 'enterSidebar', 'exitSidebar'].map((n) => sourceFunction(chat, n)).join('\n'), ctx);
  const ex = read('components/docs/ApiExplorer.astro').replace('window.openApiExplorer = function()', 'function openApiExplorer()');
  runInNewContext(sourceFunction(ex, 'openApiExplorer') + '\n' + sourceFunction(ex, 'closeExplorer'), ctx);
  const bind = (code) => {
    const before = new Set(listeners.get('keydown') || []); runInNewContext(code, ctx);
    return [...listeners.get('keydown')].find((f) => !before.has(f));
  };
  const explorerKey = bind(ex.slice(ex.indexOf('// Close\n')).match(/document.addEventListener\('keydown', function\(e\) \{[\s\S]*?\n  \}\);/)[0]);
  const s = read('components/SearchModal.astro');
  runInNewContext(sourceFunction(s.replace('window.closeSearchModal = function(', 'function closeSearchModal('), 'closeSearchModal'), ctx);
  const searchKey = bind(s.slice(s.indexOf('if (!window._escListener)')).match(/document.addEventListener\('keydown', function\(e\) \{[\s\S]*?\n      \}\);/)[0]);
  const drawerKey = bind(h.slice(h.indexOf('if (overlay) overlay.addEventListener')).match(/document.addEventListener\('keydown', function \(e\) \{[\s\S]*?\n      \}, \{ signal: ac.signal \}\);/)[0]);
  const flush = () => { while (timers.length) { timers.sort((a, b) => a.at - b.at); const timer = timers.shift(); now = timer.at; timer.cb(); } };
  const escape = () => {
    const e = { key: 'Escape', preventDefault() {}, stopImmediatePropagation() { this.stopped = true; } };
    for (const handler of [ctx.onChatKeydown, searchKey, explorerKey, drawerKey]) { handler(e); if (e.stopped) break; }
    flush();
  };
  const openChat = (docked = false) => { ask.focus(); ctx.open(); flush(); if (docked) ctx.enterSidebar(); };
  const openExplorer = () => { tryIt.focus(); ctx.openApiExplorer(); flush(); };
  return { ctx, document, header, main, popup, input, explorer, field, article, ask, tryIt, menu, nav, search, searchInput, openChat, openExplorer, escape, flush };
}
for (const docked of [false, true]) {
  for (const at of ['article', 'chat', 'body']) test(`delayed ordinary chat close preserves ${at} focus, docked=${docked}`, () => {
    const t = chatLayers(); t.openChat(docked);
    (at === 'article' ? t.article : at === 'chat' ? t.input : t.document.body).focus();
    t.escape();
    assert.equal(t.ctx.isOpen, false);
    assert.equal(t.document.activeElement, at === 'article' ? t.article : t.ask);
    assert.equal(t.main.inert, false); assert.equal(t.header.inert, false);
  });
  for (const chatFirst of [false, true]) for (const target of ['chat', 'explorer']) {
    test(`independent Escape in ${target}, chatFirst=${chatFirst}, docked=${docked}`, () => {
      const t = chatLayers();
      if (chatFirst) { t.openChat(docked); t.openExplorer(); } else { t.openExplorer(); t.openChat(docked); }
      assert.equal(t.explorer.inert, false); assert.equal(t.header.inert, false); assert.equal(t.popup.inert, false);
      assert.equal(t.main.inert, true); assert.equal(t.ctx.__docsFocusDepth(), 1);
      (target === 'chat' ? t.input : t.field).focus(); t.escape();
      assert.equal(t.field.value, 'entered-value');
      if (target === 'chat') {
        assert.equal(t.ctx.isOpen, false); assert.equal(t.explorer.classList.contains('apx-open'), true);
        assert.equal(t.document.activeElement, t.ask); assert.equal(t.explorer.inert, false);
        t.field.focus(); t.escape(); assert.equal(t.document.activeElement, t.tryIt);
      } else {
        assert.equal(t.ctx.isOpen, true); assert.equal(t.explorer.classList.contains('apx-open'), false);
        assert.equal(t.document.activeElement, t.tryIt);
        t.escape(); assert.equal(t.ctx.isOpen, false); assert.equal(t.document.activeElement, t.tryIt);
      }
      assert.equal(t.main.inert, false);
    });
  }
}
test('a delayed chat close cannot override explorer opener return or a later article focus', () => {
  const t = chatLayers(); t.openChat(); t.openExplorer(); t.field.focus();
  t.ctx.close(); t.ctx.closeExplorer(); t.flush(); assert.equal(t.document.activeElement, t.tryIt);
  t.openChat(); t.ctx.close(); t.article.focus(); t.flush(); assert.equal(t.document.activeElement, t.article);
});
for (const covering of ['search', 'drawer']) test(`${covering} over explorer and chat owns Escape and restores its opener`, () => {
  const t = chatLayers(); t.openExplorer(); t.openChat();
  if (covering === 'search') {
    t.ctx.releaseSearchFocus = t.ctx.__containDocsFocus([t.search]); t.search.style.display = 'flex'; t.searchInput.focus();
  } else { t.menu.focus(); t.ctx.openDrawer(); assert.equal(t.document.activeElement, t.nav); }
  assert.equal(t.popup.inert, true); assert.equal(t.explorer.inert, true); t.escape();
  assert.equal(t.ctx.isOpen, true); assert.equal(t.explorer.classList.contains('apx-open'), true);
  assert.equal(t.explorer.inert, false); assert.equal(t.popup.inert, false); assert.equal(t.main.inert, true);
  assert.equal(t.field.value, 'entered-value'); assert.equal(t.document.activeElement, covering === 'search' ? t.ask : t.menu);
  t.input.focus(); t.escape(); assert.equal(t.ctx.isOpen, false); assert.equal(t.explorer.classList.contains('apx-open'), true);
});
test('path errors focus first missing field and clear only their own descriptions', () => {
  const { document, add } = fixture();
  const pathFields = add(document.body, 'div');
  const param = add(pathFields, 'div', { class: 'apx-param' });
  const first = add(param, 'input', { class: 'apx-path-input', 'data-key': 'dataset_id', 'aria-describedby': 'existing-help' });
  const secondParam = add(pathFields, 'div', { class: 'apx-param' });
  const second = add(secondParam, 'input', { class: 'apx-path-input', 'data-key': 'row_id' });
  const requestStatus = add(document.body, 'div');
  const code = read('components/docs/ApiExplorer.astro');
  const ctx = { document, pathFields, bodyFields: null, requestStatus, validateInput() {} };
  runInNewContext(sourceFunction(code, 'clearPathError') + '\n' + sourceFunction(code, 'validateBeforeSend'), ctx);
  assert.equal(ctx.validateBeforeSend(), false);
  assert.equal(document.activeElement, first);
  assert.equal(first.getAttribute('aria-invalid'), 'true');
  assert.equal(first.getAttribute('aria-describedby'), 'existing-help apx-path-error-0');
  assert.equal(requestStatus.textContent, 'Enter dataset_id before sending.');
  first.value = 'dataset-1'; ctx.clearPathError(first);
  assert.equal(first.getAttribute('aria-describedby'), 'existing-help');
  assert.equal(first.getAttribute('aria-invalid'), null);
  assert.equal(document.getElementById('apx-path-error-0'), null);
  assert.equal(ctx.validateBeforeSend(), false); assert.equal(document.activeElement, second);
  second.value = 'row-1'; assert.equal(ctx.validateBeforeSend(), true);
  assert.equal(document.querySelectorAll?.('.apx-path-error')?.length || pathFields.querySelectorAll('.apx-path-error').length, 0);
});
test('reference loading and failures reflect user requests; idle failure stays silent and retry remains', async () => {
  const { document, add } = fixture();
  const header = add(document.body, 'header', { id: 'site-header' });
  const searchButton = add(header, 'button');
  const article = add(document.body, 'article');
  const landing = add(article, 'button');
  const attempts = [];
  const ctx = {
    document, console: { error() {} },
    fetch() { return new Promise((resolve, reject) => attempts.push({ resolve, reject })); },
    replay() {}, adopt() {},
  };
  const code = read('scripts/reference-ui.js');
  runInNewContext("let widgets = null, loaded = false, pending = null, pendingFrom = null; const WIDGETS_URL = '/fixture';\n" +
    ['widgetFeedback', 'loadWidgets', 'request'].map((n) => sourceFunction(code, n)).join('\n'), ctx);
  const idle = ctx.loadWidgets(); attempts[0].reject(new Error('offline')); await idle;
  assert.equal(document.getElementById('ref-widget-status'), null);
  ctx.request('search', searchButton);
  assert.equal(searchButton.getAttribute('aria-busy'), 'true');
  assert.equal(document.getElementById('ref-widget-status').textContent, 'Loading search…');
  attempts[1].reject(new Error('offline')); await ctx.loadWidgets();
  assert.equal(searchButton.getAttribute('aria-busy'), 'false');
  assert.equal(document.getElementById('ref-widget-status').textContent, 'Search could not load. Select Search again to retry.');
  ctx.request('ai', landing);
  const status = document.getElementById('ref-widget-status');
  assert.equal(status.parentElement, article);
  assert.equal(status.textContent, 'Loading assistant…');
  attempts[2].reject(new Error('offline')); await ctx.loadWidgets();
  assert.equal(status.textContent, 'Assistant could not load. Select Ask AI again to retry.');
  assert.equal(landing.getAttribute('aria-busy'), 'false');
});
test('request error announcement clears busy without announcing the JSON body', () => {
  const { document, add } = fixture();
  const responseRegion = add(document.body, 'div');
  responseRegion.setAttribute('aria-busy', 'true');
  const requestStatus = add(document.body, 'div');
  const respStatus = { textContent: '200', style: {} };
  const respTime = { textContent: 'OK (10ms)', style: {} };
  const code = read('components/docs/ApiExplorer.astro');
  const ctx = { responseRegion, requestStatus, respStatus, respTime, responseCode: null, respEmpty: null };
  runInNewContext(sourceFunction(code, 'finishResponseStatus') + '\n' + sourceFunction(code, 'showRespError'), ctx);
  ctx.finishResponseStatus();
  assert.equal(requestStatus.textContent, '200 OK (10ms)');
  assert.equal(responseRegion.getAttribute('aria-busy'), 'false');
  responseRegion.setAttribute('aria-busy', 'true');
  ctx.showRespError('Error', '10ms', 'Network error: offline\n\nExisting help');
  assert.equal(responseRegion.getAttribute('aria-busy'), 'false');
  assert.equal(requestStatus.textContent, 'Error: Network error: offline');
});
