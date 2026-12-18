// Copy controls that write to the clipboard must report a refused or missing clipboard to the reader instead of
// doing nothing and leaving an unhandled promise rejection behind (production saw "Document is not focused" and
// "Write permission denied" from these buttons). Each component's own inline script runs here against a minimal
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
  return Object.assign({
    textContent: '',
    innerHTML: '',
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    click() { for (const fn of handlers.click || []) fn({ stopPropagation() {}, target: null }); },
    querySelector: () => null,
    querySelectorAll: () => [],
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    removeAttribute(k) { delete attrs[k]; },
    contains: () => false,
    closest: () => null,
  }, props);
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
      const timers = [];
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
        setTimeout: (fn) => timers.push(fn),
        encodeURIComponent,
      });
      copyBtn.click();
      await settle();
      assert.equal(label.textContent, expected, kind);
      assert.equal(timers.length, 1, kind + ': the label is reset later');
      timers[0]();
      assert.equal(label.textContent, 'Copy page', kind);
    });
  }
});

test('AI chat copy buttons report a refused or missing clipboard and reset their label', async () => {
  const code = functionSource(read('components/AiChatWidget.astro'), '_aiCopyText');
  const source = read('components/AiChatWidget.astro');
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

test('MCP setup copy buttons report a refused or missing clipboard and restore themselves', async () => {
  const body = scriptContaining(read('components/MCPIDETabs.astro'), 'mcp-ide-copy-btn');
  for (const [kind, failed] of [['refused', true], ['missing', true], ['granted', false]]) {
    await withoutUnhandledRejections(async () => {
      const timers = [];
      const label = element({ textContent: 'Copy config' });
      const actionBtn = element({
        dataset: { action: 'copy', code: 'npx omega mcp' },
        querySelector: (sel) => (sel === '.mcp-ide-action-btn-label' ? label : null),
      });
      const iconBtn = element({ dataset: { code: 'npx omega mcp' }, innerHTML: '<svg>copy</svg>' });
      const lists = { '.mcp-ide-tab': [], '.mcp-ide-action-btn': [actionBtn], '.mcp-ide-copy-btn': [iconBtn] };
      new Script(body).runInNewContext({
        document: { querySelectorAll: (sel) => lists[sel] || [], addEventListener() {} },
        window: { open() {} },
        navigator: clipboards[kind](),
        setTimeout: (fn) => timers.push(fn),
      });

      actionBtn.click();
      await settle();
      assert.equal(label.textContent, failed ? 'Could not copy' : 'Copied!', kind + ' (labelled button)');

      iconBtn.click();
      await settle();
      if (failed) {
        assert.equal(iconBtn.textContent, 'Could not copy', kind + ' (icon button)');
        assert.match(iconBtn.getAttribute('title') || '', /Could not copy/);
      } else {
        assert.notEqual(iconBtn.innerHTML, '<svg>copy</svg>', 'success shows the check mark');
      }

      assert.equal(timers.length, 2, kind + ': both buttons reset later');
      for (const fn of timers) fn();
      assert.equal(label.textContent, 'Copy config', kind);
      assert.equal(iconBtn.innerHTML, '<svg>copy</svg>', kind);
      assert.equal(iconBtn.getAttribute('title'), null, kind + ': no leftover failure title');
    });
  }
});
