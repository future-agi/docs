// One served-name guard, with research and site-sweep regression controls.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import test from 'node:test';
import { checkServedNpmNames, heldOmegaNames } from './served-npm-names-check.mjs';
import { buildModel } from '../../src/lib/reference/model.mjs';
import { markdownFor } from '../../src/lib/reference/markdown.mjs';
import { viewFor } from '../../src/lib/reference/page.mjs';

const cli = fileURLToPath(new URL('./served-npm-names-check.mjs', import.meta.url));
const site = fileURLToPath(new URL('../../', import.meta.url));
function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'served-npm-names-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  return root;
}

// Invoke the shipped npm entry point without user/global npm credentials or
// package-manager downloads. Child Node processes inherit the offline guard.
function wiredCheck(t, output) {
  const config = fixture(t, { 'global.npmrc': '' });
  const result = spawnSync('npm', ['--prefix', site, 'run', '--silent', 'check:served-npm-names', '--', output], {
    cwd: site, encoding: 'utf8', timeout: 30_000,
    env: { ...process.env, npm_config_userconfig: '/dev/null', npm_config_globalconfig: join(config, 'global.npmrc'),
      npm_config_cache: join(config, 'cache'), npm_config_update_notifier: 'false' },
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

const surfaces = [
  'reference/typescript/omega-core/index.html', 'install-tabs/index.html',
  'reference/page.md', 'llms.txt', 'llms-full.txt', 'reference/llms.txt',
  'reference/typescript/omega-core/llms.txt', 'reference/-/search/typescript.json',
  'reference/symbols.json', 'search-data.json', '_astro/install.js',
];
const surfaceText = (surface, text) => surface.endsWith('.json') ? JSON.stringify({ sample: text }) : text;

// RED first: every output kind independently exercises the real package command.
for (const surface of surfaces) {
  test(`red control: planted held name fails in ${surface}`, (t) => {
    const root = fixture(t, { [surface]: surfaceText(surface, 'npm install @omega/core') });
    assert.throws(() => checkServedNpmNames(root), /third-party-held Omega npm names/);
    const result = wiredCheck(t, root);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /third-party-held Omega npm names/);
    assert.ok(result.stderr.includes(surface), result.stderr);
  });
}

test('red control: JSON slash-escaped names fail the wired search gate', (t) => {
  const root = fixture(t, { 'search.json': String.raw`{"sample":"@omega\/core"}` });
  const result = wiredCheck(t, root);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /search\.json: @omega\/core/);
});

test('red control: JSON Unicode-escaped names fail the wired search gate', (t) => {
  const root = fixture(t, { 'search.json': String.raw`{"sample":"\u0040omega\/core"}` });
  const result = wiredCheck(t, root);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /search\.json: @omega\/core/);
});

test('red control: actual reference Markdown rendering fails the wired gate', (t) => {
  const shard = {
    source: { id: 'omega' },
    package: { id: 'typescript:scope-control', language: 'typescript', name: '@omega/core', slug: 'scope-control' },
    modules: [], symbols: [],
  };
  const model = buildModel([shard], { config: {} });
  const route = '/reference/typescript/scope-control';
  assert.equal(viewFor(model, route).heading, '@omega/core');
  const markdown = markdownFor(model, route);
  assert.ok(heldOmegaNames(markdown).length > 0);
  const root = fixture(t, { 'reference/scope-control.md': markdown });
  const result = wiredCheck(t, root);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /reference\/scope-control\.md:/);
});

// GREEN is only a scope-check control, never proof of npm availability.
for (const surface of surfaces) {
  test(`positive control: projected identity passes the scope check in ${surface}`, (t) => {
    const root = fixture(t, { [surface]: surfaceText(surface,
      '@future-agi/omega-core @future-agi/omega-sdk ' +
      "import { createOmegaAgent } from '@future-agi/omega-agent-harness/agents';") });
    assert.deepEqual(checkServedNpmNames(root), { files: 1 });
  });
}

test('positive control: clean withheld-install output passes the wired gate', (t) => {
  const root = fixture(t, {
    'index.html': '<p>Not on npm yet · install from source</p>',
    'page.md': '# Source installation', 'llms-full.txt': 'Documentation is pending publication.',
    'reference/-/search/cli.json': '{"package":"@agentcc/client"}',
  });
  const result = wiredCheck(t, root);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /checked 4 files/);
});

