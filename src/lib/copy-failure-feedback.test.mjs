// Copy controls that write to the clipboard must report a refused or missing clipboard to the reader instead of
// doing nothing and leaving an unhandled promise rejection behind (production saw "Document is not focused" and
// "Write permission denied" from these buttons). Each component's own script runs here against a minimal
// fake DOM: no Astro build, no browser, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function scriptContaining(source, marker) {
  for (const m of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    if (m[1].includes(marker)) return m[1];
  }
  assert.fail('no <script> contains ' + marker);
}

function functionSource(source, name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  assert.fail('Unterminated ' + name);
}

function element(props = {}) {
  const handlers = {};
  const attrs = {};
  const classes = new Set();
  const { textContent, innerHTML, title, ...rest } = props;
  // Like the DOM: setting textContent replaces the markup, and reading it drops the tags.
  let html = innerHTML ?? '';
  const node = {
    dataset: {},
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) {
          classes.add(c);
        } else {
          classes.delete(c);
        }
      },
      contains: (c) => classes.has(c),
    },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    click() { for (const fn of handlers.click || []) fn({ stopPropagation() {}, target: null }); },
    querySelector: () => null,
    querySelectorAll: () => [],
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    hasAttribute: (k) => k in attrs,
    removeAttribute(k) { delete attrs[k]; },
    appendChild(child) { (node.children ||= []).push(child); return child; },
    contains: () => false,
    closest: () => null,
    ...rest,
  };
  Object.defineProperty(node, 'innerHTML', { get: () => html, set: (v) => { html = String(v); } });
  Object.defineProperty(node, 'textContent', { get: () => html.replace(/<[^>]*>/g, ''), set: (v) => { html = String(v).replace(/</g, '&lt;'); } });
  if (textContent !== undefined) node.textContent = textContent;
  if (title !== undefined) attrs.title = title;
  return node;
}

/** setTimeout/clearTimeout that queue callbacks until the test runs them. */
function fakeTimers() {
  const pending = new Map();
  let next = 1;
  return {
    setTimeout: (fn) => { const id = next++; pending.set(id, fn); return id; },
    clearTimeout: (id) => { pending.delete(id); },
    get count() { return pending.size; },
    runAll() { const fns = [...pending.values()]; pending.clear(); for (const fn of fns) fn(); },
  };
}

const clipboards = {
  refused: () => ({ clipboard: { writeText: () => Promise.reject(Object.assign(new Error('Document is not focused.'), { name: 'NotAllowedError' })) } }),
  missing: () => ({}),
  granted: () => ({ clipboard: { writeText: () => Promise.resolve() } }),
};

async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
}

async function withoutUnhandledRejections(work) {
  const seen = [];
  const onRejection = (reason) => seen.push(reason);
  process.on('unhandledRejection', onRejection);
  try {
    await work();
    await settle();
  } finally {
    process.off('unhandledRejection', onRejection);
  }
  assert.deepEqual(seen, [], 'a copy failure must not leave an unhandled rejection');
}

test('Copy page reports a refused or missing clipboard and resets its label', async () => {
  const body = scriptContaining(read('components/CopyPageDropdown.astro'), 'copy-page-btn');
  for (const [kind, expected] of [['refused', 'Could not copy'], ['missing', 'Could not copy'], ['granted', 'Copied!']]) {
    await withoutUnhandledRejections(async () => {
      const timers = fakeTimers();
      const label = element({ textContent: 'Copy page' });
      const copyBtn = element();
      const ids = {
        'copy-page-dropdown-wrapper': element(),
        'copy-page-btn': copyBtn,
        'copy-page-chevron': element(),
        'copy-page-menu': element(),
        'copy-page-menu-copy': element(),
        'copy-page-label': label,
        'open-chatgpt-btn': element(),
        'open-claude-btn': element(),
      };
      const document = {
        getElementById: (id) => ids[id] || null,
        querySelector: (sel) => (sel === 'article .docs-content' ? { innerText: 'Body' } : sel === 'article h1' ? { textContent: 'Title' } : null),
        addEventListener() {},
      };
      new Script(body).runInNewContext({
        document,
        window: { location: { href: 'https://docs.example/page' } },
        navigator: clipboards[kind](),
        setTimeout: timers.setTimeout,
        clearTimeout: timers.clearTimeout,
        encodeURIComponent,
      });
      copyBtn.click();
      await settle();
      assert.equal(label.textContent, expected, kind);
      assert.equal(timers.count, 1, kind + ': the label is reset later');
      timers.runAll();
      assert.equal(label.textContent, 'Copy page', kind);
    });
  }
});

