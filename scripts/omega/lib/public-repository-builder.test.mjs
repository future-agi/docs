import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { builderPublicRef, publicBlob, rewriteRepositoryLinks } from './public-repository.mjs';

// Exercise the upstream builder, not a local imitation of its URL serialization.
// Set OMEGA_REPO to run against either supported source pin without copying builder code.
const omegaDir = process.env.OMEGA_REPO ?? path.resolve(import.meta.dirname, '../../../.omega/pinned-source');
const builder = path.join(omegaDir, 'docs/public-docs/site/links.mjs');
const skip = existsSync(builder) ? false : 'set OMEGA_REPO to an Omega checkout for actual-builder coverage';
const forms = [
  (url) => `[source](${url})`,
  (url) => url,
  (url) => `<a href="${url}">source</a>`,
  (url) => `<Card title={"Source"} href={${JSON.stringify(url)}}>`
];

for (const ref of ['main', 'v1.2.3', 'release/v1', 'a/b/c', 'feature-x_y.z', 'releases/stable/v1']) {
  test(`actual builder rewrites allowed public ref ${ref}`, { skip }, async () => {
    const { createLinkGate } = await import(pathToFileURL(builder));
    const setting = { repo: 'public-example/docs', ref };
    const page = { slug: 'sample', sourcePath: 'README.md' };
    for (const kind of ['file', 'dir']) {
      const gate = createLinkGate({
        pages: [page],
        repository: { kind: () => kind, lineCount: () => 10 },
        repoUrl: 'https://github.com/future-agi/omega',
        repoRef: builderPublicRef(setting)
      });
      for (const file of ['packages/core/src/index.ts', 'v1/packages/core/src/index.ts', 'a/b/c/file.ts', 'docs/a file.ts', 'docs/a%file.ts']) {
        const encodedFile = file.split('/').map(encodeURIComponent).join('/');
        const builderUrl = gate.resolverFor(page)(`${encodedFile}#L1`);
        assert.deepEqual(gate.problems, []);
        const route = kind === 'dir' ? 'tree' : 'blob';
        assert.equal(builderUrl, `https://github.com/future-agi/omega/${route}/${ref}/${encodedFile}#L1`);
        const expected = `https://github.com/${setting.repo}/blob/${encodeURIComponent(ref)}/${encodedFile}#L1`;
        assert.equal(publicBlob(file, '#L1', setting), expected);
        const spellings = new Set([ref, ref.split('/').map(encodeURIComponent).join('/'), encodeURIComponent(ref)]);
        for (const spelling of spellings) {
          const source = builderUrl.replace(`/${route}/${ref}/`, `/${route}/${spelling}/`);
          for (const format of forms) {
            const actual = rewriteRepositoryLinks(format(source), setting);
            assert.equal(actual, format(expected));
            assert.equal(rewriteRepositoryLinks(actual, setting), actual);
          }
        }
        if (kind === 'file') {
          assert.equal(rewriteRepositoryLinks(gate.sourceResolverFor(page)('include', `${file}#L1-L2`), setting),
            `https://github.com/${setting.repo}/blob/${encodeURIComponent(ref)}/${encodedFile}#L1-L2`);
        }
      }
      gate.checkAnchors();
      assert.deepEqual(gate.problems, []);
    }
  });
}