test('literal, HTML-tokenized, entity-encoded and JSON-escaped names all fail', () => {
  for (const text of [
    '@omega/core', '@omega/sdk', '@omega/agent-harness/agents', '@omega/unshipped-neighbor',
    '<span>@</span><span>omega</span><span>/core</span>',
    '&#64;omega&#47;core', '&commat;omega&sol;core', '@omega/*',
    String.raw`{"package":"@omega\/core"}`, String.raw`{"package":"\u0040omega\/core"}`, '%40omega%2Fcore',
  ]) assert.ok(heldOmegaNames(text).length > 0, text);
  assert.deepEqual(heldOmegaNames('@future-agi/omega @future-agi/omega-cli @future-agi/omega-core'), []);
});

test('compressed served files fail too, including gzip data without a .gz suffix', (t) => {
  for (const [name, bytes] of [
    ['reference.html.gz', gzipSync('@omega/core')],
    ['search-data.json.br', brotliCompressSync('{"package":"@omega/core"}')],
    ['pagefind/fragment.pf_fragment', gzipSync('@omega/core')],
  ]) {
    const root = fixture(t, { [name]: bytes });
    assert.throws(() => checkServedNpmNames(root), /third-party-held Omega npm names/);
  }
});

test('actual CLI returns nonzero for red and zero for the positive control', (t) => {
  for (const [text, expected] of [['@omega/core', 1], ['@future-agi/omega-core', 0]]) {
    const root = fixture(t, { 'index.html': text });
    const result = spawnSync(process.execPath, [cli, root], { encoding: 'utf8', timeout: 10_000 });
    assert.ifError(result.error);
    assert.equal(result.status, expected, result.stderr);
    if (expected) assert.match(result.stderr, /third-party-held Omega npm names/);
  }
});

test('missing, empty, malformed and symlinked output fails closed', (t) => {
  const root = fixture(t, {});
  assert.throws(() => checkServedNpmNames(root), /empty output/);
  assert.throws(() => checkServedNpmNames(join(root, 'missing')));
  assert.equal(wiredCheck(t, root).status, 1);
  assert.equal(wiredCheck(t, join(root, 'missing')).status, 1);
  for (const [name, contents] of [['broken.json', '{'], ['broken.json.gz', gzipSync('{')], ['broken.json.br', brotliCompressSync('{')]]) {
    const malformed = fixture(t, { [name]: contents });
    assert.throws(() => checkServedNpmNames(malformed), /malformed served JSON/);
    assert.equal(wiredCheck(t, malformed).status, 1);
  }
  writeFileSync(join(root, 'index.html'), '@future-agi/omega-core');
  symlinkSync(join(root, 'index.html'), join(root, 'alias.html'));
  assert.throws(() => checkServedNpmNames(root), /symlink/);
  assert.equal(wiredCheck(t, root).status, 1);
});

test('hand-written pages, inline search scripts, and home labels stay scope-free', () => {
  for (const relative of ['src/components/SearchModal.astro', 'src/pages/docs/integrations/omega.mdx', 'scripts/reference/reference.config.json']) {
    assert.deepEqual(heldOmegaNames(readFileSync(join(site, relative), 'utf8')), [], relative);
  }
});

test('one guard is wired before/after Pagefind and in direct-Astro CI', () => {
  const scripts = JSON.parse(readFileSync(join(site, 'package.json'), 'utf8')).scripts;
  assert.equal(scripts.build, 'astro build');
  assert.equal(scripts['check:served-npm-names'], 'node scripts/tools/served-npm-names-check.mjs');
  assert.equal(scripts.postbuild, 'node scripts/tools/served-npm-names-check.mjs dist && ' +
    'npx pagefind --site dist && node scripts/tools/served-npm-names-check.mjs dist');
  assert.equal(scripts['check:omega-scope'], undefined);
  assert.equal(scripts['test:omega-scope'], undefined);
  const workflow = readFileSync(join(site, '.github/workflows/unified-checks.yml'), 'utf8');
  const build = workflow.indexOf('- name: Build the site');
  const gate = workflow.indexOf('run: npm run postbuild', build);
  assert.ok(build >= 0 && gate > build);
  assert.match(workflow.slice(build, gate), /npx astro build/);
  assert.doesNotMatch(workflow.slice(build, gate), /continue-on-error|if:|\|\| true(?=\s*\n\s*- name)/);
  assert.match(workflow.slice(gate), /run: npm run test:served-npm-names && npm run test:omega-scope-hold/);
  assert.equal(scripts['test:omega-scope-hold'], 'node --test src/lib/omega-scope-hold.test.mjs');
});
