/**
 * Client behaviour of every /reference page, bundled once by Astro (one cached
 * module instead of script text inlined into ~23k pages):
 *
 * 1. Delegated handlers: copy buttons, Copy as Markdown, Ask AI, example tabs.
 * 2. The JS-only header widgets. The lite header (Header.astro `lite`) leaves out
 *    the search modal, the AI chat widget and the lifecycle menu panel; this
 *    loads them from /reference/-/widgets (the same components, rendered once)
 *    when the browser is idle, or at once when the reader asks for search or
 *    Ask AI first. A request made before they arrive is replayed after.
 * 3. The '?from=' notice of the interface switch, opening a '#member' inside a
 *    closed disclosure, the TOC scroll-spy and its "Show all N", and the
 *    page-actions menu.
 *
 * Reference pages do not use the client router (BaseLayout `clientRouter`), so
 * this runs once per page load.
 */

const WIDGETS_URL = '/reference/-/widgets/';

// ── 2. Header widgets ────────────────────────────────────────────────────────

const OPENER = { search: 'openSearchModal', ai: 'openAiChat' };
const ready = (what) => typeof window[OPENER[what]] === 'function';

let widgets = null; // Promise once loading starts
let loaded = false;
let pending = null; // 'search' | 'ai': what the reader asked for before they arrived
let pendingFrom = null; // the button the reader pressed for it, which gets focus back on close

function widgetFeedback(what, state, from = pendingFrom) {
  let status = document.getElementById('ref-widget-status');
  if (!status) {
    status = document.createElement('div');
    status.id = 'ref-widget-status';
    status.className = 'ref-widget-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    document.body.appendChild(status);
  }
  if (state === 'pending') {
    const inline = from && !from.closest('#site-header');
    status.classList.toggle('ref-widget-status-inline', !!inline);
    if (inline) from.insertAdjacentElement('afterend', status);
    else document.body.appendChild(status);
  }
  if (from) from.setAttribute('aria-busy', state === 'pending' ? 'true' : 'false');
  status.textContent = state === 'pending'
    ? (what === 'search' ? 'Loading search…' : 'Loading assistant…')
    : state === 'error'
      ? (what === 'search' ? 'Search could not load. Select Search again to retry.' : 'Assistant could not load. Select Ask AI again to retry.')
      : '';
}

function adopt(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // Stylesheets the page lacks (normally none: the widgets' CSS sits in the
  // site's shared chunk, which every reference page links).
  const haveStyles = new Set([...document.querySelectorAll('style')].map((el) => el.textContent));
  for (const el of doc.head.querySelectorAll('link[rel="stylesheet"], style')) {
    const href = el.getAttribute('href');
    if (href ? document.head.querySelector(`link[rel="stylesheet"][href="${CSS.escape(href)}"]`) : haveStyles.has(el.textContent)) continue;
    document.head.appendChild(document.importNode(el, true));
  }
  // The lifecycle menu panel: Header's script already holds the (empty) element.
  const panel = document.getElementById('product-menu-panel');
  const source = doc.querySelector('[data-ref-menu] #product-menu-panel');
  if (panel && source && !panel.firstElementChild) panel.innerHTML = source.innerHTML;
  // Search modal and chat widget, then their scripts in document order. Scripts
  // from DOMParser never run, so each one is re-created.
  const box = doc.querySelector('[data-ref-widgets]');
  if (!box) throw new Error('widgets fragment has no [data-ref-widgets]');
  const nodes = [...box.childNodes].map((n) => document.importNode(n, true));
  document.body.append(...nodes);
  for (const node of nodes) {
    const scripts = node.nodeType === 1 ? (node.tagName === 'SCRIPT' ? [node] : [...node.querySelectorAll('script')]) : [];
    for (const old of scripts) {
      const s = document.createElement('script');
      for (const a of old.attributes) s.setAttribute(a.name, a.value);
      s.textContent = old.textContent;
      old.replaceWith(s);
    }
  }
}

