import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { lintDocsPolicies } from './check-docs-policies.mjs';

function withTempDocs(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-policies-'));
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

test('lintDocsPolicies passes on the repository docs tree', () => {
  const violations = lintDocsPolicies();
  assert.deepEqual(violations, []);
});

test('lintDocsPolicies fails on Falcon AI per-turn credit claims', () => {
  withTempDocs({
    'src/pages/docs/falcon-ai/sample.mdx': 'Each message costs one AI credit in Falcon AI.\nAlso one credit per turn.\n',
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.equal(violations.length, 2);
    assert.ok(violations.every((v) => v.rule === 'falcon-ai-per-turn-credit'));
  });
});

test('lintDocsPolicies fails on deprecated classic Simulate routes', () => {
  withTempDocs({
    'src/pages/docs/guides/old-sim.mdx': [
      'Open /dashboard/simulate/agent-definitions to start.',
      'Or visit /dashboard/simulate/scenarios and /dashboard/simulate/test and /dashboard/simulate/personas.',
    ].join('\n'),
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.equal(violations.length, 2);
    assert.ok(violations.every((v) => v.rule === 'deprecated-classic-simulate-route'));
  });
});

test('lintDocsPolicies allows Environments routes and zero-token Falcon AI wording', () => {
  withTempDocs({
    'src/pages/docs/falcon-ai/ok.mdx': 'A turn with no tokens bills nothing (no usage event).\n',
    'src/pages/docs/environments/ok.mdx': 'Open /dashboard/simulate/environments/templates to browse.\n',
  }, (dir) => {
    assert.deepEqual(lintDocsPolicies(dir), []);
  });
});

test('lintDocsPolicies blocks unsafe API key sharing advice', () => {
  withTempDocs({
    'src/pages/docs/evaluation/bad.mdx': 'API keys are visible to the **Owner** role only. Ask an Owner to generate or share keys.\n',
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.equal(violations.length, 1);
    assert.equal(violations[0].rule, 'unsafe-api-key-sharing');
  });
});

test('lintDocsPolicies validates fagi CLI code fences against published 0.3.1 commands', () => {
  withTempDocs({
    'src/pages/docs/cli/bad.mdx': '```bash\nfagi deploy detect .\nfagi agents list\n```\n',
    'src/pages/docs/cli/upcoming.mdx': 'Upcoming CLI release (not in published 0.3.1).\n```bash\nfagi agents list\nfagi eval test\n```\n',
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.equal(violations.length, 2);
    assert.ok(violations.every((v) => v.rule === 'unverified-fagi-cli-command' && v.file === 'src/pages/docs/cli/bad.mdx'));
  });
});

test('lintDocsPolicies catches retired cookbook labels, stale SDK metric counts, and removed MCP tools', () => {
  withTempDocs({
    'src/pages/docs/cookbook/sample.mdx': 'Endpoint: https://app.futureagi.com:50051\nOpen Prototype → Experiment_RAG.\n',
    'src/pages/docs/sdk/evals/metrics/index.mdx': 'Browse all 76+ metrics.\n| `prompt_injection` | Guardrails | check |\n',
    'src/pages/docs/falcon-ai/reference/mcp-tools.mdx': 'The server has 92 tools.\n| `run_simulation` | Write | old | none |\n',
  }, (dir) => {
    const rules = new Set(lintDocsPolicies(dir).map((v) => v.rule));
    assert.ok(rules.has('retired-cookbook-label'));
    assert.ok(rules.has('sdk-local-metrics-drift'));
    assert.ok(rules.has('mcp-tools-catalog-drift'));
  });
});
