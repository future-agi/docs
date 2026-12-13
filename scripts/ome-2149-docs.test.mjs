import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docs = (...parts) => path.join(ROOT, 'src/pages/docs', ...parts);
const read = (...parts) => fs.readFileSync(docs(...parts), 'utf8');

const BILLING_PAGES = [
  ['billing', 'reference', 'pricing.mdx'],
  ['billing', 'concepts', 'what-you-are-billed-for.mdx'],
  ['billing', 'reference', 'capabilities.mdx'],
  ['admin-settings', 'usage-summary.mdx'],
];

const RETIRED_PRODUCT_RE = /(?:ai-evaluation|@future-agi\/ai-evaluation|agent-opt|agent-simulate|fi\.evals|fi\.opt|\bSimulate\b|\bOptimization\b|voice_sim|Text Simulation|Voice Simulation)/;
const INTERNAL_RL_MARKUP_RE = /(?:1\.2\s*[x×]|20%\s*(?:model\s*)?markup|markup\s+of\s+20%|\b0(?:\.0)?%\b\s*-?\s*markup|\bat[- ]cost\b)/i;

test('OME-2149 billing pages describe RL environments and Epoch with sandbox minutes plus model credits', () => {
  const pricing = read('billing', 'reference', 'pricing.mdx');
  const billed = read('billing', 'concepts', 'what-you-are-billed-for.mdx');

  assert.match(pricing, /RL environments and Epoch/);
  assert.match(pricing, /Sandbox minutes \+ model credits/);
  assert.match(billed, /RL environments and Epoch/);
  assert.match(billed, /Sandbox minutes \+ model credits/);
  const rlCopy = [pricing, billed]
    .flatMap((source) => source.split('\n'))
    .filter((line) => /RL environment|RL environments and Epoch/i.test(line))
    .join('\n');
  assert.doesNotMatch(rlCopy, INTERNAL_RL_MARKUP_RE);
});

test('OME-2149 changed billing pages do not retain retired product names or meters', () => {
  for (const page of BILLING_PAGES) {
    const source = read(...page);
    assert.doesNotMatch(source, RETIRED_PRODUCT_RE, page.join('/'));
  }
});

test('OME-2149 changed links use the current headings', () => {
  const marketplace = read('billing', 'guides', 'google-cloud-marketplace.mdx');
  const connectedAccounts = read('command-center', 'features', 'connected-accounts.mdx');
  const controlSpend = read('billing', 'guides', 'control-spend.mdx');
  const firstRequest = read('get-started', 'route-your-first-llm-request.mdx');

  assert.doesNotMatch(marketplace, /control-spend#read-the-usage-overview/);
  assert.match(marketplace, /control-spend#read-the-unified-usage-summary/);
  assert.doesNotMatch(connectedAccounts, /route-your-first-llm-request#1-create-your-api-key/);
  assert.match(connectedAccounts, /route-your-first-llm-request#1-create-your-gateway-api-key/);
  assert.doesNotMatch(marketplace + connectedAccounts, /#self-hosted-limits/);
  assert.match(controlSpend, /^## Read the unified Usage Summary/m);
  assert.match(firstRequest, /^## 1\. Create your gateway API key/m);
});
