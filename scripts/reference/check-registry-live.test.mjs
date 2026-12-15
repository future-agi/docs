import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './fetch-sources.mjs';
import { below, checkLiveRegistry, collectCheckedPackages } from './check-registry-live.mjs';

test('below compares semver tuples cleanly', () => {
  assert.equal(below('0.6.13', '0.9.0'), true);
  assert.equal(below('0.9.0', '0.9.0'), false);
  assert.equal(below('1.0.1', '1.0.0'), false);
});

test('checkLiveRegistry fails when a documented version is behind live PyPI or npm', async () => {
  const mockFetch = async (url) => ({
    ok: true,
    status: 200,
    json: async () => url.includes('pypi.org')
      ? { info: { version: '0.9.1', author: 'Future AGI' } }
      : { 'dist-tags': { latest: '1.0.2' }, repository: 'https://github.com/future-agi/omega' },
  });
  const problems = await checkLiveRegistry([
    { id: 'python:futureagi', language: 'python', name: 'futureagi', version: '0.9.0', repo: 'future-agi/futureagi-sdk' },
    { id: 'typescript:omega-core', language: 'typescript', name: '@future-agi/omega-core', version: '1.0.1', repo: 'future-agi/omega' },
  ], mockFetch);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /behind live PyPI latest 0\.9\.1/);
  assert.match(problems[1], /behind live npm latest 1\.0\.2/);
});

test('collectCheckedPackages covers flagship platform SDKs and published Omega packages', () => {
  const ids = new Set(collectCheckedPackages().map((p) => p.id));
  assert.ok(ids.has('python:futureagi'));
  assert.ok(ids.has('typescript:future-agi-sdk'));
  // A flagship Omega package is live-checked unless publish.versionLag gives a reason for its lag.
  const lag = JSON.parse(readFileSync(join(REPO_ROOT, 'scripts/reference/reference.config.json'), 'utf8')).publish?.versionLag ?? {};
  for (const id of ['typescript:omega-core', 'typescript:omega-sdk']) {
    const reason = lag[id];
    assert.ok(ids.has(id) || (typeof reason === 'string' && reason.trim().length > 0), `${id} is neither live-checked nor given a publish.versionLag reason`);
  }
});
