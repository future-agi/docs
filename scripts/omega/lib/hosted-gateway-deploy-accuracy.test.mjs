import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DOCS_DIR = path.join(ROOT, 'src/pages/docs');

test('deploy-any-agent guide qualifies framework zero-wrap verification tiers without claiming 13 established runtimes', () => {
  const deployGuide = fs.readFileSync(path.join(DOCS_DIR, 'omega/guides/deploy-any-agent.mdx'), 'utf8');
  assert.doesNotMatch(deployGuide, /13 supported agent runtimes/i);
  assert.match(deployGuide, /Framework deployment verification status/);
  assert.match(deployGuide, /Preview \(runtime-child verified with model stand-ins\)/);
  assert.match(deployGuide, /CrewAI[^\n]*Preview \/ In progress/);
});

test('gateway tools, connectors, and Virtual MCP docs mark Cloud unavailability and avoid hosted /v1/tools curl defaults', () => {
  const composio = fs.readFileSync(path.join(DOCS_DIR, 'omega/get-started/migrate/from-composio-and-arcade.mdx'), 'utf8');
  assert.match(composio, /Not yet available on Future AGI Cloud/);
  assert.doesNotMatch(composio, /On Future AGI Cloud, connect OAuth apps in Gateway/);

  const gatewayTools = fs.readFileSync(path.join(DOCS_DIR, 'omega/guides/ai-gateway-models-and-2k-tools.mdx'), 'utf8');
  assert.match(gatewayTools, /Not yet available on Future AGI Cloud/);
  assert.doesNotMatch(gatewayTools, /gateway\.futureagi\.com\/v1\/tools/);

  const apiTools = fs.readFileSync(path.join(DOCS_DIR, 'command-center/api/tools.mdx'), 'utf8');
  assert.match(apiTools, /Not yet available on Future AGI Cloud/);
  assert.doesNotMatch(apiTools, /gateway\.futureagi\.com\}\/v1\/tools/);

  const migrateIndex = fs.readFileSync(path.join(DOCS_DIR, 'omega/get-started/migrate/index.mdx'), 'utf8');
  assert.doesNotMatch(migrateIndex, /(?<!self-)hosted Gateway connector catalog/);
  assert.match(migrateIndex, /self-hosted Gateway connector catalog/);
});
