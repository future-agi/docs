import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { closeMenu, copyFeedback, initCast, initCopy, orderCards } from './client.mjs';

class Element {
  constructor(text = '') { this.textContent = text; this.dataset = {}; this.style = {}; this.attrs = {}; this.events = {}; this.children = []; this.hidden = false; }
  setAttribute(k, v) { this.attrs[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, fn) { this.events[k] = fn; }
  querySelector() { return null; }
  focus() { document.activeElement = this; }
  select() { this.focus(); }
  remove() { this.removed = true; }
  append(node) { this.children = this.children.filter((n) => n !== node); this.children.push(node); }
}
function environment(t, { clipboard = async () => {}, fallback = false } = {}) {
  const timers = [];
  const live = new Element(); const body = new Element(); const active = new Element();
  const document = { body, activeElement: active, getElementById: () => live, createElement: () => new Element(), execCommand: () => fallback, querySelector: () => null };
  for (const [name, value] of Object.entries({ document, navigator: { clipboard: clipboard && { writeText: clipboard } }, matchMedia: () => ({ matches: true }), setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; } })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; });
  }
  return { document, live, active, timers, flush: (ms) => timers.filter((x) => x.ms === ms).forEach((x) => x.fn()) };
}

test('submit-page copy initialization binds commands once and announces successful copy', async (t) => {
  const texts = []; const e = environment(t, { clipboard: async (text) => texts.push(text) });
  const source = readFileSync(new URL('../../pages/hub/submit.astro', import.meta.url), 'utf8');
  assert.match(source, /<script>[\s\S]*import \{ initCopy \}[\s\S]*initCopy\(\)/);
  const button = new Element('Copy'); button.dataset.copy = "omega hub login --registry 'https://registry.example/v1'";
  const root = { querySelectorAll: () => [button] };
  initCopy(root); const listener = button.events.click; initCopy(root); assert.equal(button.events.click, listener);
  await button.events.click();
  assert.deepEqual(texts, [button.dataset.copy]); assert.equal(button.textContent, 'Copied');
  e.flush(50); assert.equal(e.live.textContent, 'Copied to the clipboard');
  e.flush(1600); assert.equal(button.textContent, 'Copy');
});

test('rejected or unavailable clipboard plus failed fallback never reports success and restores focus', async (t) => {
  const e = environment(t, { clipboard: null, fallback: false });
  const button = new Element('Copy');
  assert.equal(await copyFeedback(button, 'exact text'), false);
  assert.equal(button.textContent, 'Copy'); assert.equal(button.attrs['data-copied'], undefined);
  assert.equal(document.activeElement, e.active);
  e.flush(50); assert.equal(e.live.textContent, 'Copy failed. Select the text and copy it manually.');
  navigator.clipboard = { writeText: async () => { throw new Error('denied'); } };
  assert.equal(await copyFeedback(button, 'exact text'), false);
});

test('successful fallback copies and preserves focus; file text remains byte-for-byte', async (t) => {
  const e = environment(t, { clipboard: async () => { throw new Error('denied'); }, fallback: true });
  const button = new Element('Copy file'); button.dataset.copy = '#file';
  document.querySelector = () => new Element('  source\n');
  initCopy({ querySelectorAll: () => [button] });
  await button.events.click();
  assert.equal(document.body.children[0].value, '  source\n');
  assert.equal(document.body.children[0].removed, true);
  assert.equal(document.activeElement, e.active); assert.equal(button.textContent, 'Copied');
});

test('cast copy uses the same verified feedback and dynamic play label is not a toggle', async (t) => {
  const e = environment(t, { clipboard: async () => { throw new Error('denied'); } });
  const controls = Object.fromEntries(['screen', 'play', 'speed', 'skip', 'restart', 'copytext', 'cast-text'].map((name) => [name, new Element()]));
  controls.copytext.textContent = 'Copy text';
  controls['cast-text'].textContent = JSON.stringify('{"version":2,"width":80,"height":24}\n[0,"o","hello\\n"]\n');
  initCast({ querySelector: (selector) => controls[selector.slice(6, -1)] });
  assert.equal(controls.play.textContent, 'Replay'); assert.equal(controls.play.attrs['aria-pressed'], undefined);
  await controls.copytext.events.click(); e.flush(50);
  assert.equal(controls.copytext.textContent, 'Copy text'); assert.match(e.live.textContent, /^Copy failed/);
  navigator.clipboard = { writeText: async () => {} };
  await controls.copytext.events.click(); assert.equal(controls.copytext.textContent, 'Copied');
});

test('sorting moves original DOM nodes and hidden state, without CSS order or focus changes', (t) => {
  const e = environment(t); const grid = new Element();
  const cards = new Map(['aa', 'bb', 'cc'].map((ref) => [ref, new Element(ref)]));
  cards.forEach((card) => grid.append(card));
  orderCards(grid, cards, [{ ref: 'cc' }, { ref: 'aa' }]);
  assert.deepEqual(grid.children.filter((c) => !c.hidden).map((c) => c.textContent), ['cc', 'aa']);
  assert.equal(grid.children[1], cards.get('cc')); assert.equal(cards.get('bb').hidden, true);
  assert.equal(document.activeElement, e.active);
  assert.ok(grid.children.every((c) => c.style.order === undefined));
});

test('closing a menu returns contained focus but does not steal focus from outside', (t) => {
  environment(t); const summary = new Element(); const item = new Element();
  const menu = { open: true, contains: (el) => el === item, querySelector: () => summary };
  item.focus(); closeMenu(menu); assert.equal(document.activeElement, summary); assert.equal(menu.open, false);
  const outside = new Element(); outside.focus(); menu.open = true; closeMenu(menu); assert.equal(document.activeElement, outside);
});
