import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { buildHubOutput, mergeCatalogs, rewriteReadmeLinks } from './hub.mjs';

test('README relative links point at GitHub at the locked commit; code fences are left alone', () => {
  const out = rewriteReadmeLinks('See [main](main.ts#L3) and ![shot](img/a.png), [site](https://x.dev), [top](#top), [up](../../docs/a.md).\n```\n[no](main.ts)\n```', { commit: 'abc', entryPath: 'hub/foo' });
  assert.match(out, /\[main\]\(https:\/\/github\.com\/future-agi\/omega\/blob\/abc\/hub\/foo\/main\.ts#L3\)/);
  assert.match(out, /!\[shot\]\(https:\/\/raw\.githubusercontent\.com\/future-agi\/omega\/abc\/hub\/foo\/img\/a\.png\)/);
  assert.match(out, /\[site\]\(https:\/\/x\.dev\)/);
  assert.match(out, /\[top\]\(#top\)/);
  assert.match(out, /blob\/abc\/docs\/a\.md/);
  assert.match(out, /\n\[no\]\(main\.ts\)\n/);
});

test('merging catalogs: sorted, remixes recomputed, same files twice count once, different files fail', () => {
  const entry = (id, over = {}) => ({ id, digest: `sha256:${id}`, remix_of: null, remixes: [], ...over });
  const merged = mergeCatalogs([{ entries: [entry('b-b-b'), entry('a-a-a')] }, { entries: [entry('a-a-a'), entry('c-c-c', { remix_of: 'a-a-a' })] }], { commit: 'x' });
  assert.deepEqual(merged.entries.map((x) => x.id), ['a-a-a', 'b-b-b', 'c-c-c']);
  assert.deepEqual(merged.entries[0].remixes, ['c-c-c']);
  assert.throws(() => mergeCatalogs([{ entries: [entry('a-a-a')] }, { entries: [entry('a-a-a', { digest: 'sha256:other' })] }], { commit: 'x' }), /different files/);
});

// As with sync:hub and check:hub there is no default Omega checkout: this test reads OMEGA_REPO and skips, saying why, without it.
const OMEGA = process.env.OMEGA_REPO;
const realCheckoutSkip = !OMEGA
  ? 'set OMEGA_REPO to an omega checkout to run this test'
  : !existsSync(`${OMEGA}/packages/hub/src/index.mjs`)
    ? `OMEGA_REPO (${OMEGA}) has no packages/hub/src/index.mjs`
    : false;
test('a real checkout builds the same bytes twice, with bundles and casts', { skip: realCheckoutSkip }, async () => {
  const commit = 'a'.repeat(40);
  const first = await buildHubOutput({ omega: OMEGA, commit });
  const second = await buildHubOutput({ omega: OMEGA, commit });
  assert.deepEqual([...first.files], [...second.files]);
  const catalog = JSON.parse(first.files.get('src/data/omega-hub/catalog.json'));
  assert.equal(catalog.commit, commit);
  for (const entry of catalog.entries) {
    const bundle = JSON.parse(first.files.get(`src/data/omega-hub/entries/${entry.id}.json`));
    assert.equal(bundle.schema, 'omega-hub-entry/v1');
    assert.equal(bundle.manifest.id, entry.id);
    assert.ok(bundle.readme.length > 0);
    assert.equal(bundle.files.length, entry.files.length);
    assert.ok(first.files.has(`public/omega-hub/casts/${entry.id}.cast`));
    assert.ok(readFileSync(new URL(import.meta.url)).length > 0);
  }
});
