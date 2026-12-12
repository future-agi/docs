// Hook and wiring controls are build-free. The direct CLI control requires an
// authorized build lane and uses the installed Astro binary, never a fetch.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { servedNpmNamesGuard } from './served-npm-names-astro.mjs';

const integrationPath = fileURLToPath(new URL('./served-npm-names-astro.mjs', import.meta.url));
const surfaceText = (surface, text) => surface.endsWith('.json') ? JSON.stringify({ sample: text }) : text;
const surfaces = [
  'reference/typescript/omega-core/index.html', 'install-tabs/index.html',
  'llms.txt', 'llms-full.txt', 'reference/llms.txt',
  'reference/typescript/omega-core/llms.txt',
  'reference/-/search/typescript.json', 'search-data.json', '_astro/install.js',
];
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'served-npm-names-astro-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
function put(root, name, contents) {
  const file = join(root, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, contents);
}

test('the site registers the guard last for both direct-Astro CI entry points', () => {
  const config = readFileSync(new URL('../../astro.config.mjs', import.meta.url), 'utf8');
  assert.ok(config.includes("import { servedNpmNamesGuard } from './scripts/tools/served-npm-names-astro.mjs';"));
  assert.equal(config.match(/\bservedNpmNamesGuard\(\)/g)?.length, 1);
  assert.match(config, /servedNpmNamesGuard\(\),\s*\],\s*markdown:/);
  const unified = readFileSync(new URL('../../.github/workflows/unified-checks.yml', import.meta.url), 'utf8');
  assert.match(unified, /^\s*\/usr\/bin\/time -v npx astro build\s*$/m);
  assert.match(unified, /^\s*npx astro build\s*$/m);
  const refresh = readFileSync(new URL('../../.github/workflows/reference-refresh.yml', import.meta.url), 'utf8');
  assert.match(refresh, /^\s*check build env NODE_OPTIONS="[^"\n]+" npx astro build\s*$/m);
});

test('the real build-done hook uses its output URL and propagates rejection', (t) => {
  const root = fixture(t);
  const output = join(root, 'custom output');
  put(output, 'index.html', '@future-agi/omega-core');
  const hook = servedNpmNamesGuard().hooks['astro:build:done'];
  assert.equal(typeof hook, 'function');
  assert.doesNotThrow(() => hook({ dir: pathToFileURL(output + '/') }));
  put(output, 'index.html', '@omega/core');
  assert.throws(() => hook({ dir: pathToFileURL(output + '/') }), /third-party-held Omega npm names/);
  assert.throws(() => hook({ dir: pathToFileURL(join(root, 'missing') + '/') }));
});

test('direct Astro CLI, without npm lifecycle: positive passes and red fails', async (t) => {
  // Resolve the installed package's declared CLI; there is no package-manager fallback.
  const manifestPath = fileURLToPath(import.meta.resolve('astro/package.json'));
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin.astro;
  assert.equal(typeof bin, 'string');
  const astroCli = resolve(dirname(manifestPath), bin);
  for (const [label, text, expected] of [
    ['positive', '@future-agi/omega-core @future-agi/omega-sdk @future-agi/omega-agent-harness/agents', 0],
    ['red', '@omega/core', 1],
  ]) {
    await t.test(label, (t) => {
      const root = fixture(t);
      put(root, 'astro.config.mjs',
        `import { servedNpmNamesGuard } from ${JSON.stringify(integrationPath)};\n` +
        'export default { integrations: [servedNpmNamesGuard()] };\n');
      put(root, 'src/pages/index.astro', '<!doctype html><html><body>Build control</body></html>\n');
      for (const surface of surfaces) put(root, `public/${surface}`, surfaceText(surface, text));
      // The custom directory proves the hook does not accidentally scan cwd/dist.
      const output = join(root, 'served-output');
      const result = spawnSync(process.execPath, [astroCli, 'build', '--root', root, '--outDir', output], {
        cwd: root,
        env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
        encoding: 'utf8', timeout: 90_000, maxBuffer: 1024 * 1024,
      });
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      const log = result.stdout + result.stderr;
      if (expected === 0) {
        assert.equal(result.status, 0, log);
        for (const surface of surfaces) assert.equal(readFileSync(join(output, surface), 'utf8'), surfaceText(surface, text));
      } else {
        assert.ok(Number.isInteger(result.status) && result.status !== 0, log);
        assert.match(log, /third-party-held Omega npm names/);
        for (const surface of surfaces) assert.ok(log.includes(surface), `${surface}: ${log}`);
      }
    });
  }
});
