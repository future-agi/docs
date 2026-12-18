// The Falcon AI cookbook moved from eval-datasets-from-traces to
// golden-datasets-from-traces. The old URL must reach the new page in one hop,
// and no page or nav entry may still link the old slug. (src/data/reference is
// generated; `npm run sync:reference` rewrites it from the pages.)
// Run: node --test scripts/golden-datasets-slug.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const OLD = '/docs/cookbook/falcon-ai/eval-datasets-from-traces';
const NEW = '/docs/cookbook/falcon-ai/golden-datasets-from-traces';

// Same parse as scripts/check-deleted-pages.mjs.
const raw = readFileSync('src/lib/redirects.ts', 'utf-8');
const redirects = new Map(
  [...raw.matchAll(/["']([^"']+)["']:\s*["']([^"']+)["']/g)].map(([, from, to]) => [from, to]),
);

test('old slug redirects straight to the renamed page', () => {
  assert.equal(redirects.get(OLD), NEW);
  assert.equal(redirects.has(NEW), false, 'the target must not redirect again');
});

test('renamed page exists with matching slug and canonical', () => {
  const file = `src/pages${NEW}.mdx`;
  assert.ok(existsSync(file));
  assert.equal(existsSync(`src/pages${OLD}.mdx`), false);
  const src = readFileSync(file, 'utf-8');
  assert.match(src, /^slug: "golden-datasets-from-traces"$/m);
  assert.match(src, new RegExp(`^canonical: "https://docs\\.futureagi\\.com${NEW}"$`, 'm'));
});

test('nothing under src/ still links the old slug', () => {
  const hits = execSync(`git grep -l -F "${OLD}" -- src ':!src/lib/redirects.ts' ':!src/data/reference' || true`, {
    encoding: 'utf-8',
  }).trim();
  assert.equal(hits, '', `stale links in:\n${hits}`);
});
