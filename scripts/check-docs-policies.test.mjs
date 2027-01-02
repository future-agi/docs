import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { lintDocsPolicies, staleSandboxRate } from './check-docs-policies.mjs';
import { applySiteNotes } from './omega/lib/site-notes.mjs';

const read = file => fs.readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');

test('retired sandbox rates are rejected without flagging deployments or snapshots', () => {
  assert.equal(staleSandboxRate('Deployments: $0.030/vCPU-h + $0.008/GiB-h.'), false);
  assert.equal(staleSandboxRate('Sandbox snapshots: $0.03/GB-mo.'), false);
  assert.equal(staleSandboxRate('Sandboxes & Deployments: $0.030/vCPU-h'), true);
  assert.equal(staleSandboxRate('Standard: $0.092/hr'), true);
  assert.equal(staleSandboxRate('Epochs: $0.00000222/s'), true);
  assert.deepEqual(lintDocsPolicies(), []);
});

test('the published rate card pairs each sandbox tier with both reference sizes', () => {
  const pricing = read('pages/docs/billing/reference/pricing.mdx');
  for (const [tier, cpu, ram, small, large] of [
    ['Standard', '0.0014', '0.0011', '0.0072', '0.0144'],
    ['Performance', '0.0045', '0.0020', '0.0170', '0.0340'],
  ]) {
    const row = pricing.split('\n').find(line => line.startsWith('| ' + tier + ' '));
    for (const item of [cpu + '/vCPU-h', ram + '/GiB-h', small + '/hr', large + '/hr']) {
      assert.ok(row?.includes('$' + item), tier + ': ' + item);
    }
    assert.ok(pricing.includes('$' + (cpu / 3600).toFixed(8) + '/vCPU-s'));
    assert.ok(pricing.includes('$' + (ram / 3600).toFixed(8) + '/GiB-s'));
  }
});

test('hosted provider sync produces the same rates as the package and TypeScript references', () => {
  const slug = 'reference/packages/sandbox-hosted-provider';
  const original = '$0.030/vCPU-h + $0.008/GiB-h RAM + GPU';
  const updated = applySiteNotes(slug, original);
  assert.match(updated, /Standard.*0\.0014.*0\.0011.*Performance.*0\.0045.*0\.0020/);
  assert.equal(applySiteNotes(slug, updated), updated);
  assert.equal(applySiteNotes('deploy', original), original);
  assert.ok(read('pages/docs/omega/' + slug + '.mdx').includes(updated));
  const { symbols } = JSON.parse(read('data/reference/typescript/omega-sandbox-hosted-provider.json'));
  const hourly = symbols.find(symbol => symbol.name === 'hourlyComputeRateUsd');
  assert.ok(hourly.doc.summary.includes(updated));
  assert.ok(hourly.doc.markdown.includes(updated));
  const rates = symbols.find(symbol => symbol.name === 'SEALED_SANDBOX_PRICING');
  assert.match(rates.type.text, /cpuPerVcpuHourUsd: 0\.0014; ramPerGibHourUsd: 0\.0011;/);
});
