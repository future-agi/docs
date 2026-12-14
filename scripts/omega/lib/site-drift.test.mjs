import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkSiteDrift, siteOwnedPin } from './site-drift.mjs';

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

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
        },
        siteOwnedUpstream: {
          'deploy/stub': {
            source: 'docs/public-docs/deploy/stub.md',
            upstreamSha256: sha256(path.join(omegaDir, 'docs/public-docs/deploy/stub.md')),
            siteSha256: sha256(path.join(stagedDir, 'deploy/stub.mdx'))
          }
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

function driftFixture({ omegaDir, stagedDir }) {
  mkdirSync(path.join(omegaDir, 'docs/public-docs/memory'), { recursive: true });
  mkdirSync(path.join(stagedDir, 'memory'), { recursive: true });
  writeFileSync(path.join(omegaDir, 'docs/public-docs/memory/benchmarks.md'), '# Memory benchmarks\nUpstream text.\n');
  writeFileSync(path.join(stagedDir, 'memory/benchmarks.mdx'), '---\ntitle: "Memory benchmarks"\n---\nSite text.\n');
  const policyJson = {
    siteOwnedPages: ['memory/benchmarks'],
    siteOwnedReasons: { 'memory/benchmarks': 'Site keeps a shorter page than upstream docs/public-docs/memory/benchmarks.md.' }
  };
  const pin = siteOwnedPin({ omegaDir, slug: 'memory/benchmarks', pageBytes: readFileSync(path.join(stagedDir, 'memory/benchmarks.mdx')) });
  return { policyJson, pin };
}

test('checkSiteDrift passes a site-owned page whose upstream source and page match the reviewed pin', () => {
  withTempFixture(({ omegaDir, stagedDir }) => {
    const { policyJson, pin } = driftFixture({ omegaDir, stagedDir });
    assert.equal(pin.source, 'docs/public-docs/memory/benchmarks.md', 'falls back to docs/public-docs/<slug>.md without a sourcePath');
    const errors = checkSiteDrift({ omegaDir, stagedOmegaDir: stagedDir, policyJson: { ...policyJson, siteOwnedUpstream: { 'memory/benchmarks': pin } } });
    assert.deepEqual(errors, []);
  });
});

test('checkSiteDrift fails a site-owned page with an upstream source and no reviewed pin', () => {
  withTempFixture(({ omegaDir, stagedDir }) => {
    const { policyJson } = driftFixture({ omegaDir, stagedDir });
    const errors = checkSiteDrift({ omegaDir, stagedOmegaDir: stagedDir, policyJson });
    assert.ok(errors.some((e) => e.includes('"memory/benchmarks" differs from its upstream source') && e.includes('no reviewed siteOwnedUpstream pin')), errors.join('\n'));
  });
});

test('checkSiteDrift fails when the site page is edited after the pin', () => {
  withTempFixture(({ omegaDir, stagedDir }) => {
    const { policyJson, pin } = driftFixture({ omegaDir, stagedDir });
    writeFileSync(path.join(stagedDir, 'memory/benchmarks.mdx'), '---\ntitle: "Memory benchmarks"\n---\nSite text, edited.\n');
    const errors = checkSiteDrift({ omegaDir, stagedOmegaDir: stagedDir, policyJson: { ...policyJson, siteOwnedUpstream: { 'memory/benchmarks': pin } } });
    assert.ok(errors.some((e) => e.includes('site-owned "memory/benchmarks" changed after it was last reviewed')), errors.join('\n'));
    assert.ok(!errors.some((e) => e.includes('upstream "docs/public-docs/memory/benchmarks.md" changed')), 'upstream is unchanged');
  });
});

test('checkSiteDrift fails when the upstream source changes after the pin', () => {
  withTempFixture(({ omegaDir, stagedDir }) => {
    const { policyJson, pin } = driftFixture({ omegaDir, stagedDir });
    writeFileSync(path.join(omegaDir, 'docs/public-docs/memory/benchmarks.md'), '# Memory benchmarks\nUpstream fix.\n');
    const errors = checkSiteDrift({ omegaDir, stagedOmegaDir: stagedDir, policyJson: { ...policyJson, siteOwnedUpstream: { 'memory/benchmarks': pin } } });
    assert.ok(errors.some((e) => e.includes('upstream "docs/public-docs/memory/benchmarks.md" changed after site-owned "memory/benchmarks"')), errors.join('\n'));
  });
});

test('checkSiteDrift fails a reason that denies an existing upstream source, and stale pins', () => {
  withTempFixture(({ omegaDir, stagedDir }) => {
    const { policyJson, pin } = driftFixture({ omegaDir, stagedDir });
    const errors = checkSiteDrift({
      omegaDir,
      stagedOmegaDir: stagedDir,
      policyJson: {
        ...policyJson,
        siteOwnedReasons: { 'memory/benchmarks': 'Site-only memory guide: authored in docs repo with no upstream file in `docs/public-docs/`.' },
        siteOwnedUpstream: { 'memory/benchmarks': pin, 'guides/gone': { ...pin, source: 'docs/public-docs/guides/gone.md' } }
      }
    });
    assert.ok(errors.some((e) => e.includes('"memory/benchmarks" says the page has no upstream source')), errors.join('\n'));
    assert.ok(errors.some((e) => e.includes('siteOwnedUpstream pins "guides/gone", which is not in siteOwnedPages')), errors.join('\n'));
  });
});
