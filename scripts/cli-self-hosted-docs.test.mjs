import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readDoc(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

test('self-hosted CLI auth documents the 0.3.1 fallback and safe headless path', () => {
  const page = readDoc('src/pages/docs/cli/install-and-auth.mdx');
  assert.match(page, /In [`']?@future-agi\/cli[`']? 0\.3\.1 a failed login can leave the profile unsaved/);
  assert.match(page, /fagi auth login --insecure-file-store --profile self-hosted --base-url "\$FI_BASE_URL"/);
  assert.match(page, /fagi doctor --offline/);
  assert.ok(page.indexOf('To save a profile on headless Linux') < page.indexOf('On a desktop with an OS keychain'));
});

test('gateway guard walkthrough names the self-hosted logging prerequisites', () => {
  const page = readDoc('src/pages/docs/cli/test-gateway-guards.mdx');
  assert.match(page, /logging\.request_logging\.enabled: true/);
  assert.match(page, /control_plane\.url/);
  assert.match(page, /Gateway log storage/);
  assert.match(page, /no new gateway request was observed/);
});

test('cost analytics explains why stored logs are required', () => {
  const page = readDoc('src/pages/docs/command-center/features/cost-tracking.mdx');
  assert.match(page, /aggregate stored request logs/);
  assert.match(page, /logging\.request_logging\.enabled/);
  assert.match(page, /Gateway log storage/);
  assert.match(page, /Enabling storage does not restore skipped rows/);
});