function loadWidgets() {
  if (!widgets) {
    widgets = fetch(WIDGETS_URL, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${WIDGETS_URL}: ${r.status}`))))
      .then(adopt)
      .then(() => { loaded = true; replay(); }, (err) => {
        widgets = null; // let a later request try again
        if (pending) widgetFeedback(pending, 'error');
        pending = null;
        pendingFrom = null;
        console.error('reference: could not load the search and chat widgets', err);
      });
  }
  return widgets;
}

/** Call window[name]() once it exists (the chat widget sets up on idle). */
function whenDefined(name, tries = 100) {
  if (typeof window[name] === 'function') window[name]();
  else if (tries > 0) setTimeout(() => whenDefined(name, tries - 1), 50);
}

function replay() {
  const p = pending;
  if (p) widgetFeedback(p, 'loaded');
  pending = null;
  // Safari does not focus a button on click, and the search modal (which records the control the
  // pointer pressed, to give focus back to it) was not on the page yet: hand it the button now.
  if (pendingFrom && document.contains(pendingFrom)) window.__fagiLastPress = { el: pendingFrom, t: Date.now() };
  pendingFrom = null;
  if (p === 'search' && window.__refSearchOpts) {
    const opts = window.__refSearchOpts;
    window.__refSearchOpts = null;
    const call = (tries) => (typeof window.openSearchModal === 'function' ? window.openSearchModal(opts) : tries > 0 && setTimeout(() => call(tries - 1), 50));
    call(100);
  } else if (p) whenDefined(OPENER[p]);
}

function request(what, from = null) {
  if (pendingFrom && pendingFrom !== from) pendingFrom.setAttribute('aria-busy', 'false');
  pending = what;
  pendingFrom = from;
  if (loaded) replay();
  else { widgetFeedback(what, 'pending'); loadWidgets(); }
}

if (document.body) widgetFeedback('search', 'loaded', null);

// Until a widget is set up, Header's own handlers find no opener and do
// nothing, so these catch the same gestures; after that they stand aside.
document.addEventListener('click', (e) => {
  const t = e.target.closest ? e.target.closest('#search-button, #mobile-search-btn, #ask-ai-button, #mobile-ask-ai-btn') : null;
  if (!t) return;
  const what = t.id.includes('search') ? 'search' : 'ai';
  if (!ready(what)) request(what, t);
});
document.addEventListener('keydown', (e) => {
  if (ready('search')) return;
  const k = e.key;
  const el = document.activeElement;
  const typing = el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  if (((e.metaKey || e.ctrlKey) && (k === 'k' || k === 'K')) || (k === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing)) {
    e.preventDefault();
    request('search');
  }
});
// Prefetch while the reader reads, so the menu panel and ⌘K are instant.
(window.requestIdleCallback || ((cb) => setTimeout(cb, 300)))(() => loadWidgets(), { timeout: 3000 });

// ── 3. The ?from= notice, opening #member, TOC scroll-spy ──────────────────

const LANG = { typescript: 'TypeScript', python: 'Python', cli: 'CLI', rest: 'REST', mcp: 'MCP' };
const pageLang = (location.pathname.split('/')[2] || '');

function openSearch(opts, from = document.activeElement) {
  const go = () => window.openSearchModal(opts);
  if (ready('search')) go();
  else { window.__refSearchOpts = opts; request('search', from); }
}
// The interface switch landed here without an exact counterpart: say so, offer a search.
(function fromNotice() {
  const from = new URLSearchParams(location.search).get('from');
  const box = document.querySelector('[data-ref-from]');
  if (!from || !box) return;
  const name = from.split('/').pop().split('#')[0];
  const here = document.querySelector('h1')?.textContent?.trim() || '';
  const lang = LANG[pageLang] || 'this interface';
  box.textContent = '';
  box.append(`No ${lang} version of `);
  const code = document.createElement('code'); code.textContent = name; box.append(code);
  box.append(here ? `. Showing ${here}. ` : '. ');
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ref-link-btn'; b.textContent = `Search ${lang} for "${name}"`;
  b.addEventListener('click', () => openSearch({ query: name, scope: 'reference', lang: LANG[pageLang] || '' }));
  box.append(b);
  box.hidden = false;
})();

// A '#member' inside a closed <details> (inherited, protected, folded methods, a long property
// table): open it. Section ids carry 'sec-' (a member may be named description or signature), so an
// old '#parameters' link lands on '#sec-parameters'.
function openTarget() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return;
  let el = document.getElementById(id);
  if (!el && !id.startsWith('sec-')) {
    el = document.getElementById(`sec-${id}`);
    if (el) history.replaceState(null, '', `#sec-${id}`);
  }
  if (!el) return;
  let d = el.closest('details');
  while (d) { d.open = true; d = d.parentElement?.closest('details'); }
  el.scrollIntoView({ block: 'start' });
}
window.addEventListener('hashchange', openTarget);
if (location.hash) requestAnimationFrame(openTarget);

// Scroll-spy: mark the TOC entry of the section in view.
(function spy() {
  const toc = document.querySelector('.ref-toc [data-toc]');
  if (!toc || !('IntersectionObserver' in window)) return;
  const links = new Map([...toc.querySelectorAll('a[href^="#"]')].map((a) => [decodeURIComponent(a.getAttribute('href').slice(1)), a]));
  let current = null;
  // Keep the active entry inside the rail's own scroll box (the window never moves for it).
  const rail = toc.closest('.ref-rail-inner');
  const reveal = (a) => {
    if (!rail || a.offsetParent === null) return;
    const box = rail.getBoundingClientRect();
    const r = a.getBoundingClientRect();
    if (r.top < box.top + 8 || r.bottom > box.bottom - 8) rail.scrollTop += r.top - box.top - box.height / 3;
  };
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const a = links.get(en.target.id);
      if (!a) continue;
      if (current) current.classList.remove('is-active');
      a.classList.add('is-active');
      current = a;
      reveal(a);
    }
  }, { rootMargin: '-15% 0px -75% 0px' });
  for (const id of links.keys()) { const el = document.getElementById(id); if (el) io.observe(el); }
})();

