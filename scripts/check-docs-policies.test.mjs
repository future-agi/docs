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

test('lintDocsPolicies flags stale self-hosting code-executor privileged, built-in sandbox, sandbox profile, and local fallback claims', () => {
  withTempDocs({
    'src/pages/docs/self-hosting/stale.mdx': [
      'Distributed runs code-executor with privileged: true.',
      'Standalone uses a built-in sandbox for Python evals.',
      'Set COMPOSE_PROFILES=sandbox to enable nsjail.',
      'Set CODE_EXECUTOR_LOCAL_FALLBACK=true to run evals inside the worker.',
      'Set codeExecutor.localFallback=true in Helm values.',
    ].join('\n'),
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    const rules = violations.map((v) => v.rule);
    assert.deepEqual(rules, [
      'selfhost-code-executor-privileged',
      'selfhost-builtin-sandbox',
      'selfhost-sandbox-profile-active',
      'selfhost-code-executor-local-fallback',
      'selfhost-code-executor-local-fallback',
    ]);
  });
});

test('lintDocsPolicies allows accurate unprivileged code-executor descriptions and legacy notes', () => {
  withTempDocs({
    'src/pages/docs/self-hosting/good.mdx': [
      'code-executor runs without privileged: true (privileged: false with nsjail and seccomp).',
      'There is no built-in sandbox inside the app container.',
      'COMPOSE_PROFILES=sandbox is kept as a harmless legacy no-op.',
      'CODE_EXECUTOR_LOCAL_FALLBACK=true has no effect because the runtime always refuses local fallback.',
    ].join('\n'),
  }, (dir) => {
    assert.deepEqual(lintDocsPolicies(dir), []);
  });
});
