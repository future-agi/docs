import assert from 'node:assert/strict';
import test from 'node:test';
import * as registry from './registry.mjs';

const npm = {
  'dist-tags': { latest: '0.3.0' },
  versions: { '0.2.3': { version: '0.2.3' }, '0.3.0': { version: '0.3.0' } },
};
const pypi = {
  info: { version: '0.3.0' },
  releases: { '0.2.2': [], '0.2.3': [{ filename: 'example-0.2.3.whl' }], '0.3.0': [{ filename: 'example-0.3.0.tar.gz' }] },
};

test('npm proves the documented version by its own versions key, not the latest tag', () => {
  assert.equal(registry.versionPublished('typescript', npm, '0.2.3'), true);
  assert.equal(registry.versionPublished('typescript', npm, '0.3.0'), true);
  assert.equal(registry.versionPublished('typescript', npm, '0.2.4'), false);
  assert.equal(registry.versionPublished('typescript', { 'dist-tags': { latest: '0.2.3' } }, '0.2.3'), false);
  assert.equal(registry.versionPublished('typescript', { versions: { '0.2.3': null } }, '0.2.3'), true, 'npm requires key presence');
});

test('PyPI proves the documented version only when its release has at least one file', () => {
  assert.equal(registry.versionPublished('python', pypi, '0.2.3'), true);
  assert.equal(registry.versionPublished('python', pypi, '0.3.0'), true);
  assert.equal(registry.versionPublished('python', pypi, '0.2.2'), false);
  assert.equal(registry.versionPublished('python', pypi, '0.2.4'), false);
  assert.equal(registry.versionPublished('python', { info: { version: '0.2.3' } }, '0.2.3'), false);
  for (const files of [null, {}, { length: 1 }, 'file.whl']) {
    assert.equal(registry.versionPublished('python', { releases: { '0.2.3': files } }, '0.2.3'), false);
  }
});

test('missing registry data or a missing documented version never proves publication', () => {
  for (const language of ['typescript', 'python']) {
    for (const j of [undefined, null, {}, { versions: null, releases: null }]) {
      assert.equal(registry.versionPublished(language, j, '0.2.3'), false);
    }
    const j = { versions: { undefined: {}, null: {}, '': {} }, releases: { undefined: [{}], null: [{}], '': [{}] } };
    for (const version of [undefined, null, '']) assert.equal(registry.versionPublished(language, j, version), false);
  }
});

test('registry version evidence uses exact own keys rather than inherited or normalized versions', () => {
  assert.equal(registry.versionPublished('typescript', { versions: Object.create(npm.versions) }, '0.2.3'), false);
  assert.equal(registry.versionPublished('python', { releases: Object.create(pypi.releases) }, '0.2.3'), false);
  assert.equal(registry.versionPublished('typescript', npm, 'v0.2.3'), false);
  assert.equal(registry.versionPublished('python', pypi, '0.2.3.0'), false);
});

test('unsupported package languages do not acquire a registry version receipt', () => {
  for (const language of ['cli', 'rest', 'mcp', undefined]) {
    assert.equal(registry.versionPublished(language, { ...npm, ...pypi }, '0.2.3'), false);
  }
});

test('version receipt extraction leaves fixture metadata unchanged', () => {
  for (const [language, j] of [['typescript', npm], ['python', pypi]]) {
    const before = structuredClone(j);
    registry.versionPublished(language, j, '0.2.3');
    registry.versionPublished(language, j, '0.2.4');
    assert.deepEqual(j, before);
  }
});
