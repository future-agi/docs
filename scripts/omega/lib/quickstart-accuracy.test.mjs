import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DOCS_DIR = path.join(ROOT, 'src/pages/docs');

function walkMdx(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMdx(full, out);
    else if (entry.name.endsWith('.mdx')) out.push(full);
  }
  return out;
}

test('no docs page instructs users to import unshipped fi.fleet or nonexistent omega CLI/SDK packages', () => {
  const forbidden = [
    { label: 'fi.fleet', re: /\bfi\.fleet\b/ },
    { label: '@future-agi/omega-cli', re: /@future-agi\/omega-cli\b/ },
    { label: 'omega login --url', re: /\bomega\s+login\s+--url\b/ },
    { label: 'omega runs tail', re: /\bomega\s+runs\s+tail\b/ },
    { label: 'POST /workspace/runs', re: /\bPOST\s+[^\n]*\/workspace\/runs\b/ },
    { label: 'pip install futureagi-omega', re: /\bpip\s+install\s+futureagi-omega\b/ },
    { label: 'npm install @futureagi/omega', re: /\bnpm\s+(?:i|install)\s+@futureagi\/omega\b/ },
    { label: 'from omega import Sandbox', re: /\bfrom\s+omega\s+import\s+Sandbox\b/ },
    { label: 'Sandbox.create(..., memory_gb=...)', re: /Sandbox\.create\([^\n]*\bmemory_gb\s*=/ },
  ];
  const offenders = [];
  for (const file of walkMdx(DOCS_DIR)) {
    const rel = path.relative(DOCS_DIR, file);
    if (rel === 'product/console.mdx' || rel === 'product/sandboxes.mdx') continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const { label, re } of forbidden) {
      if (re.test(text)) offenders.push(`${rel}: ${label}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('Console and Fleet quickstarts separate /omega/api key-pair auth from direct Omega EE bearer auth', () => {
  const consoleDoc = fs.readFileSync(path.join(DOCS_DIR, 'product/console.mdx'), 'utf8');
  assert.match(consoleDoc, /X-Api-Key` and `X-Secret-Key/);
  assert.match(consoleDoc, /createFleetClient/);
  assert.match(consoleDoc, /from omega_client import FleetClient/);
  assert.match(consoleDoc, /omega fleet invoke [^\n]*--workspace/);
  assert.match(consoleDoc, /does \*\*not\*\* export `OmegaClient`/);

  for (const rel of [
    'omega/guides/cli-and-tui-power-guide.mdx',
    'omega/guides/deploy-any-agent.mdx',
    'omega/get-started/migrate/from-modal-e2b-daytona-sandbox.mdx',
    'omega/get-started/migrate/from-pydantic-ai.mdx',
  ]) {
    const text = fs.readFileSync(path.join(DOCS_DIR, rel), 'utf8');
    assert.doesNotMatch(text, /app\.futureagi\.com\/omega\/api/, `${rel} must not point Fleet/Sandbox quickstarts at app.futureagi.com/omega/api`);
  }
});

test('Sandboxes product page and Omega quickstart match published current Omega packages and 0.9.0/0.4.0 boundaries', () => {
  const sandboxesDoc = fs.readFileSync(path.join(DOCS_DIR, 'product/sandboxes.mdx'), 'utf8');
  assert.match(sandboxesDoc, /pip install omega-client/);
  assert.match(sandboxesDoc, /from omega_client\.sandbox import Sandbox/);
  assert.match(sandboxesDoc, /memory_mb=4096/);
  assert.match(sandboxesDoc, /@future-agi\/omega-sandbox-hosted-provider/);
  assert.match(sandboxesDoc, /omega sandbox create[^\n]*--provider omega/);
  assert.match(sandboxesDoc, /Published `futureagi` \(`0\.9\.0` on PyPI\)/);

  const quickstart = fs.readFileSync(path.join(DOCS_DIR, 'omega/get-started/quickstart.mdx'), 'utf8');
  const cloneIdx = quickstart.indexOf('git clone https://github.com/future-agi/omega');
  assert.ok(cloneIdx > 0, 'quickstart.mdx has clone section');
  const npmSection = quickstart.slice(0, cloneIdx);
  assert.ok(npmSection.includes('omega --version') && npmSection.includes('```text\n1.x.y\n```'));
  assert.doesNotMatch(npmSection, /```text\n\d+\.\d+\.\d+\n```/);
  assert.match(quickstart, /Standalone npm projects vs\. source checkout/);
});
