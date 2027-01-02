import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { lintDocsPolicies, staleSandboxRate } from './check-docs-policies.mjs';
import { applySiteNotes } from './omega/lib/site-notes.mjs';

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

test('export integration guides do not link unlisted destination cards and alert docs cover the three monitor channels', () => {
  for (const rel of ['src/pages/docs/integrations/export/cloud-storage.mdx', 'src/pages/docs/integrations/export/datadog.mdx']) {
    const txt = fs.readFileSync(rel, 'utf8');
    // PagerDuty is a live export integration (AI Gateway > Connectors); message queues are not enabled yet.
    assert.doesNotMatch(txt, /href="\/docs\/integrations\/export\/message-queues"/, `${rel}: export card for a destination not enabled in this release`);
  }
  const alerts = fs.readFileSync('src/pages/docs/observe/features/alerts.mdx', 'utf8')
    + '\n' + fs.readFileSync('src/pages/docs/observe/guides/setup-alerts.mdx', 'utf8');
  // Observe monitors deliver only Email, Slack and Webhook (src/lib/alert-channels.test.mjs).
  for (const ch of ['Slack', 'Webhook', 'Email']) {
    assert.ok(alerts.includes(ch), `alert docs cover channel kind ${ch}`);
  }
  const omegaInt = fs.readFileSync('src/pages/docs/integrations/omega.mdx', 'utf8');
  assert.ok(omegaInt.includes('FI_TRACES_URL') && omegaInt.includes('FI_BASE_URL'), 'omega integration docs explain endpoint precedence');
});

test('site shell excludes nav-hidden and unlisted top-level routes from sitemap/indexing and builds deterministic RSS', () => {
  const astroCfg = fs.readFileSync('astro.config.mjs', 'utf8');
  assert.ok(astroCfg.includes('nav-hidden.json'), 'astro.config.mjs excludes nav-hidden.json routes from sitemap');
  const layout = fs.readFileSync('src/layouts/DocsLayout.astro', 'utf8');
  assert.ok(layout.includes('nav-hidden.json'), 'DocsLayout honors nav-hidden.json for noindex/Pagefind');
  const feed = fs.readFileSync('src/pages/feed.xml.ts', 'utf8');
  assert.ok(feed.includes('release-notes.mdx') && !feed.includes('stat.mtime'), 'feed.xml builds deterministically from release-notes.mdx');
  const relNotes = fs.readFileSync('src/pages/docs/release-notes.mdx', 'utf8');
  assert.ok(relNotes.includes('/docs/omega/releases/1.0.0'), 'release-notes links Omega 1.0.0 release');
});