// "Show all N" in the On this page rail: the TOC holds every member, and those
// past the first 60 are hidden, their glyph letter in data-g, until this reveals
// them (spec 3.4).
function showAllMembers(button) {
  const toc = button.closest('.ref-toc');
  if (!toc) return 0;
  const more = toc.querySelectorAll('li[hidden]');
  for (const li of more) {
    const g = li.getAttribute('data-g');
    const a = li.querySelector('a');
    if (g && a) {
      const span = document.createElement('span');
      span.className = 'ref-glyph';
      span.setAttribute('data-g', g);
      span.setAttribute('aria-hidden', 'true');
      span.textContent = g;
      a.prepend(span);
    }
    li.hidden = false;
  }
  button.setAttribute('aria-expanded', 'true');
  const row = button.closest('li');
  if (row) row.hidden = true; // nothing left to show: the button goes
  const first = more[0] && more[0].querySelector('a');
  if (first) first.focus();
  return more.length;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest ? e.target.closest('[data-toc-all]') : null;
  if (b) showAllMembers(b);
});

// Close an open actions menu on an outside click or Escape.
document.addEventListener('click', (e) => {
  for (const d of document.querySelectorAll('details.ref-menu[open]')) if (!d.contains(e.target)) d.open = false;
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const d of document.querySelectorAll('details.ref-menu[open]')) { d.open = false; d.querySelector('summary')?.focus(); }
});

// ── 1. Delegated handlers ───────────────────────────────────────────────────

function flash(btn, text) {
  const old = btn.getAttribute('data-label') || btn.textContent;
  btn.setAttribute('data-label', old);
  btn.textContent = text;
  setTimeout(() => { btn.textContent = old; }, 1500);
}
function copy(text, btn) {
  const done = () => flash(btn, 'Copied');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => flash(btn, 'Press Ctrl+C'));
  else flash(btn, 'Press Ctrl+C');
}
document.addEventListener('click', (e) => {
  const t = e.target.closest ? e.target.closest('button') : null;
  if (!t) return;
  if (t.hasAttribute('data-copy')) {
    const pre = t.parentElement.querySelector('pre');
    if (pre) copy(pre.textContent.replace(/\n+$/, ''), t);
  } else if (t.hasAttribute('data-copy-text')) {
    copy(t.getAttribute('data-copy-text'), t);
  } else if (t.hasAttribute('data-copy-md')) {
    fetch(t.getAttribute('data-copy-md')).then((r) => r.text()).then((x) => copy(x, t), () => flash(t, 'Failed'));
  } else if (t.hasAttribute('data-copy-link')) {
    copy(new URL(t.getAttribute('data-copy-link'), location.href).href, t);
  } else if (t.hasAttribute('data-ref-search')) {
    openSearch({ scope: 'reference', lang: LANG[pageLang] || '' }, t);
  } else if (t.hasAttribute('data-ask-ai')) {
    if (ready('ai')) window.openAiChat();
    else request('ai', t);
  } else if (t.getAttribute('role') === 'tab') {
    const list = t.parentElement;
    const root = list.parentElement;
    list.querySelectorAll('[role=tab]').forEach((b) => {
      const on = b === t;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      const p = root.querySelector('#' + b.getAttribute('aria-controls'));
      if (p) p.hidden = !on;
    });
  }
});
document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (!t || !t.getAttribute || t.getAttribute('role') !== 'tab' || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
  const tabs = Array.prototype.slice.call(t.parentElement.querySelectorAll('[role=tab]'));
  const n = tabs[(tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
  n.focus();
  n.click();
});

// A table that scrolls sideways must be reachable from the keyboard (WCAG 2.1.1). Only wraps that
// actually overflow become a focusable, labelled region, so narrow tables add no extra tab stops.
function syncScrollableTables() {
  document.querySelectorAll('.ref-table-wrap').forEach((w) => {
    const scrolls = w.clientWidth > 0 && w.scrollWidth > w.clientWidth + 1;
    if (scrolls) {
      const t = w.querySelector('table');
      const cap = t && t.querySelector('caption');
      const name = (t && t.getAttribute('aria-label')) || (cap && cap.textContent.trim()) || 'Table';
      w.setAttribute('tabindex', '0');
      w.setAttribute('role', 'region');
      w.setAttribute('aria-label', name + ' (scrolls sideways)');
    } else if (w.getAttribute('role') === 'region') {
      w.removeAttribute('tabindex');
      w.removeAttribute('role');
      w.removeAttribute('aria-label');
    }
  });
}
let tableSyncTimer = 0;
const scheduleTableSync = () => { clearTimeout(tableSyncTimer); tableSyncTimer = setTimeout(syncScrollableTables, 100); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncScrollableTables);
else syncScrollableTables();
window.addEventListener('resize', scheduleTableSync);
document.addEventListener('click', (e) => { if (e.target && e.target.getAttribute && e.target.getAttribute('role') === 'tab') scheduleTableSync(); });
