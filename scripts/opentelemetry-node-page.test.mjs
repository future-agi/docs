import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pagePath = new URL('../src/pages/docs/integrations/opentelemetry.mdx', import.meta.url);
const page = readFileSync(pagePath, 'utf8');

function extractTypeScriptTab(source) {
  const match = source.match(/<Tab title="TypeScript">([\s\S]*?)<\/Tab>/);
  assert.ok(match, 'Missing TypeScript tab in opentelemetry.mdx');
  return match[1];
}

function extractFencedBlock(section, lang) {
  const re = new RegExp('```' + lang + '\\r?\\n([\\s\\S]*?)```');
  const match = section.match(re);
  assert.ok(match, `Missing fenced ${lang} block in TypeScript tab`);
  return match[1].trim();
}

test('OpenTelemetry Node guide pins compatible v3 SDK packages without legacy peer flags', () => {
  const tab = extractTypeScriptTab(page);
  const installCmd = extractFencedBlock(tab, 'bash');

  assert.match(installCmd, /^npm install\s+/);
  assert.doesNotMatch(installCmd, /--legacy-peer-deps|--force/);
  assert.doesNotMatch(installCmd, /@opentelemetry\/sdk-trace-node\b/);

  const tokens = installCmd.replace(/^npm install\s+/, '').trim().split(/\s+/);
  const otelSpecs = tokens.filter((token) => token.startsWith('@opentelemetry/'));
  assert.ok(otelSpecs.length >= 5, `Expected pinned OpenTelemetry packages, got: ${installCmd}`);

  for (const spec of otelSpecs) {
    assert.match(
      spec,
      /^@opentelemetry\/[a-z0-9-]+@\d+\.\d+\.\d+$/,
      `OpenTelemetry package must be pinned to an exact version: ${spec}`,
    );
  }

  assert.ok(otelSpecs.some((s) => s.startsWith('@opentelemetry/api@1.10.')));
  assert.ok(otelSpecs.some((s) => s.startsWith('@opentelemetry/sdk-trace@3.')));
  assert.ok(otelSpecs.some((s) => s.startsWith('@opentelemetry/context-async-hooks@3.')));
  assert.ok(otelSpecs.some((s) => s.startsWith('@opentelemetry/exporter-trace-otlp-http@0.30')));
  assert.ok(otelSpecs.some((s) => s.startsWith('@opentelemetry/resources@3.')));
});

test('OpenTelemetry Node guide TypeScript snippet uses TracerProvider and OTLP contract', () => {
  const tab = extractTypeScriptTab(page);
  const snippet = extractFencedBlock(tab, 'typescript');

  assert.match(snippet, /from "@opentelemetry\/sdk-trace"/);
  assert.match(snippet, /from "@opentelemetry\/context-async-hooks"/);
  assert.match(snippet, /from "@opentelemetry\/exporter-trace-otlp-http"/);
  assert.match(snippet, /from "@opentelemetry\/resources"/);
  assert.match(snippet, /new TracerProvider\(/);
  assert.match(snippet, /new BatchSpanProcessor\(\{\s*exporter:\s*new OTLPTraceExporter\(/);
  assert.match(snippet, /\/tracer\/v1\/traces/);
  assert.match(snippet, /"X-Api-Key"/);
  assert.match(snippet, /"X-Secret-Key"/);
  assert.match(snippet, /project_name:/);
  assert.match(snippet, /project_type:\s*"observe"/);
  assert.match(snippet, /context\.setGlobalContextManager\(new AsyncLocalStorageContextManager\(\)\.enable\(\)\)/);
  assert.match(snippet, /trace\.setGlobalTracerProvider\(provider\)/);
});
