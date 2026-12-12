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

test('retired sidebar steps fail even when they contain no URL', () => {
  withTempDocs({
    'src/pages/docs/cookbook/example.mdx': [
      'Go to **Agent Definition** under **Simulate** in the sidebar.',
      'Under **Simulate** in the sidebar, open **Personas**.',
      'Choose **Simulate** → **Personas**.',
      'Simulate → Scenarios',
      'Simulate → Run Simulation',
      'Under Simulate, choose Personas',
      'Open **RL Environments** → **Environment** → **Personas**.',
    ].join('\n'),
  }, (dir) => {
    const errors = lintDocsPolicies(dir);
    assert.deepEqual(errors.map(({ line }) => line), [1, 2, 3, 4, 5, 6]);
    assert.ok(errors.every(({ rule }) => rule === 'retired-simulate-sidebar'));
  });
});

test('start pages lead to Studio and every product is discoverable from Choose your path', () => {
  const docs = new URL('../src/pages/docs/', import.meta.url);
  const read = file => fs.readFileSync(new URL(file, docs), 'utf8');
  const start = 'get-started/choose-your-path.mdx';
  for (const file of ['index.mdx', start, 'omega/get-started/quickstart.mdx', 'omega/get-started/index.mdx', 'omega/tutorials/index.mdx']) {
    assert.match(read(file), /(?:href=\{?["']|\]\()\/docs\/omega\/components\/studio["')#]/, file);
  }
  const products = fs.readdirSync(new URL('product/', docs)).filter(file => file.endsWith('.mdx') && file !== 'index.mdx');
  const choices = read(start);
  for (const file of products) {
    const route = '/docs/product/' + file.slice(0, -4);
    assert.ok(choices.includes('href="' + route + '"') || choices.includes('](' + route + ')'), route);
  }
});
