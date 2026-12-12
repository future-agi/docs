import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function resolveTracesBase(env) {
  return (env.FI_TRACES_URL?.trim() || env.FI_BASE_URL?.trim() || 'https://api.futureagi.com').replace(/\/+$/, '');
}

test('3-case endpoint resolution: FI_TRACES_URL overrides FI_BASE_URL, which overrides Cloud default', () => {
  assert.equal(
    resolveTracesBase({ FI_TRACES_URL: 'http://localhost:4318/', FI_BASE_URL: 'https://api.futureagi.com' }),
    'http://localhost:4318',
  );
  assert.equal(
    resolveTracesBase({ FI_TRACES_URL: '   ', FI_BASE_URL: 'https://custom.example.com/' }),
    'https://custom.example.com',
  );
  assert.equal(
    resolveTracesBase({}),
    'https://api.futureagi.com',
  );
});

test('Apollo example instrumentation.mjs reads FI_TRACES_URL before FI_BASE_URL and default', () => {
  const src = read('examples/frameworks/apollo-graphql/instrumentation.mjs');
  assert.match(src, /process\.env\.FI_TRACES_URL\?\.trim\(\)\s*\|\|\s*process\.env\.FI_BASE_URL\?\.trim\(\)\s*\|\|\s*"https:\/\/api\.futureagi\.com"/);
});

test('Open Agent Spec pins fi-instrumentation-otel>=1.5.0 and framework prose names FI_TRACES_URL', () => {
  const oas = read('src/pages/docs/integrations/frameworks/open-agent-spec.mdx');
  assert.match(oas, /fi-instrumentation-otel>=1\.5\.0/);
  assert.doesNotMatch(oas, /fi-instrumentation-otel>=1\.2\.2/);

  for (const rel of [
    'src/pages/docs/integrations/frameworks/open-agent-spec.mdx',
    'src/pages/docs/integrations/frameworks/graphite.mdx',
    'src/pages/docs/integrations/frameworks/mirascope.mdx',
    'src/pages/docs/integrations/frameworks/eve.mdx',
  ]) {
    const text = read(rel);
    assert.ok(text.includes('FI_TRACES_URL'), `${rel} documents FI_TRACES_URL`);
    assert.doesNotMatch(text, /posts to ``<FI_BASE_URL>\/tracer\/v1\/traces``/, `${rel} prose includes FI_TRACES_URL`);
    assert.doesNotMatch(text, /to ``<FI_BASE_URL>\/tracer\/v1\/traces``/, `${rel} prose includes FI_TRACES_URL`);
  }
});
