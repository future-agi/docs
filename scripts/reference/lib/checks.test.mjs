import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localPathIn, quickCheck } from './checks.mjs';
import { finalizeShard, sha256, stableStringify } from './model.mjs';

const commit = 'b'.repeat(40);
const shard = (extra = {}) => finalizeShard({
  schemaVersion: 1,
  source: { id: 'src', repo: 'o/r', commit, publicSourceLinks: true, generator: { name: 'g', version: '1' } },
  package: { id: 'python:p', language: 'python', name: 'p', slug: 'p', project: 'python', summary: 's' },
  modules: [{ id: 'python:p/index', slug: 'index', importPath: 'p' }],
  symbols: [{ id: 'python:p/index/A', name: 'A', slug: 'A', kind: 'class', module: 'python:p/index', ...extra }],
});
function setup(sh, lockPatch = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'chk-'));
  mkdirSync(join(dir, 'python'));
  const text = stableStringify(sh);
  writeFileSync(join(dir, 'python/p.json'), text);
  writeFileSync(join(dir, 'platform-index.json'), stableStringify({ packages: [{ file: 'python/p.json', sha256: sha256(text), source: 'src' }] }));
  const lock = { sources: { src: { commit } }, inputs: { swagger: { sha256: 'a'.repeat(64) }, mcp: { sha256: 'a'.repeat(64) } }, ...lockPatch };
  return { dir, lock };
}

test('a consistent data set passes', () => {
  const { dir, lock } = setup(shard());
  assert.deepEqual(quickCheck({ lock, dataDir: dir }), []);
});
test('dangling link, wrong lock commit, and schema errors are reported', () => {
  const { dir, lock } = setup(shard({ type: { text: 'B', refs: [{ start: 0, end: 1, target: 'python:p/index/B' }] } }), { sources: { src: { commit: 'c'.repeat(40) } } });
  const out = quickCheck({ lock, dataDir: dir }).join('\n');
  assert.match(out, /python:p\/index\/B, which does not exist/);
  assert.match(out, /commit differs from the lock/);
});
test('case-insensitive route collisions fail', () => {
  const sh = shard();
  sh.symbols.push({ ...sh.symbols[0], id: 'python:p/index/a', name: 'a', slug: 'a' });
  const { dir, lock } = setup(sh);
  assert.match(quickCheck({ lock, dataDir: dir }).join('\n'), /route collision/);
});
test('a tampered shard fails the index hash', () => {
  const { dir, lock } = setup(shard());
  writeFileSync(join(dir, 'python/p.json'), stableStringify(shard({ doc: { summary: 'x' } })));
  assert.match(quickCheck({ lock, dataDir: dir }).join('\n'), /sha256 differs/);
});
test('a local absolute path in a shard fails', () => {
  const { dir, lock } = setup(shard({ source: { path: 'pkg//' + 'Users/someone/x.py' } }));
  assert.match(quickCheck({ lock, dataDir: dir }).join('\n'), /local absolute path/);
});
test('a local path mentioned in documentation text passes', () => {
  const doc = { summary: 'Canonicalize a path.', markdown: 'Kernel policies match REAL paths, so `/tmp/ws` must\nbecome `/private/tmp/ws` on macOS; `/Users/x` and `/home/x` too.' };
  const sh = shard({ doc, signatures: [{ text: { text: "root(dir: string = '/var/folders/x/')" } }] });
  const { dir, lock } = setup(sh);
  assert.deepEqual(quickCheck({ lock, dataDir: dir }), []);
  assert.equal(localPathIn(sh), null);
});
test('a local absolute path in a structural field fails', () => {
  for (const extra of [{ source: { path: '/Users/someone/repo/x.py', line: 3 } }, { source: { path: 'pkg/x.py', url: 'file:///private/tmp/x/pkg/x.py' } }, { usages: { docs: [{ title: 'T', url: '/home/me/docs/x', how: 'mention' }] } }]) {
    const { dir, lock } = setup(shard(extra));
    assert.match(quickCheck({ lock, dataDir: dir }).join('\n'), /local absolute path \((path|url)\)/);
  }
});
test('an id or URL segment named like a home directory is not a local path', () => {
  assert.equal(localPathIn({ id: 'python:p/home/Page', url: 'https://example.com/home/x', path: 'src/home/x.py' }), null);
  assert.equal(localPathIn({ id: 'python:/home/me/p' }), 'id: python:/home/me/p');
});
test('denied text in a shard fails the quick check (OME-2569)', () => {
  const { dir, lock } = setup(shard({ doc: { summary: 's', markdown: 'It impersonates the first-party CLI and is a documented ToS gray area.' }, type: { text: '"You are Claude Code."' } }));
  const out = quickCheck({ lock, dataDir: dir }).join('\n');
  assert.match(out, /python\/p\.json: denied text at python:p\/index\/A: impersonation-wording/);
  assert.match(out, /denied text at python:p\/index\/A: claude-code-system-identity/);
  assert.match(out, /denied text at python:p\/index\/A: tos-gray-area/);
});
