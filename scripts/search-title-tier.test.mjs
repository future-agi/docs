// SearchModal title re-rank: runs the modal's own titleWords/titleTier source, no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const src = readFileSync(new URL('../src/components/SearchModal.astro', import.meta.url), 'utf8');
function sourceFunction(name) {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  for (let i = src.indexOf('{', start), depth = 0; i < src.length; i++) {
    if (src[i] === '{') depth++;
    if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  assert.fail(name);
}
const ctx = {};
runInNewContext(sourceFunction('titleWords') + '\n' + sourceFunction('titleTier'), ctx);
// The modal's order for guide rows: title tier, then Pagefind's order.
const rerank = (query, head) => head
  .map(([title, url], i) => ({ url, i, tier: ctx.titleTier(title, ctx.titleWords(query), url) }))
  .sort((a, b) => a.tier - b.tier || a.i - b.i)
  .map((x) => x.url);

test('a leading "Omega" in a title does not cost the exact-title tier', () => {
  assert.equal(ctx.titleTier('Omega Studio', ['studio'], '/docs/omega/components/studio/'), 0);
  assert.equal(ctx.titleTier('Omega Studio', ['omega', 'studio'], '/docs/omega/components/studio/'), 0);
  assert.equal(ctx.titleTier('Omega', ['omega'], '/docs/omega/'), 0);
  assert.equal(ctx.titleTier('Studio run tools', ['studio'], '/docs/omega/reference/studio-run-tools/'), 1);
});

test('"Studio" from an Omega page lists Omega Studio in the top 3', () => {
  // Pagefind's head for "Studio" on the live site, 2026-12-17.
  const head = [
    ['@future-agi/omega-studio-protocol', '/docs/omega/reference/packages/studio-protocol/'],
    ['Studio', '/docs/product/studio/'],
    ['Omega Studio', '/docs/omega/components/studio/'],
    ['LM Studio', '/docs/omega/integrations/models/lm-studio/'],
    ['Subagents in Omega Studio', '/docs/omega/orchestration/subagents-studio/'],
    ['Studio presets, datasets and experiments', '/docs/omega/components/studio-presets-and-datasets/'],
    ['Studio run tools', '/docs/omega/reference/studio-run-tools/'],
  ];
  assert.ok(rerank('Studio', head).slice(0, 3).includes('/docs/omega/components/studio/'));
});

test('"install" lists Installation in the top 3 whichever index chunks are loaded', () => {
  assert.equal(ctx.titleTier('Installation', ['install'], '/docs/omega/get-started/installation/'), 0);
  assert.equal(ctx.titleTier('Install and build', ['install'], '/docs/omega/help/troubleshooting/install-and-build/'), 1);
  const canonical = '/docs/omega/get-started/installation/';
  // Live heads, 2026-12-17: the whole word only (97 results), then with the "instal" stem chunk loaded (1401).
  const partial = [
    ['Upgrading', '/docs/omega/help/upgrading/'],
    ['Testing API', '/docs/omega/reference/core/testing/'],
    ['Installation', canonical],
    ['Configuration reference', '/docs/self-hosting/configuration/reference/'],
    ['Install and build', '/docs/omega/help/troubleshooting/install-and-build/'],
  ];
  const full = [
    ['Installation', '/docs/self-hosting/installation/'],
    ['Installation', canonical],
    ['Install and build', '/docs/omega/help/troubleshooting/install-and-build/'],
    ['Install a plugin', '/docs/omega/how-to/tools/install-a-plugin/'],
    ['Install on Kubernetes with Helm', '/docs/self-hosting/helm/'],
    ['Install the VS Code and Cursor extension', '/docs/omega/get-started/editor-extension/'],
  ];
  assert.ok(rerank('install', partial).slice(0, 3).includes(canonical));
  assert.ok(rerank('install', full).slice(0, 3).includes(canonical));
});
