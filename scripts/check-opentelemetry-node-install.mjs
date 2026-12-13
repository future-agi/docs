#!/usr/bin/env node
/**
 * Extracts the exact npm install command and TypeScript snippet from
 * src/pages/docs/integrations/opentelemetry.mdx, installs the packages in a
 * clean temporary Node project with default peer resolution (no --force or
 * --legacy-peer-deps), executes the snippet against a local loopback OTLP
 * receiver, and verifies that a span arrives with the required headers and
 * resource attributes.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const pagePath = new URL('../src/pages/docs/integrations/opentelemetry.mdx', import.meta.url);
const page = fs.readFileSync(pagePath, 'utf8');

const tabMatch = page.match(/<Tab title="TypeScript">([\s\S]*?)<\/Tab>/);
assert.ok(tabMatch, 'Missing <Tab title="TypeScript"> in opentelemetry.mdx');
const tab = tabMatch[1];

const bashMatch = tab.match(/```bash\r?\n([\s\S]*?)```/);
assert.ok(bashMatch, 'Missing bash install block in TypeScript tab');
const installCmd = bashMatch[1].trim();
assert.match(installCmd, /^npm install\s+/, `Unexpected install command: ${installCmd}`);
assert.doesNotMatch(installCmd, /--legacy-peer-deps|--force/);

const tsMatch = tab.match(/```typescript\r?\n([\s\S]*?)```/);
assert.ok(tsMatch, 'Missing typescript code block in TypeScript tab');
const rawSnippet = tsMatch[1];
const lines = rawSnippet.split(/\r?\n/);
const minIndent = lines
  .filter((line) => line.trim().length > 0)
  .reduce((min, line) => Math.min(min, line.match(/^ */)[0].length), Infinity);
const snippet = lines.map((line) => line.slice(minIndent)).join('\n') + '\n';

const packages = installCmd.replace(/^npm install\s+/, '').trim().split(/\s+/);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'otel-node-guide-check-'));

try {
  execFileSync('npm', ['init', '-y'], { cwd: tmpDir, stdio: 'pipe' });
  fs.writeFileSync(
    path.join(tmpDir, 'package.json'),
    JSON.stringify({ name: 'otel-node-guide-check', version: '1.0.0', type: 'module' }, null, 2) + '\n',
  );

  execFileSync('npm', ['install', '--no-audit', '--no-fund', ...packages], {
    cwd: tmpDir,
    stdio: 'inherit',
  });

  const tracingFile = path.join(tmpDir, 'tracing.mjs');
  fs.writeFileSync(tracingFile, snippet);

  const driverFile = path.join(tmpDir, 'verify.mjs');
  fs.writeFileSync(
    driverFile,
    `import assert from 'node:assert/strict';
import http from 'node:http';
import { trace } from '@opentelemetry/api';

let received = null;
const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    received = {
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{}');
  });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

process.env.FI_BASE_URL = \`http://127.0.0.1:\${port}\`;
process.env.FI_API_KEY = 'check-api-key';
process.env.FI_SECRET_KEY = 'check-secret-key';
process.env.FI_PROJECT_NAME = 'otel-guide-check';

const { provider } = await import(${JSON.stringify(pathToFileURL(tracingFile).href)});

const tracer = trace.getTracer('my-app');
await tracer.startActiveSpan('hello', async (span) => {
  span.setAttribute('session.id', 'session-1');
  span.setAttribute('user.id', 'user-1');
  await Promise.resolve();
  span.end();
});

await provider.forceFlush();
await provider.shutdown();
server.close();

assert.ok(received, 'Expected OTLP trace request on loopback receiver');
assert.equal(received.method, 'POST');
assert.equal(received.url, '/tracer/v1/traces');
assert.equal(received.headers['x-api-key'], 'check-api-key');
assert.equal(received.headers['x-secret-key'], 'check-secret-key');

const resourceAttrs = received.body.resourceSpans?.[0]?.resource?.attributes ?? [];
const attrMap = Object.fromEntries(resourceAttrs.map((a) => [a.key, a.value?.stringValue]));
assert.equal(attrMap.project_name, 'otel-guide-check');
assert.equal(attrMap.project_type, 'observe');

const span = received.body.resourceSpans?.[0]?.scopeSpans?.[0]?.spans?.[0];
assert.equal(span?.name, 'hello');
console.log('check-opentelemetry-node-install: OK (POST /tracer/v1/traces verified)');
`,
  );

  execFileSync(process.execPath, [driverFile], { cwd: tmpDir, stdio: 'inherit' });
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
