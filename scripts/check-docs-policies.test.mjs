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

test('export integration guides do not link unlisted destination cards and alert docs cover all five channel kinds', () => {
  for (const rel of ['src/pages/docs/integrations/export/cloud-storage.mdx', 'src/pages/docs/integrations/export/datadog.mdx']) {
    const txt = fs.readFileSync(rel, 'utf8');
    assert.doesNotMatch(txt, /href="\/docs\/integrations\/export\/(?:pagerduty|message-queues)"/, `${rel}: unlisted export card`);
  }
  const alerts = fs.readFileSync('src/pages/docs/observe/features/alerts.mdx', 'utf8')
    + '\n' + fs.readFileSync('src/pages/docs/observe/guides/setup-alerts.mdx', 'utf8');
  for (const ch of ['Slack', 'Webhook', 'Email', 'PagerDuty', 'Dynatrace']) {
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
