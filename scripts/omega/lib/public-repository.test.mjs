import assert from 'node:assert/strict';
import test from 'node:test';
import { createProvenance } from './provenance.mjs';

const options = { omegaDir: '/nonexistent-omega-test', repo: 'future-agi/omega', commit: 'a'.repeat(40) };
const entry = { markers: [{ kind: 'include', path: 'examples/a.ts', start: 2, end: 4 }, { kind: 'verified-by', target: 'examples/a.test.ts' }] };

test('repository provenance is plain file paths when the public setting is unset', async () => {
  const provenance = await createProvenance({ ...options, publicRepository: null });
  const frame = provenance.codeFrame('ts', entry);
  assert.doesNotMatch(frame.caption, /https?:|GitHub|\]\(/);
  assert.match(frame.caption, /`examples\/a\.ts#L2-L4`/);
  assert.match(frame.caption, /`examples\/a\.test\.ts`/);
});

test('repository provenance uses only the configured public repository and named ref', async () => {
  const provenance = await createProvenance({ ...options, publicRepository: { repo: 'public-example/omega-docs', ref: 'release/v1' } });
  const caption = provenance.codeFrame('ts', entry).caption;
  assert.match(caption, /https:\/\/github\.com\/public-example\/omega-docs\/blob\/release%2Fv1\/examples\/a\.ts#L2-L4/);
  assert.doesNotMatch(caption, /future-agi\/omega/);
});

test('a SHA-like public ref is refused, never silently linked', async () => {
  for (const length of [7, 12, 40]) {
    await assert.rejects(createProvenance({ ...options, publicRepository: { repo: 'public-example/docs', ref: 'a'.repeat(length) } }), /branch or release tag/);
  }
});

import { builderPublicRef, publicRepositorySetting, rewriteRepositoryLinks } from './public-repository.mjs';

test('builder ref and upstream/copy links follow the same public policy', () => {
  assert.equal(builderPublicRef(null), 'main');
  const setting = publicRepositorySetting({ OMEGA_DOCS_PUBLIC_REPO: 'public-example/docs', OMEGA_DOCS_PUBLIC_REF: 'v1.0.0' });
  assert.equal(builderPublicRef(setting), 'v1.0.0');
  assert.throws(() => publicRepositorySetting({ OMEGA_DOCS_PUBLIC_REPO: 'public-example/docs' }));
  const url = `https://github.com/future-agi/omega/blob/${'a'.repeat(40)}/examples/a.ts#L1`;
  const before = `| [Other](/docs) | [test](${url}) |`;
  assert.equal(rewriteRepositoryLinks(before, null), '| [Other](/docs) | `examples/a.ts#L1` |');
  assert.equal(rewriteRepositoryLinks(before, setting), '| [Other](/docs) | [test](https://github.com/public-example/docs/blob/v1.0.0/examples/a.ts#L1) |');
  assert.equal(rewriteRepositoryLinks('[third](https://github.com/example/other/blob/main/a.ts)', null), '[third](https://github.com/example/other/blob/main/a.ts)');
  assert.doesNotMatch(rewriteRepositoryLinks('git clone https://github.com/future-agi/omega.git', null), /https?:/);
  assert.equal(rewriteRepositoryLinks('git clone https://github.com/future-agi/omega.git', setting), 'git clone https://github.com/public-example/docs.git');
});

for (const ref of ['release/v1', 'releases/stable/v1', 'release/v1+hotfix', 'release/v1@next', 'release/v1%hotfix', 'release/v1+révision', 'release/v1%2Fnext']) {
  test(`builder links keep the full ref boundary for ${ref}`, () => {
    const setting = { repo: 'public-example/docs', ref };
    const builderRef = builderPublicRef(setting);
    // The upstream createLinkGate interpolates repoRef literally, not via encodeURIComponent.
    const normalizedRef = new URL(`https://github.com/${builderRef}/`).pathname.slice(1, -1);
    const encodedRef = builderRef.split('/').map(encodeURIComponent).join('/');
    for (const file of ['packages/core/src/index.ts', 'v1/packages/core/src/index.ts', 'docs/a file.md']) {
      const encodedFile = file.split('/').map(encodeURIComponent).join('/');
      const expected = `https://github.com/${setting.repo}/blob/${encodeURIComponent(ref)}/${encodedFile}#L1`;
      for (const upstreamRef of new Set([builderRef, normalizedRef, encodedRef, encodeURIComponent(builderRef)])) {
        for (const kind of ['blob', 'tree']) {
          const source = `https://github.com/future-agi/omega/${kind}/${upstreamRef}/${encodedFile}#L1`;
          assert.equal(rewriteRepositoryLinks(`[source](${source})`, setting), `[source](${expected})`);
          assert.equal(rewriteRepositoryLinks(source, setting), expected);
          assert.equal(rewriteRepositoryLinks(`<Card title={"Source"} href={"${source}"}>`, setting), `<Card title={"Source"} href={"${expected}"}>`);
        }
      }
    }
    const copied = `https://github.com/future-agi/omega/blob/${'a'.repeat(40)}/packages/core/src/index.ts#L1`;
    assert.equal(rewriteRepositoryLinks(copied, setting), `https://github.com/${setting.repo}/blob/${encodeURIComponent(ref)}/packages/core/src/index.ts#L1`);
  });
}

test('repository cards are plain paths without dangling relative hrefs', () => {
  const url = 'https://github.com/future-agi/omega/blob/main/examples/demo/README.md';
  const card = `<Card title={"Example"} href={"${url}"}>\nBody.\n</Card>`;
  const plain = rewriteRepositoryLinks(card, null);
  assert.doesNotMatch(plain, /href=/);
  assert.ok(plain.includes('`examples/demo/README.md`'));
  assert.equal(rewriteRepositoryLinks(plain, null), plain);
  assert.doesNotMatch(rewriteRepositoryLinks('<Card title={"Example"} href={"examples/demo/README.md"}>\nBody.\n</Card>', null), /href=/);
  assert.match(rewriteRepositoryLinks(card, { repo: 'public-example/docs', ref: 'main' }), /href=\{"https:\/\/github.com\/public-example\/docs\/blob\/main\/examples\/demo\/README.md"\}/);
});
