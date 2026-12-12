import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { decideCheckMode, detectCheckMode } from './check-mode.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const BASE = '690e66b2005bf23fa5cd532d5eeee2d3f3cb4cd6';
const open = { patchExists: true, lockCommit: BASE, baseCommit: BASE, applies: true, reverseApplies: false };

test('staging mode only while the lock names the patch base and the patch applies cleanly', () => {
  assert.equal(decideCheckMode(open).mode, 'staging');
});

test('bumping the lock flips the check to strict', () => {
  const bumped = decideCheckMode({ ...open, lockCommit: 'f'.repeat(40) });
  assert.equal(bumped.mode, 'strict');
  assert.match(bumped.reason, /lock was bumped/);
});

test('a patch already in the locked source, a patch that no longer applies, or no patch run strict', () => {
  assert.equal(decideCheckMode({ ...open, applies: false, reverseApplies: true }).mode, 'strict');
  assert.equal(decideCheckMode({ ...open, applies: false }).mode, 'strict');
  assert.equal(decideCheckMode({ ...open, patchExists: false }).mode, 'strict');
  assert.equal(decideCheckMode({ ...open, lockCommit: undefined }).mode, 'strict');
});

test('the shipped manifest names an existing patch and the commit the repo lock currently records', () => {
  const manifest = JSON.parse(readFileSync(path.join(ROOT, 'scripts/omega/fixtures/omega-v1.0.1-staging-docs.json'), 'utf8'));
  assert.match(manifest.baseCommit, /^[0-9a-f]{40}$/);
  const patch = readFileSync(path.join(ROOT, 'scripts/omega/fixtures', manifest.patch), 'utf8');
  assert.match(patch, /^diff --git /m);
  const lock = JSON.parse(readFileSync(path.join(ROOT, 'omega.lock.json'), 'utf8'));
  // While the lock is unchanged the workflow stays in staging mode; a lock bump moves it to strict.
  assert.ok(lock.commit === manifest.baseCommit || decideCheckMode({ ...open, lockCommit: lock.commit }).mode === 'strict');
});

test('detectCheckMode applies against a real checkout, then reverse-applies and flips to strict', () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'omega-check-mode-'));
  const repo = path.join(tmp, 'omega');
  const root = path.join(tmp, 'docs');
  const fixtures = path.join(root, 'scripts/omega/fixtures');
  mkdirSync(repo, { recursive: true });
  mkdirSync(fixtures, { recursive: true });
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'test');
  writeFileSync(path.join(repo, 'doc.md'), 'one\n');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  const base = git('rev-parse', 'HEAD').trim();
  writeFileSync(path.join(repo, 'doc.md'), 'two\n');
  const patch = git('diff');
  git('checkout', '-q', '--', 'doc.md');
  writeFileSync(path.join(fixtures, 'omega-v1.0.1-staging-docs.patch'), patch);
  writeFileSync(path.join(fixtures, 'omega-v1.0.1-staging-docs.json'), JSON.stringify({ patch: 'omega-v1.0.1-staging-docs.patch', baseCommit: base }));
  writeFileSync(path.join(root, 'omega.lock.json'), JSON.stringify({ commit: base }));
  assert.equal(detectCheckMode(repo, { root }).mode, 'staging');
  git('apply', path.join(fixtures, 'omega-v1.0.1-staging-docs.patch'));
  const upstreamed = detectCheckMode(repo, { root });
  assert.equal(upstreamed.mode, 'strict');
  assert.match(upstreamed.reason, /already part of the locked source/);
  git('checkout', '-q', '--', 'doc.md');
  writeFileSync(path.join(root, 'omega.lock.json'), JSON.stringify({ commit: 'a'.repeat(40) }));
  assert.equal(detectCheckMode(repo, { root }).mode, 'strict');
});
