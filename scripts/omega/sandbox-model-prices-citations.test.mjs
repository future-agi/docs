import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OMEGA_DIR = process.env.OMEGA_REPO
  ? path.resolve(process.env.OMEGA_REPO)
  : path.resolve(ROOT, '..', 'omega');

const LOCK = JSON.parse(fs.readFileSync(path.join(ROOT, 'omega.lock.json'), 'utf8'));
const EXPECTED_FULL_SHA = LOCK.commit;
const EXPECTED_SHORT_SHA = EXPECTED_FULL_SHA.slice(0, 12);

const UPDATED_PAGES = [
  'src/pages/docs/omega/deploy/typescript-agent.mdx',
  'src/pages/docs/omega/get-started/quickstart.mdx',
  'src/pages/docs/omega/how-to/tools/use-the-omega-hub.mdx',
  'src/pages/docs/omega/integrations/tools/hosted-sandboxes.mdx',
  'src/pages/docs/omega/integrations/tools/sandboxes.mdx',
  'src/pages/docs/omega/tutorials/index.mdx',
];

test('updated site-owned Omega pages align GitHub blob links and footers with omega.lock.json', () => {
  for (const rel of UPDATED_PAGES) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!content.includes('8344da3f'), `${rel} still contains superseded 8344da3f commit references`);
    assert.ok(content.includes(EXPECTED_SHORT_SHA), `${rel} should reference ${EXPECTED_SHORT_SHA}`);
    const blobs = [...content.matchAll(/https:\/\/github\.com\/future-agi\/omega\/blob\/([0-9a-f]{40})\//g)];
    assert.ok(blobs.length > 0, `${rel} should contain at least one GitHub blob link`);
    for (const match of blobs) {
      assert.equal(match[1], EXPECTED_FULL_SHA, `${rel} has mismatched blob commit ${match[1]}`);
    }
  }
});

test('model-prices page cites real Omega pricing modules', () => {
  const content = fs.readFileSync(path.join(ROOT, 'src/pages/docs/omega/reference/model-prices.mdx'), 'utf8');
  assert.ok(!content.includes('packages/core/src/model-pricing.ts'), 'nonexistent model-pricing.ts path must not be cited');
  assert.ok(content.includes('packages/core/src/model-list-prices.ts'));
  assert.ok(content.includes('packages/core/src/spend-budget.ts'));
  assert.ok(content.includes('packages/studio-protocol/src/prices.ts'));
  assert.ok(content.includes('packages/core/src/index.ts'));
  assert.ok(content.includes('OMEGA_KNOWN_MODEL_PRICES'));
  assert.ok(content.includes('OMEGA_MODEL_LIST_PRICES'));
  for (const vendor of ['Vertex AI', 'OpenAI', 'Anthropic', 'Google Gemini', 'DeepSeek', 'OpenRouter']) {
    assert.ok(content.includes(vendor), `model-prices.mdx should list covered vendor ${vendor}`);
  }
  for (const absent of ['Groq', 'Mistral', 'xAI', 'Bedrock', 'Azure OpenAI', 're-exported via']) {
    assert.ok(!content.includes(absent), `model-prices.mdx must not claim unsupported/incorrect ${absent}`);
  }
});

test('sandboxes and hosted-sandboxes pages cite verified bc8e9df8 line ranges', () => {
  const sandboxes = fs.readFileSync(path.join(ROOT, 'src/pages/docs/omega/integrations/tools/sandboxes.mdx'), 'utf8');
  assert.ok(sandboxes.includes('packages/core/src/sandbox.ts:6376-6398'));
  assert.ok(sandboxes.includes('packages/core/src/sandbox.ts#L1992-L2034'));
  assert.ok(sandboxes.includes('packages/sandbox-hosted-provider/src/provider.ts#L330-L343'));
  assert.ok(sandboxes.includes('packages/core/src/harness-os/machine/machine-exec-provider.ts:401-445'));
  assert.ok(sandboxes.includes('packages/core/src/harness-os/sandbox/exec.ts:301-322'));
  assert.ok(sandboxes.includes('packages/sandbox-hosted-provider/src/e2b.ts#L31-L107'));
  assert.ok(!sandboxes.includes('e2b.ts#L31-L108'));

  const hosted = fs.readFileSync(path.join(ROOT, 'src/pages/docs/omega/integrations/tools/hosted-sandboxes.mdx'), 'utf8');
  assert.ok(hosted.includes('packages/sandbox-hosted-provider/src/daytona.ts:141-158'));
  assert.ok(hosted.includes('packages/sandbox-hosted-provider/src/daytona.ts:189-201'));
  assert.ok(hosted.includes('packages/sandbox-hosted-provider/src/shell.ts:194-231'));
  assert.ok(hosted.includes('packages/sandbox-hosted-provider/src/provider.ts:330-343'));
});

test('referenced files and line bounds exist when an Omega checkout is present', { skip: !fs.existsSync(OMEGA_DIR) }, () => {
  for (const rel of [...UPDATED_PAGES, 'src/pages/docs/omega/reference/model-prices.mdx']) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const match of content.matchAll(/https:\/\/github\.com\/future-agi\/omega\/blob\/[0-9a-f]+\/([^)#\s]+)(?:#L(\d+)(?:-L(\d+))?)?/g)) {
      const target = path.join(OMEGA_DIR, match[1]);
      assert.ok(fs.existsSync(target), `${rel} links missing omega path ${match[1]}`);
      if (match[2]) {
        const lineCount = fs.readFileSync(target, 'utf8').split('\n').length;
        const endLine = Number(match[3] || match[2]);
        assert.ok(endLine <= lineCount, `${rel} cites ${match[1]}#L${match[2]}-L${endLine} past EOF (${lineCount})`);
      }
    }
    for (const match of content.matchAll(/(packages\/[A-Za-z0-9_\/.-]+\.(?:ts|tsx|mjs|js)):(\d+)(?:-(\d+))?/g)) {
      const target = path.join(OMEGA_DIR, match[1]);
      assert.ok(fs.existsSync(target), `${rel} cites missing omega source ${match[1]}`);
      const lineCount = fs.readFileSync(target, 'utf8').split('\n').length;
      const endLine = Number(match[3] || match[2]);
      assert.ok(endLine <= lineCount, `${rel} cites ${match[1]}:${match[2]}-${endLine} past EOF (${lineCount})`);
    }
  }
});
