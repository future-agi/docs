import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256 } from '../lib/model.mjs';
import { OMEGA_INDEX, omegaDrift } from './drift.mjs';
import { collectExtracted, planOmega, skippedLanguages, syncOmegaReference } from './step.mjs';

const quiet = () => {};
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const put = (dir, file, value) => {
  mkdirSync(join(dir, file, '..'), { recursive: true });
  writeFileSync(join(dir, file), typeof value === 'string' ? value : `${JSON.stringify(value)}\n`);
};
const omegaShard = (id, commit, repo = 'future-agi/omega') => ({
  schemaVersion: 1,
  source: { id: 'omega', repo, commit, publicSourceLinks: false, generator: { name: 'g', version: '1' } },
  package: { id, language: id.split(':')[0], name: id, slug: id.split(':')[1] },
  modules: [],
  symbols: [{ id: `${id}/index/A` }],
});
const git = (dir, ...args) => {
  const r = spawnSync('git', ['-C', dir, '-c', 'user.name=test', '-c', 'user.email=', ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

// A stand-in for Omega's driver: same flags and output layout, shards carry `git rev-parse HEAD`.
const FAKE_DRIVER = `
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const argv = process.argv.slice(2);
const out = argv[argv.indexOf('--out') + 1];
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const shard = (id) => ({ schemaVersion: 1, source: { id: 'omega', repo: 'future-agi/omega', commit, publicSourceLinks: false, generator: { name: 'g', version: '1' } },
  package: { id, language: id.split(':')[0], name: id, slug: id.split(':')[1] }, modules: [], symbols: [{ id: id + '/index/A' }] });
const write = (file, value) => { mkdirSync(join(out, file, '..'), { recursive: true }); writeFileSync(join(out, file), JSON.stringify(value) + '\\n'); };
write('typescript/omega-a.json', shard('typescript:omega-a'));
write('http/omega-web.openapi.json', { openapi: '3.1.0', paths: {} });
if (process.env.FAKE_SKIP_PYTHON) console.log('reference: SKIPPED python: python3 cannot import griffe');
else write('python/omega-p.json', shard('python:omega-p'));
`;

function fakeOmega() {
  const dir = tmp('omega-co-');
  git(dir, 'init', '-q');
  put(dir, 'scripts/reference/extract.mjs', FAKE_DRIVER);
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'extractor');
  return { dir, commit: git(dir, 'rev-parse', 'HEAD') };
}

test('skippedLanguages reads the driver SKIPPED lines', () => {
  const m = skippedLanguages('typescript: {}\nreference: SKIPPED python: no griffe here\nreference: 3 packages\n');
  assert.deepEqual([...m], [['python', 'no griffe here']]);
});

test('collectExtracted copies Omega model shards only', () => {
  const out = tmp('omega-out-');
  put(out, 'typescript/omega-a.json', omegaShard('typescript:omega-a', 'a'.repeat(40)));
  put(out, 'typescript/other.json', omegaShard('typescript:other', 'a'.repeat(40), 'someone/else'));
  put(out, 'http/omega-web.openapi.json', { openapi: '3.1.0' });
  const { files, notRendered } = collectExtracted(out);
  assert.deepEqual([...files.keys()], ['typescript/omega-a.json']);
  assert.deepEqual(notRendered, ['http/omega-web.openapi.json', 'typescript/other.json']);
});

test('the step writes the shards and index, removes stale Omega shards, keeps platform shards, and --check reproduces', () => {
  const { dir, commit } = fakeOmega();
  const data = tmp('omega-data-');
  put(data, 'python/futureagi.json', omegaShard('python:futureagi', 'b'.repeat(40), 'future-agi/futureagi-sdk'));
  put(data, 'typescript/omega-old.json', omegaShard('typescript:omega-old', 'c'.repeat(40)));
  const platformBefore = readFileSync(join(data, 'python/futureagi.json'), 'utf8');

  const r = syncOmegaReference({ omegaDir: dir, dataDir: data, omegaLock: { commit }, log: quiet });
  assert.deepEqual(r.diff.added.sort(), [OMEGA_INDEX, 'python/omega-p.json', 'typescript/omega-a.json']);
  assert.deepEqual(r.diff.removed, ['typescript/omega-old.json']);
  assert.equal(existsSync(join(data, 'typescript/omega-old.json')), false);
  assert.equal(readFileSync(join(data, 'python/futureagi.json'), 'utf8'), platformBefore);
  const index = JSON.parse(readFileSync(join(data, OMEGA_INDEX), 'utf8'));
  assert.equal(index.commit, commit);
  assert.deepEqual(index.notRendered, ['http/omega-web.openapi.json']);
  assert.deepEqual(index.packages.map((p) => [p.file, p.commit]), [['python/omega-p.json', commit], ['typescript/omega-a.json', commit]]);
  assert.equal(index.packages[1].sha256, sha256(readFileSync(join(data, 'typescript/omega-a.json'), 'utf8')));

  assert.equal(syncOmegaReference({ omegaDir: dir, dataDir: data, check: true, log: quiet }).differs, false);
  const noPython = { ...process.env, FAKE_SKIP_PYTHON: '1' }; // skipping Python on the same commit changes nothing
  assert.equal(syncOmegaReference({ omegaDir: dir, dataDir: data, check: true, env: noPython, log: quiet }).differs, false);
  assert.deepEqual(omegaDrift({ dataDir: data, omegaLock: { commit } }), []);
  const drift = omegaDrift({ dataDir: data, omegaLock: { commit: 'd'.repeat(40) } });
  assert.equal(drift.length, 1);
  assert.match(drift[0], new RegExp(`omega drift: 2 of 2 Omega shard\\(s\\).*pins \\(ddddddddd\\): 2 from ${commit.slice(0, 9)}`));

  // A new Omega commit: --check now differs, and nothing is written.
  put(dir, 'NOTE', 'x');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'next');
  const before = readFileSync(join(data, 'typescript/omega-a.json'), 'utf8');
  assert.equal(syncOmegaReference({ omegaDir: dir, dataDir: data, check: true, log: quiet }).differs, true);
  assert.equal(readFileSync(join(data, 'typescript/omega-a.json'), 'utf8'), before);
});

test('a skipped language keeps its committed shards, which then fail the drift check', () => {
  const { dir, commit } = fakeOmega();
  const data = tmp('omega-data-');
  const old = 'e'.repeat(40);
  put(data, 'python/omega-p.json', omegaShard('python:omega-p', old));
  syncOmegaReference({ omegaDir: dir, dataDir: data, env: { ...process.env, FAKE_SKIP_PYTHON: '1' }, log: quiet });
  const index = JSON.parse(readFileSync(join(data, OMEGA_INDEX), 'utf8'));
  assert.deepEqual(index.keptFromEarlierRun, ['python/omega-p.json']);
  assert.equal(index.packages.find((p) => p.file === 'python/omega-p.json').commit, old);
  assert.match(omegaDrift({ dataDir: data, omegaLock: { commit } }).join('\n'), /1 of 2 Omega shard\(s\).*1 from eeeeeeeee/);
});

test('a dirty checkout, a checkout without extractors and a path collision are refused', () => {
  const { dir } = fakeOmega();
  writeFileSync(join(dir, 'scripts/reference/extract.mjs'), `${FAKE_DRIVER}\n// edited\n`);
  assert.throws(() => syncOmegaReference({ omegaDir: dir, dataDir: tmp('omega-data-'), log: quiet }), /uncommitted changes/);
  assert.throws(() => syncOmegaReference({ omegaDir: tmp('not-omega-'), dataDir: tmp('omega-data-'), log: quiet }), /has no scripts\/reference\/extract\.mjs/);

  const data = tmp('omega-data-');
  put(data, 'typescript/omega-a.json', omegaShard('typescript:omega-a', 'b'.repeat(40), 'future-agi/traceAI'));
  const extracted = { files: new Map([['typescript/omega-a.json', { text: '{}' }]]), notRendered: [] };
  assert.throws(() => planOmega({ dataDir: data, extracted, info: { commit: 'a'.repeat(40), tree: 'b'.repeat(40) } }), /is not an Omega shard; refusing/);
});

test('drift: no Omega data passes; a missing index, an edited shard or a missing omega.lock.json fail', () => {
  const commit = 'a'.repeat(40);
  assert.deepEqual(omegaDrift({ dataDir: tmp('omega-data-'), omegaLock: null }), []);

  const data = tmp('omega-data-');
  put(data, 'cli/omega.json', omegaShard('cli:omega', commit));
  assert.match(omegaDrift({ dataDir: data, omegaLock: { commit } }).join('\n'), /but no omega-index\.json/);

  const text = readFileSync(join(data, 'cli/omega.json'), 'utf8');
  put(data, OMEGA_INDEX, { commit, packages: [{ file: 'cli/omega.json', sha256: sha256(text) }] });
  assert.deepEqual(omegaDrift({ dataDir: data, omegaLock: { commit } }), []);
  writeFileSync(join(data, 'cli/omega.json'), text.replace('index/A', 'index/B'));
  assert.match(omegaDrift({ dataDir: data, omegaLock: { commit } }).join('\n'), /differs from its sha256/);
  assert.match(omegaDrift({ dataDir: data, omegaLock: null }).join('\n'), /no omega\.lock\.json/);
});
