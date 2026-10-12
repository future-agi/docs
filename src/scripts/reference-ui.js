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
 * 3. Large packages' sidebar module lists, from /reference/-/nav/*.json (see
 *    INLINE_MODULES in src/lib/reference/sidebar.mjs). Without JS the sidebar
 *    keeps the current module and the "All N modules" link.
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
        pending = null;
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
  pending = null;
  if (p) whenDefined(OPENER[p]);
}

function request(what) {
  pending = what;
  if (loaded) replay();
  else loadWidgets();
}

// Until a widget is set up, Header's own handlers find no opener and do
// nothing, so these catch the same gestures; after that they stand aside.
document.addEventListener('click', (e) => {
  const t = e.target.closest ? e.target.closest('#search-button, #mobile-search-btn, #ask-ai-button, #mobile-ask-ai-btn') : null;
  if (!t) return;
  const what = t.id.includes('search') ? 'search' : 'ai';
  if (!ready(what)) request(what);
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

// ── 3. Large packages' module lists ─────────────────────────────────────────

const here = location.pathname.replace(/\/+$/, '') || '/';
for (const ul of document.querySelectorAll('#sidebar ul[data-ref-modules]')) {
  fetch(ul.getAttribute('data-ref-modules'), { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then(({ html }) => {
      const focused = ul.contains(document.activeElement);
      ul.innerHTML = html;
      for (const a of ul.querySelectorAll('a.sidebar-link')) {
        if (a.getAttribute('href') !== here) continue;
        a.classList.add('is-current');
        a.setAttribute('aria-current', 'page');
        if (focused) a.focus();
      }
    })
    .catch(() => {}); // keep the current module and the "All N modules" link
}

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
  } else if (t.hasAttribute('data-ask-ai')) {
    if (ready('ai')) window.openAiChat();
    else request('ai');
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