test('AI chat copy buttons report a refused or missing clipboard and reset their label', async () => {
  const source = read('components/AiChatWidget.astro');
  const code = functionSource(source, '_aiCopyText');
  assert.match(source, /window\._aiCopyCode = function\(btn\) \{[\s\S]*?_aiCopyText\(btn, text\);/);
  assert.match(source, /window\._aiCopyAnswer = function\(btn\) \{[\s\S]*?_aiCopyText\(btn, rawMd\);/);
  for (const [kind, expected] of [['refused', 'Could not copy'], ['missing', 'Could not copy'], ['granted', 'Copied!']]) {
    await withoutUnhandledRejections(async () => {
      const timers = [];
      const span = element({ textContent: 'Copy' });
      const btn = element({ querySelector: (sel) => (sel === 'span' ? span : null) });
      const copy = new Function('navigator', 'setTimeout', 'return ' + code)(clipboards[kind](), (fn) => timers.push(fn));
      copy(btn, 'some text');
      await settle();
      assert.equal(span.textContent, expected, kind);
      assert.equal(timers.length, 1, kind);
      timers[0]();
      assert.equal(span.textContent, 'Copy', kind);
    });
  }
});

test('AI chat defines updateStepsSummary in doSendMessage scope so catch paths never throw ReferenceError', () => {
  const source = read('components/AiChatWidget.astro');
  const sendBody = functionSource(source, 'doSendMessage');
  const fnIdx = sendBody.indexOf('function updateStepsSummary(done)');
  const firstThenIdx = sendBody.indexOf('turnstilePromise.then(');
  const catchIdx = sendBody.indexOf('.catch(function(err)');
  assert.ok(fnIdx > 0, 'updateStepsSummary must exist inside doSendMessage');
  assert.ok(firstThenIdx > fnIdx, 'updateStepsSummary must be declared before turnstilePromise.then so .catch can call it');
  assert.ok(catchIdx > firstThenIdx, '.catch block must follow the promise chain');
});

test('MCP setup copy buttons report a refused or missing clipboard and restore themselves', async () => {
  const body = scriptContaining(read('components/MCPIDETabs.astro'), 'mcp-ide-copy-btn');
  const ICON = '<svg>copy</svg>';
  const CHECK = 'M5 13l4 4L19 7';
  const WARNING = 'M12 9v4';
  function mount(navigator) {
    const timers = fakeTimers();
    const label = element({ textContent: 'Copy config' });
    const actionBtn = element({
      dataset: { action: 'copy', code: 'npx omega mcp' },
      querySelector: (sel) => (sel === '.mcp-ide-action-btn-label' ? label : null),
    });
    const iconBtn = element({ dataset: { code: 'npx omega mcp' }, innerHTML: ICON, title: 'Copy' });
    const lists = { '.mcp-ide-tab': [], '.mcp-ide-action-btn': [actionBtn], '.mcp-ide-copy-btn': [iconBtn] };
    new Script(body).runInNewContext({
      document: { querySelectorAll: (sel) => lists[sel] || [], addEventListener() {} },
      window: { open() {} },
      navigator,
      setTimeout: timers.setTimeout,
      clearTimeout: timers.clearTimeout,
    });
    return { timers, label, actionBtn, iconBtn };
  }
  function assertRestored({ label, iconBtn }, kind) {
    assert.equal(label.textContent, 'Copy config', kind);
    assert.equal(iconBtn.innerHTML, ICON, kind);
    assert.equal(iconBtn.getAttribute('title'), 'Copy', kind + ': the original title comes back');
  }

  for (const [kind, failed] of [['refused', true], ['missing', true], ['granted', false]]) {
    await withoutUnhandledRejections(async () => {
      const ui = mount(clipboards[kind]());
      ui.actionBtn.click();
      ui.iconBtn.click();
      await settle();
      assert.equal(ui.label.textContent, failed ? 'Could not copy' : 'Copied!', kind + ' (labelled button)');
      assert.ok(ui.iconBtn.innerHTML.includes(failed ? WARNING : CHECK), kind + ' (icon button shows the outcome)');
      assert.match(ui.iconBtn.getAttribute('title') || '', failed ? /Could not copy/ : /Copied/);
      assert.equal(ui.timers.count, 2, kind + ': one pending reset per button');
      ui.timers.runAll();
      assertRestored(ui, kind);
    });
  }

  // Clicking again while the failure is still shown, and succeeding, must not save the failure as the original.
  await withoutUnhandledRejections(async () => {
    const navigator = clipboards.refused();
    const ui = mount(navigator);
    ui.actionBtn.click();
    ui.iconBtn.click();
    await settle();
    assert.equal(ui.label.textContent, 'Could not copy');
    Object.assign(navigator, clipboards.granted());
    ui.actionBtn.click();
    ui.iconBtn.click();
    await settle();
    assert.equal(ui.label.textContent, 'Copied!');
    assert.ok(ui.iconBtn.innerHTML.includes(CHECK));
    assert.equal(ui.timers.count, 2, 'a new click replaces the pending reset');
    ui.timers.runAll();
    assertRestored(ui, 'retry');
  });
});

test('ApiExplorer and ApiPlayground doCopy report refused or missing clipboard and restore icon/title', async () => {
  const ICON = '<svg>copy</svg>';
  const CHECK = 'M20 6L9 17l-5-5';
  const WARNING = 'M12 9v4';
  for (const file of ['components/docs/ApiExplorer.astro', 'components/docs/ApiPlayground.astro']) {
    const code = functionSource(read(file), 'doCopy');
    for (const [kind, failed] of [['refused', true], ['missing', true], ['granted', false]]) {
      await withoutUnhandledRejections(async () => {
        const timers = fakeTimers();
        const btn = element({ innerHTML: ICON, title: 'Copy' });
        const doCopy = new Function('navigator', 'setTimeout', 'clearTimeout', 'return ' + code)(
          clipboards[kind](),
          timers.setTimeout,
          timers.clearTimeout
        );
        doCopy(btn, 'curl https://api.example');
        await settle();
        assert.ok(btn.innerHTML.includes(failed ? WARNING : CHECK), `${file} ${kind}`);
        assert.match(btn.getAttribute('title') || '', failed ? /Could not copy/ : /Copied/, `${file} ${kind}`);
        assert.equal(timers.count, 1, `${file} ${kind}`);
        timers.runAll();
        assert.equal(btn.innerHTML, ICON, `${file} ${kind} restored html`);
        assert.equal(btn.getAttribute('title'), 'Copy', `${file} ${kind} restored title`);
      });
    }
  }
});

test('CodeCopyButtons reports refused or missing clipboard and resets icon/title', async () => {
  const body = scriptContaining(read('components/CodeCopyButtons.astro'), 'addDocsCopyButtons');
  const CHECK = 'M5 13l4 4L19 7';
  const WARNING = 'M12 9v4';
  for (const [kind, failed] of [['refused', true], ['missing', true], ['granted', false]]) {
    await withoutUnhandledRejections(async () => {
      const timers = fakeTimers();
      const pre = element({
        querySelector: (sel) => (sel === 'code' ? { textContent: 'console.log(1)\n' } : null),
      });
      const document = {
        querySelectorAll: (sel) => (sel === '.docs-content pre' ? [pre] : []),
        createElement: () => element(),
        addEventListener() {},
      };
      new Script(body).runInNewContext({
        document,
        window: { addEventListener() {} },
        navigator: clipboards[kind](),
        setTimeout: timers.setTimeout,
        clearTimeout: timers.clearTimeout,
      });
      assert.equal((pre.children || []).length, 1);
      const btn = pre.children[0];
      btn.click();
      await settle();
      assert.ok(btn.innerHTML.includes(failed ? WARNING : CHECK), kind);
      assert.equal(btn.classList.contains('copied'), !failed, kind);
      assert.match(btn.getAttribute('title') || '', failed ? /Could not copy/ : /Copied/, kind);
      assert.equal(timers.count, 1, kind);
      timers.runAll();
      assert.equal(btn.classList.contains('copied'), false, kind);
      assert.equal(btn.getAttribute('title'), null, kind);
    });
  }
});
