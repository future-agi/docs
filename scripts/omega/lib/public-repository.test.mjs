import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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

import { builderPublicRef, publicBlob, publicRepositorySetting, rewriteRepositoryLinks, validatePublicRepository } from './public-repository.mjs';
import { buildOmegaSite } from './omega-site.mjs';

const refError = /OMEGA_DOCS_PUBLIC_REF.*branch or release tag.*allowed characters.*A-Za-z0-9._\/-/;

for (const ref of ['1'.repeat(7), '20261106', '1'.repeat(40)]) {
  test(`Git-valid numeric public ref ${ref} is intentionally refused as SHA-like`, () => {
    assert.equal(spawnSync('git', ['check-ref-format', '--allow-onelevel', ref]).status, 0);
    const setting = { repo: 'public-example/docs', ref };
    const numericError = /SHA-like refs \(7-40 hexadecimal characters, including purely numeric refs of that length\) are refused even when valid Git names; use a non-SHA-like name such as v20261106/;
    assert.throws(() => validatePublicRepository(setting), numericError);
    assert.throws(() => publicRepositorySetting({ OMEGA_DOCS_PUBLIC_REPO: setting.repo, OMEGA_DOCS_PUBLIC_REF: ref }), numericError);
    assert.throws(() => buildOmegaSite('/nonexistent-omega-test', '/nonexistent-omega-output', setting), numericError);
  });
}

test('numeric-ref documentation does not broaden the inherited SHA-like restriction', () => {
  for (const ref of ['1'.repeat(6), '1'.repeat(41), 'v20261106', 'release/20261106']) {
    const setting = { repo: 'public-example/docs', ref };
    assert.deepEqual(validatePublicRepository(setting), setting);
  }
});
const refusedRefs = [
  'release/v1#hotfix', "release/v1'next", 'release/(v1)', 'a+b', 'a@b', 'a%b',
  'release/v1+hotfix', 'release/v1@next', 'release/v1%hotfix', 'release/v1+révision', 'release/v1%2Fnext',
  'main#', 'main?', 'main&next', 'main;next', 'main=next', 'main!next', 'main,next',
  'a b', 'a\nb', 'main\n', 'a\\b', 'a:b', 'a~b', 'a^b', 'a?b', 'a*b', 'a[b',
  'a..b', '/main', 'main/', 'main//next', 'main@{next}', '.hidden', 'a/.hidden',
  'main.', 'a.lock', 'a.lock/next', '-main', '.', '..', '', null, 42, {}, ['main']
];
for (const ref of refusedRefs) {
  test(`public ref is refused with an actionable error: ${JSON.stringify(ref)}`, async () => {
    const setting = { repo: 'public-example/docs', ref };
    assert.throws(() => validatePublicRepository(setting), refError);
    assert.throws(() => publicRepositorySetting({ OMEGA_DOCS_PUBLIC_REPO: setting.repo, OMEGA_DOCS_PUBLIC_REF: ref }), refError);
    assert.throws(() => builderPublicRef(setting), refError);
    assert.throws(() => publicBlob('packages/core/src/index.ts', '', setting), refError);
    assert.throws(() => rewriteRepositoryLinks('No links needed to reject invalid configuration.', setting), refError);
    await assert.rejects(createProvenance({ ...options, publicRepository: setting }), refError);
    // Validation must run before starting the real builder or touching its output.
    assert.throws(() => buildOmegaSite('/nonexistent-omega-test', '/nonexistent-omega-output', setting), refError);
  });
}

test('builder ref and upstream/copy links follow the same public policy', () => {
  assert.equal(builderPublicRef(null), 'main');
  const setting = publicRepositorySetting({ OMEGA_DOCS_PUBLIC_REPO: 'public-example/docs', OMEGA_DOCS_PUBLIC_REF: 'v1.0.0' });
  assert.equal(builderPublicRef(setting), 'v1.0.0');
  assert.throws(() => publicRepositorySetting({ OMEGA_DOCS_PUBLIC_REPO: 'public-example/docs' }));
  const url = `https://github.com/future-agi/omega/blob/${'a'.repeat(40)}/examples/a.ts#L1`;
  const before = `| [Other](/docs) | [test](${url}) |`;
  assert.equal(rewriteRepositoryLinks(before, null), '| [Other](/docs) | test (`examples/a.ts#L1`) |');
  assert.equal(rewriteRepositoryLinks(before, setting), '| [Other](/docs) | [test](https://github.com/public-example/docs/blob/v1.0.0/examples/a.ts#L1) |');
  assert.equal(rewriteRepositoryLinks('[third](https://github.com/example/other/blob/main/a.ts)', null), '[third](https://github.com/example/other/blob/main/a.ts)');
  assert.doesNotMatch(rewriteRepositoryLinks('git clone https://github.com/future-agi/omega.git', null), /https?:/);
  assert.equal(rewriteRepositoryLinks('git clone https://github.com/future-agi/omega.git', setting), 'git clone https://github.com/public-example/docs.git');
});

for (const ref of ['main', 'v1.2.3', 'release/v1', 'a/b/c', 'feature-x_y.z', 'releases/stable/v1']) {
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
