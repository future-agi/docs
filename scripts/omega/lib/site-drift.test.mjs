import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkSiteDrift } from './site-drift.mjs';

function withTempFixture(fn) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'site-drift-test-'));
  const omegaDir = path.join(dir, 'omega');
  const stagedDir = path.join(dir, 'staged');
  mkdirSync(path.join(omegaDir, 'packages/core/src'), { recursive: true });
  mkdirSync(path.join(omegaDir, 'docs/public-docs/deploy'), { recursive: true });
  mkdirSync(path.join(stagedDir, 'deploy'), { recursive: true });
  writeFileSync(path.join(omegaDir, 'packages/core/src/sample.ts'), 'line1\nline2\nline3\nline4\nline5\n');
  writeFileSync(path.join(omegaDir, 'docs/public-docs/deploy/stub.md'), '# Stub\nShort.\n');
  try {
    fn({ omegaDir, stagedDir });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('checkSiteDrift passes when siteOwnedPages is within ceiling, reasons are unique, and citations are in bounds', () => {
  withTempFixture(({ omegaDir, stagedDir }) => {
    writeFileSync(
      path.join(stagedDir, 'deploy/stub.mdx'),
      '---\nsourcePath: "docs/public-docs/deploy/stub.md"\n---\nSee `packages/core/src/sample.ts:2-4`.\n'
    );
    const errors = checkSiteDrift({
      omegaDir,
      stagedOmegaDir: stagedDir,
      policyJson: {
        siteOwnedPages: ['deploy/stub'],
        siteOwnedReasons: {
          'deploy/stub': 'upstream-stub: docs/public-docs/deploy/stub.md is a short stub.'
        }
      },
      maxSiteOwned: 10
    });
    assert.deepEqual(errors, []);
  });
});

test('checkSiteDrift rejects duplicate generic reasons, ceiling overflow, grown stubs, and invalid path:line citations', () => {
  withTempFixture(({ omegaDir, stagedDir }) => {
    writeFileSync(path.join(omegaDir, 'docs/public-docs/deploy/stub.md'), 'x'.repeat(2500));
    writeFileSync(
      path.join(stagedDir, 'deploy/stub.mdx'),
      '---\nsourcePath: "docs/public-docs/deploy/stub.md"\n---\nBad file `packages/core/src/missing.ts:10` and OOB `packages/core/src/sample.ts:99`.\n'
    );
    const errors = checkSiteDrift({
      omegaDir,
      stagedOmegaDir: stagedDir,
      policyJson: {
        siteOwnedPages: ['deploy/stub', 'deploy/other'],
        siteOwnedReasons: {
          'deploy/stub': 'upstream-stub: short stub',
          'deploy/other': 'upstream-stub: short stub'
        }
      },
      maxSiteOwned: 1
    });
    assert.ok(errors.some((e) => e.includes('exceeding ceiling')), 'flags ceiling overflow');
    assert.ok(errors.some((e) => e.includes('duplicates identical generic reason')), 'flags duplicated reason');
    assert.ok(errors.some((e) => e.includes('grew to 2500 bytes')), 'flags grown upstream stub');
    assert.ok(errors.some((e) => e.includes('missing upstream file')), 'flags missing cited file');
    assert.ok(errors.some((e) => e.includes('out-of-bounds line range')), 'flags OOB line number');
  });
});
