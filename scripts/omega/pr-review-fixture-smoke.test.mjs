import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('coding-pr-review-agent fixture repo tarball stages cleanly and passes git diff --stat + npm run test offline', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omega-pr-review-smoke-'));
  try {
    const repoDir = path.join(tmp, 'fixture-repo');
    const stageDir = path.join(tmp, 'sandbox-workspace');
    const tarball = path.join(tmp, 'pr-snapshot.tar.gz');
    fs.mkdirSync(repoDir, { recursive: true });
    fs.mkdirSync(stageDir, { recursive: true });

    const run = (cmd, args, cwd) =>
      execFileSync(cmd, args, {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com' },
      });

    run('git', ['init', '-b', 'main'], repoDir);
    fs.writeFileSync(
      path.join(repoDir, 'package.json'),
      JSON.stringify({ name: 'pr-fixture', version: '1.0.0', scripts: { test: 'node test.mjs' } }, null, 2),
    );
    fs.writeFileSync(path.join(repoDir, 'math.mjs'), 'export const add = (a, b) => a + b;\n');
    fs.writeFileSync(
      path.join(repoDir, 'test.mjs'),
      "import assert from 'node:assert/strict'; import { add } from './math.mjs'; assert.equal(add(2, 3), 5);\n",
    );
    run('git', ['add', '.'], repoDir);
    run('git', ['commit', '-m', 'base commit'], repoDir);

    run('git', ['checkout', '-b', 'feat/mul'], repoDir);
    fs.writeFileSync(path.join(repoDir, 'math.mjs'), 'export const add = (a, b) => a + b;\nexport const mul = (a, b) => a * b;\n');
    fs.writeFileSync(
      path.join(repoDir, 'test.mjs'),
      "import assert from 'node:assert/strict'; import { add, mul } from './math.mjs'; assert.equal(add(2, 3), 5); assert.equal(mul(2, 3), 6);\n",
    );
    run('git', ['add', '.'], repoDir);
    run('git', ['commit', '-m', 'add mul'], repoDir);

    run('tar', ['-czf', tarball, '-C', repoDir, '.'], tmp);
    run('tar', ['-xzf', tarball, '-C', stageDir], tmp);

    const diffStat = run('git', ['diff', '--stat', 'main...HEAD'], stageDir);
    assert.match(diffStat, /math\.mjs/, 'git diff --stat must include modified file');
    assert.match(diffStat, /test\.mjs/, 'git diff --stat must include updated test');

    const testOut = run('npm', ['run', 'test'], stageDir);
    assert.match(testOut, /node test\.mjs/, 'npm run test must execute cleanly offline');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