test('self-hosting reference, system, and troubleshooting agree on loopback binds and PEERDB_UI_PASSWORD', () => {
  for (const rel of [
    'src/pages/docs/self-hosting/configuration/reference.mdx',
    'src/pages/docs/self-hosting/configuration/system.mdx',
    'src/pages/docs/self-hosting/troubleshooting.mdx',
  ]) {
    const txt = fs.readFileSync(rel, 'utf8');
    assert.doesNotMatch(txt, /`peerdb`\s*\/\s*`peerdb`/, `${rel}: no stale peerdb/peerdb credential`);
    assert.ok(txt.includes('PEERDB_UI_PASSWORD'), `${rel}: cites PEERDB_UI_PASSWORD`);
  }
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

test('lintDocsPolicies checks fagi commands in prose inline code, not only code fences', () => {
  withTempDocs({
    // Phantom and upcoming commands presented as available in prose.
    'src/pages/docs/product/bad.mdx': 'Deploy any agent with `fagi deploy detect .`.\nRotate keys with `fagi agents secrets set`.\n',
    // A notice further down the page does not cover an earlier mention.
    'src/pages/docs/cli/late-notice.mdx': 'Plan with `fagi settings plan`.\n\nUpcoming CLI release (not in published 0.3.1): settings.\n',
    // Allowed: published commands, a notice above the mention, or a same-line upcoming / not-part-of note.
    'src/pages/docs/cli/ok.mdx': [
      'Run `fagi sim run` and `fagi eval suite`.',
      'Upcoming CLI release (not in published `@future-agi/cli` 0.3.1): settings as code.',
      'Then run `fagi settings plan --exit-code`.',
    ].join('\n'),
    'src/pages/docs/cli/same-line.mdx': 'Use `fagi agents push` (upcoming CLI release). `fagi deploy` is not part of `fagi`.\nPlain prose fagi deploy is not code.\n',
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    const got = violations.map((v) => `${v.file}:${v.line}:${v.message.split('`')[1]}`).sort();
    assert.deepEqual(got, [
      'src/pages/docs/cli/late-notice.mdx:1:fagi settings',
      'src/pages/docs/product/bad.mdx:1:fagi deploy',
      'src/pages/docs/product/bad.mdx:2:fagi agents',
    ]);
    assert.ok(violations.every((v) => v.rule === 'unverified-fagi-cli-command'));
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

test('lintDocsPolicies blocks retired Settings and Gateway menu paths while allowing live Settings → Usage & Billing', () => {
  withTempDocs({
    'src/pages/docs/billing/bad.mdx': [
      'Go to **Settings > AI Providers** to add a key.',
      'Connect Slack under **Settings > Integrations**.',
      'Create a key in **Gateway > API Keys** or **Gateway > MCP Tools**.',
      'Map models under **Agent Command Center > Settings > Model Mapping**.',
    ].join('\n'),
    'src/pages/docs/billing/ok.mdx': [
      'Open **Settings → Usage & Billing** for live consumption and **Settings → Billing** for invoices.',
      'Quoted backend message: `Connect GitHub in Settings > Integrations`.',
      'Go to **AI Gateway → Providers (BYOK)** and **AI Gateway → Gateway keys**.',
    ].join('\n'),
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.equal(violations.length, 4);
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

test('allows Claude OAuth Connected Accounts docs while rejecting legacy impersonation helpers and internal ticket IDs', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-policy-oauth-'));
  try {
    const file = path.join(dir, 'src/pages/docs/command-center/features/connected-accounts.mdx');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'Connect Claude (Pro / Max) via anthropic-oauth PKCE.\n');
    const allowed = lintDocsPolicies(dir).filter((v) => v.rule.startsWith('no-claude-oauth'));
    assert.deepEqual(allowed, []);

    const synthId = ['OME', '9999'].join('-');
    fs.writeFileSync(file, `Use ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK (${synthId}).\n`);
    const violations = lintDocsPolicies(dir);
    assert.ok(violations.some((v) => v.rule === 'no-claude-oauth'));
    assert.ok(violations.some((v) => v.rule === 'no-internal-ids'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('allows omega login claude --oauth docs while blocking legacy Claude Code impersonation prose', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-policy-claude-cli-'));
  try {
    const refDir = path.join(tmp, 'src/data/reference/cli');
    const docsDir = path.join(tmp, 'src/pages/docs/omega/reference/cli');
    fs.mkdirSync(refDir, { recursive: true });
    fs.mkdirSync(docsDir, { recursive: true });
    fs.writeFileSync(
      path.join(refDir, 'omega.json'),
      JSON.stringify({
        symbols: [
          {
            id: 'cli:omega/login/login',
            cli: { usage: ['omega login claude --oauth | omega login --reuse'] },
            doc: { markdown: '`claude --oauth` signs in with Claude OAuth PKCE.' },
          },
        ],
      }, null, 2),
    );
    fs.writeFileSync(
      path.join(docsDir, 'login.mdx'),
      'Run `omega login claude --oauth` to connect Claude.\n',
    );
    const allowed = lintDocsPolicies(tmp).filter((v) => v.rule.startsWith('no-claude-oauth'));
    assert.deepEqual(allowed, []);

    fs.writeFileSync(
      path.join(docsDir, 'bad.mdx'),
      'Enable Claude Code impersonation via ANTHROPIC_OAUTH_BETA_HEADER.\n',
    );
    const blocked = lintDocsPolicies(tmp).filter((v) => v.rule === 'no-claude-oauth');
    assert.equal(blocked.length, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('blocks legacy Anthropic impersonation helpers in src/data/reference JSON and internal IDs in docs', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-policy-ref-'));
  try {
    const refDir = path.join(tmp, 'src/data/reference/cli');
    const docsDir = path.join(tmp, 'src/pages/docs/omega/memory');
    fs.mkdirSync(refDir, { recursive: true });
    fs.mkdirSync(docsDir, { recursive: true });
    fs.writeFileSync(
      path.join(refDir, 'omega.json'),
      JSON.stringify({ symbols: [{ id: 'cli:omega/login', doc: { markdown: 'Uses ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK' } }] }, null, 2),
    );
    fs.writeFileSync(
      path.join(docsDir, 'sample.mdx'),
      'See OME-1234, NEW_WALL, and Meta-W-OPS for details.\n',
    );
    const violations = lintDocsPolicies(tmp);
    assert.ok(violations.some((v) => v.rule === 'no-claude-oauth-reference-data'), 'expected no-claude-oauth-reference-data');
    assert.ok(violations.some((v) => v.rule === 'no-internal-ids'), 'expected no-internal-ids');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('lintDocsPolicies fails on bare TrajectDB vs ClickHouse tail-ratio and 10x headlines', () => {
  withTempDocs({
    'src/pages/docs/omega/memory/benchmarks.mdx': [
      '**138.6× faster cold P95 than ClickHouse** (TrajectDB v1.12.0).',
      'TrajectDB is `207.2×` faster than ClickHouse.',
      'Cold GCS summary P95 for TrajectDB is 431.3 ms.',
      'TrajectDB is 4.8× faster than DuckDB.',
      'TrajectDB is 4.8x faster than DuckDB v2.0.1.',
      'The 138.6x (needle) tail ratio on TrajectDB v1.12.0.',
      '| NVMe rings | accelerate cold object-store P95 from `431.3 ms` down to `136.7 ms` |',
      'TrajectDB is 10x faster than ClickHouse.',
      'TrajectDB v1.4.0 is `10×` faster than ClickHouse.',
    ].join('\n'),
  }, (dir) => {
    const rules = lintDocsPolicies(dir).map((v) => `${v.line}:${v.rule}`);
    assert.deepEqual(rules, [
      '1:trajectdb-needle-tail-headline',
      '2:trajectdb-needle-tail-headline',
      '2:unlabelled-competitor-multiplier',
      '3:trajectdb-superseded-cold-gcs-p95',
      '4:unlabelled-competitor-multiplier',
      '5:unlabelled-competitor-multiplier',
      '6:trajectdb-needle-tail-headline',
      '7:trajectdb-superseded-cold-gcs-p95',
      '8:trajectdb-unsupported-10x-clickhouse',
      '8:unlabelled-competitor-multiplier',
      '9:trajectdb-unsupported-10x-clickhouse',
    ]);
  });
});

test('lintDocsPolicies allows labelled TrajectDB benchmark claims', () => {
  withTempDocs({
    'src/pages/docs/omega/guides/trajectdb.mdx': [
      '| Hot SSD, measured on `v1.4.0` | **`2.01×` 24-query median speedup** (`1.94×` 22-query median and `1.84×` P95 ex-`A5`/`A6`) vs unreleased ClickHouse master `26.12.1.1499` |',
      'Measured on TrajectDB `v1.4.0`: the aggregate `138.7×` tail ratio is driven by needle queries `A5` and `A6`.',
      '**`1.24×` faster post-ingest first-run P50** vs DuckDB `2.0.1` measured on `v1.12.0`.',
      'Cold GCS stateless P95 is 616.0 ms.',
    ].join('\n'),
  }, (dir) => {
    assert.deepEqual(lintDocsPolicies(dir), []);
  });
});

test('self-hosting rollout admission passes --cohort staff and avoids nonexistent Settings UUID claim', () => {
  const system = fs.readFileSync('src/pages/docs/self-hosting/configuration/system.mdx', 'utf8');
  assert.match(system, /omega_rollout allow console[\s\S]*--cohort staff/);
  assert.match(system, /studio_tab/);
  assert.doesNotMatch(system, /Settings → Organization/);
});

test('retired eval package installs fail outside the deprecations page, migration guides and release notes (OME-2164)', () => {
  withTempDocs({
    'src/pages/docs/evaluation/builtin/sample.mdx': [
      'pip install ai-evaluation',
      "python -m pip install -U 'agent-opt'",
      'pip install agent-simulate==0.1.3',
      'import { evaluate } from "@future-agi/ai-evaluation";',
      'python -m pip uninstall -y ai-evaluation',
      'python -m pip install agent-learning-kit==0.3.8',
      'import { evaluate } from "@future-agi/agent-learning-kit";',
    ].join('\n'),
    'src/pages/docs/deprecations.mdx': 'Migrate from `pip install agent-opt` to Agent Learning Kit.\n',
    'src/pages/docs/agent-learning-kit/migrate.mdx': 'npm uninstall @future-agi/ai-evaluation\n',
    'src/pages/docs/epoch/migrate-from-optimization.mdx': 'Code that ran pip install agent-opt keeps working.\n',
    'src/pages/docs/release-notes.mdx': 'pip install ai-evaluation shipped 1.1.0.\n',
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.deepEqual(
      violations.map((v) => `${v.file}:${v.line}:${v.rule}`),
      [1, 2, 3, 4].map((n) => `src/pages/docs/evaluation/builtin/sample.mdx:${n}:retired-eval-package`),
    );
  });
});

test('billing formulas with a markup variable fail; gateway 0% markup copy passes (OME-2164)', () => {
  withTempDocs({
    'src/pages/docs/falcon-ai/sample.mdx': [
      'Billed as (`(actual_cost_usd * markup) / $0.01`).',
      'credits = markup * cost',
      'cost = actual_cost_usd*markup',
      'AI Gateway: **`0%` markup** (BYOK & Managed).',
      'Falcon AI is billed in AI credits from the model cost of each turn.',
      'Set the *markup* value only on the gateway.',
      'Gateway model credits: *0% markup* (BYOK).',
      'No **markup** on BYOK.',
    ].join('\n'),
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.deepEqual(violations.map((v) => `${v.line}:${v.rule}`), ['1:public-markup-formula', '2:public-markup-formula', '3:public-markup-formula']);
  });
});

test('the legacy Simulate notice says Simulate was removed and points to RL environments and Epoch (OME-2164)', async () => {
  const notice = await import('../src/lib/simulate-deprecation.mjs');
  assert.equal(notice.SIMULATE_DEPRECATION_TITLE, 'Legacy: Simulate was removed');
  for (const text of [notice.simulateDeprecationHtml(), notice.simulateDeprecationMarkdown()]) {
    assert.doesNotMatch(text, /no earlier than|will be removed|are deprecated/i);
    assert.match(text, /\/docs\/environments\b/);
    assert.match(text, /\/docs\/epoch\b/);
  }
});

test('retired OME-2164 URLs redirect in one hop to a page that exists', () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const raw = fs.readFileSync(path.join(root, 'src/lib/redirects.ts'), 'utf8');
  const redirects = new Map([...raw.matchAll(/["']([^"']+)["']:\s*["']([^"']+)["']/g)].map(([, from, to]) => [from, to]));
  const expected = {
    '/docs/cookbook/environments/rl-trainer-ors': '/docs/environments/quickstart',
    '/docs/cookbook/environments/browser-cua-agent': '/docs/environments/quickstart',
    '/docs/cookbook/case-studies/kestrel-logistics-rl-policy-training': '/docs/environments/quickstart',
    '/cookbook/ai-evaluation/overview': '/docs/agent-learning-kit',
  };
  const pageExists = (route) => ['.mdx', '/index.mdx'].some((suffix) => fs.existsSync(path.join(root, `src/pages${route}${suffix}`)));
  for (const [from, to] of Object.entries(expected)) {
    assert.equal(redirects.get(from), to, from);
    assert.equal(redirects.has(to), false, `${to} must not redirect again`);
    assert.ok(pageExists(to), `${to} must be a page`);
    if (from.startsWith('/docs/')) assert.equal(pageExists(from), false, `${from} must be retired`);
  }
});

test('lintDocsPolicies fails on wrong Send to QA, Best of N and jury aggregation copy', () => {
  withTempDocs({
    'src/pages/docs/dataset/sample.mdx': [
      'Open the dataset **Data** tab, check rows, then click **Send to QA**.',
      'In the row selection toolbar, click **Send to QA**.',
      'Set `N > 1` candidate generations per row.',
      'Run `Best of N` generations to rank winners.',
      'Select **Majority vote**, **Unanimous**, or **Weighted average** aggregation.',
      'Combine evaluators into a **jury** (multi-judge consensus/majority vote).',
    ].join('\n'),
  }, (dir) => {
    const rules = lintDocsPolicies(dir).map((v) => v.rule);
    assert.deepEqual(rules, [
      'send-to-qa-data-tab',
      'send-to-qa-data-tab',
      'best-of-n-generates-candidates',
      'best-of-n-generates-candidates',
      'jury-aggregation-labels',
      'jury-aggregation-labels',
    ]);
  });
});

test('lintDocsPolicies allows the shipped Send to QA, Best of N and jury wording', () => {
  withTempDocs({
    'src/pages/docs/dataset/ok.mdx': [
      'In an experiment\'s results, select result rows and click **Send to QA** in the selection bar.',
      'Send to QA works on experiment result rows, not on the dataset Data tab.',
      'Best of N shows the best-scoring output per row from stored scores.',
      'Select **Weighted Average** (`weighted_avg`), **Average** (`avg`), **Minimum** (`min`), **Maximum** (`max`), or **Pass Rate** (`pass_rate`) aggregation.',
      'A swarm router can run a majority vote team pattern.',
    ].join('\n'),
  }, (dir) => {
    assert.deepEqual(lintDocsPolicies(dir), []);
  });
});

test('self-hosting pages give one code-executor model: no sandbox profile, built-in sandbox, working fallback or privileged executor', () => {
  withTempDocs({
    'src/pages/docs/self-hosting/sample.mdx': [
      'Set `COMPOSE_PROFILES=sandbox` to start code-executor.',
      'Standalone runs Python evals in its built-in sandbox.',
      'Set `CODE_EXECUTOR_LOCAL_FALLBACK=true` to run evals in the worker.',
      'In Distributed, `code-executor` runs with `privileged: true`.',
      'Setting `CODE_EXECUTOR_LOCAL_FALLBACK=true` has no effect.',
      '`code-executor` runs without `privileged: true`.',
      'Earlier releases started it with a `sandbox` profile; it is no longer needed.',
    ].join('\n'),
    'src/pages/docs/evaluation/sample.mdx': 'Egress is limited by Landlock in fallback mode.\n',
    'src/pages/docs/omega/sample.mdx': 'Run with COMPOSE_PROFILES=sandbox in this Omega example.\n',
  }, (dir) => {
    const found = lintDocsPolicies(dir).map((v) => `${v.file.split('/').at(-2)}:${v.rule}:${v.line}`).sort();
    assert.deepEqual(found, [
      'evaluation:selfhost-built-in-sandbox:1',
      'self-hosting:selfhost-built-in-sandbox:2',
      'self-hosting:selfhost-local-fallback:3',
      'self-hosting:selfhost-privileged-code-executor:4',
      'self-hosting:selfhost-sandbox-profile:1',
    ]);
  });
});

test('lintDocsPolicies fails on unshipped Leaderboards navigation and tab claims', () => {
  withTempDocs({
    'src/pages/docs/evaluation/sample.mdx': [
      '1. Open **Evaluate → Leaderboards** and select **Create leaderboard**.',
      '4. Open any experiment\'s **Leaderboard** tab to see how its runs rank.',
    ].join('\n'),
  }, (dir) => {
    const rules = lintDocsPolicies(dir).map((v) => v.rule);
    assert.deepEqual(rules, [
      'unshipped-leaderboards-ui',
      'unshipped-leaderboards-ui',
    ]);
  });
});

test('lintDocsPolicies allows unavailability notes for cross-dataset Leaderboards', () => {
  withTempDocs({
    'src/pages/docs/evaluation/ok.mdx': [
      'Cross-dataset **Leaderboards** are not yet available in the current Future AGI app UI.',
      'Use **Choose winner** on the experiment **Summary** tab.',
    ].join('\n'),
  }, (dir) => {
    assert.deepEqual(lintDocsPolicies(dir), []);
  });
});

test('lintDocsPolicies keeps FI_BASE_URL on the API and FI_TRACES_URL on the collector outside generated Omega pages', () => {
  withTempDocs({
    'src/pages/docs/observe/bad.mdx': [
      'For self-hosted tracing, set `FI_BASE_URL` to your own collector.',
      '```bash',
      'export FI_BASE_URL="http://localhost:4318"',
      '```',
    ].join('\n'),
    'src/pages/docs/observe/ok.mdx': [
      'Set `FI_BASE_URL` to the platform API and `FI_TRACES_URL` to the trace collector.',
      'export FI_BASE_URL="http://localhost:8000" FI_TRACES_URL="http://localhost:4318"',
      '# export FI_BASE_URL="http://localhost:4318"',
      'With fi-instrumentation-otel below 1.5.0, set `FI_BASE_URL` to the collector origin instead.',
      "Node's `@traceai/auto` agent reads only `FI_BASE_URL`: set `FI_BASE_URL` to the collector address.",
    ].join('\n'),
    'src/pages/docs/omega/generated.mdx': 'Set `FI_BASE_URL` to your own collector.',
  }, (dir) => {
    const violations = lintDocsPolicies(dir);
    assert.deepEqual(
      violations.map((v) => `${v.rule} ${v.file}:${v.line}`),
      ['fi-base-url-collector src/pages/docs/observe/bad.mdx:1', 'fi-base-url-collector src/pages/docs/observe/bad.mdx:3'],
    );
  });
});

test('retired sandbox rates are rejected without flagging deployments or snapshots', () => {
  assert.equal(staleSandboxRate('Deployments: $0.030/vCPU-h + $0.008/GiB-h.'), false);
  assert.equal(staleSandboxRate('Sandbox snapshots: $0.03/GB-mo.'), false);
  assert.equal(staleSandboxRate('Sandboxes & Deployments: $0.030/vCPU-h'), true);
  assert.equal(staleSandboxRate('Standard: $0.092/hr'), true);
  assert.equal(staleSandboxRate('Epochs: $0.00000222/s'), true);
  assert.deepEqual(lintDocsPolicies(), []);
});

test('the published rate card pairs each sandbox tier with both reference sizes', () => {
  const pricing = fs.readFileSync(new URL('../src/pages/docs/billing/reference/pricing.mdx', import.meta.url), 'utf8');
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

test('hosted provider sync notes disclose upcoming two-tier SDK support without altering pinned 1.7.0 metadata', () => {
  const slug = 'reference/packages/sandbox-hosted-provider';
  const original = 'npm install @future-agi/omega-sandbox-hosted-provider@1.5.0\n```\n\n## Entry points';
  const stats = () => ({ siteNotes: { applied: [], missing: [] } });
  const updated = applySiteNotes(slug, original, stats());
  assert.match(updated, /<Note title="Upcoming two-tier sandbox pricing SDK support">/);
  assert.match(updated, /Hosted Sandboxes are coming soon/);
  assert.match(updated, /Standard \(default: `\$0\.0014\/vCPU-h \+ \$0\.0011\/GiB-h`\)/);
  assert.match(updated, /Performance \(dedicated: `\$0\.0045\/vCPU-h \+ \$0\.0020\/GiB-h`, GPU extra\)/);
  assert.match(updated, /The pinned `1\.5\.0` and `1\.7\.0` snapshots differ\. The `hourlyComputeRateUsd` summary below quotes historical estimate constants from this page's source;/);
  assert.match(updated, /not\*\* included in those pinned snapshots/);
  assert.equal(applySiteNotes(slug, updated, stats()), updated);
  assert.equal(applySiteNotes('deploy', original, stats()), original);
  assert.equal(applySiteNotes(slug, '$0.048/vCPU-h + $0.015/GiB-h RAM + GPU', stats()), '$0.048/vCPU-h + $0.015/GiB-h RAM + GPU');
  const page = fs.readFileSync(new URL('../src/pages/docs/omega/' + slug + '.mdx', import.meta.url), 'utf8');
  assert.ok(page.includes('<Note title="Upcoming two-tier sandbox pricing SDK support">'));
  assert.ok(page.includes('$0.048/vCPU-h + $0.015/GiB-h RAM + GPU'));
  assert.doesNotMatch(page, /\$0\.030\/vCPU-h \+ \$0\.008\/GiB-h/);
  assert.doesNotMatch(page, /Active hosted sandbox billing on Future AGI uses two compute tiers/);
  assert.doesNotMatch(page, /latest published npm release is \*\*`1\.5\.0`\*\*|unreleased source snapshot \*\*`1\.7\.0`\*\*/i);
  const shard = JSON.parse(fs.readFileSync(new URL('../src/data/reference/typescript/omega-sandbox-hosted-provider.json', import.meta.url), 'utf8'));
  assert.equal(shard.package.status, 'stable');
  assert.equal(shard.package.registry.published, true);
  assert.equal(shard.package.registry.latest, '1.7.0');
  const rates = shard.symbols.find(symbol => symbol.name === 'SEALED_SANDBOX_PRICING');
  assert.doesNotMatch(rates.type.text, /perfVcpuPerHourUsd|perfRamPerGibHourUsd/);
  const profile = shard.symbols.find(symbol => symbol.name === 'SandboxMeteringProfile');
  assert.equal(profile.members.some(member => member.name === 'tier'), false);
});
