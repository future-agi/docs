// Run the page's TypeScript example (tracing.mjs + app.mjs) as a separate Node process
// against a loopback OpenAI-compatible stand-in and a loopback OTLP/HTTP JSON receiver.
// Real @strands-agents/sdk, @traceai/strands and OpenTelemetry exporter from npm.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { gunzipSync } from 'node:zlib';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..');
const ANSWER = 'An API connects applications.';

const attributes = (list = []) => Object.fromEntries(list.map(({ key, value }) => [key,
  value.stringValue ?? (value.intValue !== undefined ? Number(value.intValue) : undefined) ?? value.doubleValue ?? value.boolValue]));

async function peers() {
  const requests = [];
  const model = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (req.url === '/v1/chat/completions') {
      model.push(JSON.parse(Buffer.concat(chunks)));
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const chunk of [
        { choices: [{ index: 0, delta: { role: 'assistant', content: ANSWER }, finish_reason: null }] },
        { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } },
      ]) res.write(`data: ${JSON.stringify({ id: 'fake', object: 'chat.completion.chunk', created: 1, model: 'gpt-4o-mini', ...chunk })}\n\n`);
      res.end('data: [DONE]\n\n');
      return;
    }
    let body = Buffer.concat(chunks);
    if (req.headers['content-encoding'] === 'gzip') body = gunzipSync(body);
    assert.match(req.headers['content-type'] ?? '', /json/, 'the documented exporter sends OTLP/JSON');
    requests.push({ headers: req.headers, path: req.url, decoded: JSON.parse(body) });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, requests, model, url: `http://127.0.0.1:${server.address().port}` };
}

test('the page example exports one native Strands tree to the documented endpoint', async () => {
  const { server, requests, model, url } = await peers();
  try {
    const child = spawn(process.execPath, [join(HERE, 'app.mjs')], {
      cwd: HERE,
      env: {
        PATH: process.env.PATH,
        FI_API_KEY: 'synthetic-api', FI_SECRET_KEY: 'synthetic-secret',
        OPENAI_API_KEY: 'synthetic-model-key', OPENAI_BASE_URL: `${url}/v1`,
        OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: `${url}/tracer/v1/traces`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.stdout.resume();
    const timer = setTimeout(() => child.kill(), 60000);
    const [code] = await once(child, 'exit');
    clearTimeout(timer);
    assert.equal(code, 0, stderr);
    assert.equal(model.length, 1);

    assert.ok(requests.length > 0, 'no trace export reached the receiver');
    for (const request of requests) {
      assert.equal(request.path, '/tracer/v1/traces');
      assert.equal(request.headers['x-api-key'], 'synthetic-api');
      assert.equal(request.headers['x-secret-key'], 'synthetic-secret');
      for (const resource of request.decoded.resourceSpans) {
        assert.equal(attributes(resource.resource.attributes).project_name, 'strands-app');
        assert.equal(attributes(resource.resource.attributes).project_type, 'observe');
      }
    }
    const spans = requests.flatMap(({ decoded }) => decoded.resourceSpans.flatMap((r) => r.scopeSpans.flatMap((s) => s.spans)));
    assert.equal(new Set(spans.map((s) => s.traceId)).size, 1, 'one invocation is one trace');
    const ids = new Set(spans.map((s) => s.spanId));
    assert.equal(ids.size, spans.length, 'a span was exported twice');
    for (const span of spans) if (span.parentSpanId) assert.ok(ids.has(span.parentSpanId), `missing parent for ${span.name}`);
    const kinds = spans.map((s) => attributes(s.attributes)['fi.span.kind']);
    assert.ok(kinds.includes('AGENT'));
    assert.ok(kinds.includes('LLM'));
    assert.equal(spans.reduce((sum, s) => sum + (attributes(s.attributes)['gen_ai.usage.total_tokens'] ?? 0), 0), 5,
      'usage is counted once, on the model span');
    assert.ok(!JSON.stringify(requests).includes(ANSWER), 'content capture is off by default');
    assert.ok(!JSON.stringify(requests).includes('synthetic-model-key'));
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
