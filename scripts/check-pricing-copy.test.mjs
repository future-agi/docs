import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { lintPricingCopy } from './check-pricing-copy.mjs';

function withTempSrc(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pricing-copy-'));
  try {
    for (const [rel, content] of Object.entries(files)) {
      const full = path.join(dir, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
    }
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('lintPricingCopy passes on the repository src tree', () => {
  assert.deepEqual(lintPricingCopy(), []);
});

test('lintPricingCopy rejects 1.2x and 20% markup disclosures while ignoring non-pricing version strings', () => {
  withTempSrc({
    'src/pages/docs/billing/sample.mdx': 'RL environments charge 1.2× provider list price.\nEpochs add a 20% markup on model tokens.\n',
    'src/pages/docs/self-hosting/helm.mdx': 'Temporal 1.2x server over plain gRPC.\nCompression is 31.2× smaller.\n',
  }, (dir) => {
    const violations = lintPricingCopy(dir);
    assert.equal(violations.length, 2);
    assert.ok(violations.every((v) => v.rule === 'no-rl-markup-disclosure'));
  });
});

test('lintPricingCopy rejects false 0% markup / at-cost claims on RL environments while allowing AI Gateway BYOK', () => {
  withTempSrc({
    'src/pages/docs/billing/bad.mdx': 'RL environments bill model credits with 0% markup at-cost.\n',
    'src/pages/docs/billing/good.mdx': 'AI Gateway BYOK routing carries 0% pass-through markup.\nRL environments bill sandbox minutes + model credits.\n',
  }, (dir) => {
    const violations = lintPricingCopy(dir);
    assert.equal(violations.length, 1);
    assert.equal(violations[0].rule, 'no-false-zero-markup-on-rl');
    assert.ok(violations[0].file.endsWith('bad.mdx'));
  });
});
