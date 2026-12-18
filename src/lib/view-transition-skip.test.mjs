// Astro's router starts a native view transition on each client-side navigation but never handles that
// transition's `ready` promise, so a browser-skipped animation ("Viewport size changed", "Document hidden", or a
// newer navigation) surfaced as an unhandled InvalidStateError although the page swap completed. BaseLayout's
// inline script handles exactly those skips; any other rejection is rethrown so it is still reported. Runs the
// real inline script against a fake document: no Astro build, no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const layout = readFileSync(new URL('../layouts/BaseLayout.astro', import.meta.url), 'utf8');

function scriptContaining(source, marker) {
  for (const m of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    if (m[1].includes(marker)) return m[1];
  }
  assert.fail('no <script> contains ' + marker);
}

const domException = (name, message) => Object.assign(new Error(message), { name });
const SKIPS = [
  domException('InvalidStateError', 'Transition was aborted because of invalid state. Viewport size changed'),
  domException('InvalidStateError', 'Transition was aborted because of invalid state. Document hidden'),
  domException('AbortError', 'Transition was skipped'),
];

/** Runs the layout's script and returns its astro:before-swap listener. */
function beforeSwapListener() {
  const listeners = {};
  const document = { addEventListener(type, fn) { (listeners[type] ||= []).push(fn); } };
  new Script(scriptContaining(layout, 'astro:before-swap')).runInNewContext({ document });
  assert.equal((listeners['astro:before-swap'] || []).length, 1, 'one before-swap listener');
  return listeners['astro:before-swap'][0];
}

/** The rejection handler the listener attaches to a transition's `ready`. */
function readyHandler() {
  let handler;
  beforeSwapListener()({ viewTransition: { ready: { catch(fn) { handler = fn; return this; } } } });
  assert.equal(typeof handler, 'function', 'the listener handles the transition\'s ready promise');
  return handler;
}

async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
}

test('a transition the browser skipped leaves no unhandled rejection', async () => {
  const seen = [];
  const onRejection = (r) => seen.push(r);
  process.on('unhandledRejection', onRejection);
  try {
    const listener = beforeSwapListener();
    for (const reason of SKIPS) listener({ viewTransition: { ready: Promise.reject(reason) } });
    await settle();
  } finally {
    process.off('unhandledRejection', onRejection);
  }
  assert.deepEqual(seen, []);
});

test('only the named skips are handled; any other rejection is rethrown unchanged', () => {
  const handle = readyHandler();
  for (const reason of SKIPS) assert.doesNotThrow(() => handle(reason), reason.message);
  for (const other of [
    domException('InvalidStateError', 'Unexpected duplicate view-transition-name: header'),
    domException('InvalidStateError', 'Transition was aborted because of invalid state. Something else'),
    new TypeError('boom'),
  ]) {
    assert.throws(() => handle(other), (thrown) => thrown === other, other.message);
  }
});

test('a before-swap event without a native transition is ignored', () => {
  const listener = beforeSwapListener();
  assert.doesNotThrow(() => listener({}));
  assert.doesNotThrow(() => listener({ viewTransition: {} }));
  assert.doesNotThrow(() => listener(undefined));
});
