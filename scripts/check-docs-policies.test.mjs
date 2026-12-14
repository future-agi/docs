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

test('lintDocsPolicies blocks retired Settings, Gateway, and Usage & Billing menu paths outside formerly notes and quoted strings', () => {
  withTempDocs({
    'src/pages/docs/billing/bad.mdx': [
      'Open **Settings → Usage & Billing** to view invoices.',
      'Go to **Settings > AI Providers** to add a key.',
      'Connect Slack under **Settings > Integrations**.',
      'Create a key in **Gateway > API Keys** or **Gateway > MCP Tools**.',
      'Map models under **Agent Command Center > Settings > Model Mapping**.',
    ].join('\n'),
    'src/pages/docs/billing/ok.mdx': [
      'Open **Settings → Billing** (formerly **Settings → Usage & Billing**).',
      'Quoted backend message: `Connect GitHub in Settings > Integrations`.',
      'Go to **AI Gateway → Providers (BYOK)** and **AI Gateway → Gateway keys**.',
    ].join('\n'),
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.equal(violations.length, 5);
    assert.ok(violations.every((v) => v.rule === 'retired-ui-menu-path' && v.file === 'src/pages/docs/billing/bad.mdx'));
  });
});

test('lintDocsPolicies blocks billing labels and flows the Billing page does not render', () => {
  withTempDocs({
    'src/pages/docs/billing/bad.mdx': [
      'Go to **Settings → Billing → Advanced limits** and click **Add Budget**.',
      'Edit your cap in the **Credits & spend limit** panel.',
      'Switch to **Credit activity** to see each top-up.',
      'Click **Buy credits** to pay with Stripe Checkout.',
      'Invoices are under **Settings → Billing → History**.',
      'See [Managed credits](/docs/billing/guides/credits).',
    ].join('\n'),
    'src/pages/docs/billing/ok.mdx': [
      'Edit your cap under **Settings → Billing → Monthly Spend Limit**.',
      'Go to **Settings → Billing → Usage Budgets** and click **Add Budget**.',
      '**Invoice History** under **Settings → Billing** lists each period.',
      'Quoted UI string: `Buy credits`.',
    ].join('\n'),
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.equal(violations.length, 6);
    assert.ok(violations.every((v) => v.rule === 'unshipped-billing-ui' && v.file === 'src/pages/docs/billing/bad.mdx'));
  });
});

test('lintDocsPolicies blocks portal billing URLs that have no frontend route', () => {
  withTempDocs({
    'src/pages/docs/omega/guides/bad.mdx': [
      '"topUpUrl": "https://app.futureagi.com/billing/credits"',
      'Open `https://app.futureagi.com/billing/subscribe` to upgrade.',
    ].join('\n'),
    'src/pages/docs/omega/guides/ok.mdx': [
      '"topUpUrl": "https://app.futureagi.com/dashboard/settings/billing"',
      'Fund the daemon ledger via `POST /v1/billing/credits/topup`.',
    ].join('\n'),
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.equal(violations.length, 2);
    assert.ok(violations.every((v) => v.rule === 'retired-billing-portal-url' && v.file === 'src/pages/docs/omega/guides/bad.mdx'));
  });
});

test('self-hosting docs describe the current environment terminology and safe prerequisites', () => {
  const page = (relativePath) => fs.readFileSync(relativePath, 'utf8');
  const profiles = page('src/pages/docs/self-hosting/configuration/profiles.mdx');
  const reference = page('src/pages/docs/self-hosting/configuration/reference.mdx');
  const system = page('src/pages/docs/self-hosting/configuration/system.mdx');
  const telemetry = page('src/pages/docs/self-hosting/configuration/telemetry.mdx');
  const helm = page('src/pages/docs/self-hosting/helm.mdx');
  const checklist = page('src/pages/docs/self-hosting/production/checklist.mdx');
  const updater = page('src/pages/docs/self-hosting/production/upgrade-with-bin-update.mdx');
  const automatic = page('src/pages/docs/self-hosting/automatic-updates.mdx');
  const rollback = page('src/pages/docs/self-hosting/production/upgrades-rollback.mdx');
  const users = page('src/pages/docs/self-hosting/user-management.mdx');

  assert.match(profiles, /Hosted RL environment runs/);
  assert.match(reference, /RL environments in hosted sandboxes/);
  assert.match(telemetry, /RL environment runs started/);
  assert.doesNotMatch(profiles, /Hosted voice simulations run/);
  assert.doesNotMatch(reference, /Agent simulations in hosted sandboxes/);
  assert.doesNotMatch(reference, /simulation's scenarios/);
  assert.doesNotMatch(telemetry, /under Simulate/);

  assert.match(helm, /cosign 2\.5 or later/);
  assert.match(helm, /GitHub CLI \(`gh`\)/);
  assert.match(helm, /Helm 4 for OCI digest pulls/);
  assert.match(checklist, /--non-interactive/);
  assert.match(checklist, /FRONTEND_URL/);

  assert.match(updater, /future-agi-update-manifest\.json/);
  assert.match(updater, /manual upgrade steps/);
  assert.match(automatic, /both `future-agi-update-manifest\.json` and `future-agi-update-manifest\.sigstore\.json`/);
  assert.match(rollback, /Check the target release assets/);

  assert.match(system, /create_user/);
  assert.match(system, /--org <ORGANIZATION_ID>/);
  assert.doesNotMatch(system, /--org-id/);
  assert.doesNotMatch(users, /NO_STARTUP_DB_MUTATIONS=false.*manage\.py shell/);
});
