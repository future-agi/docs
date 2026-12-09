// Run the published TypeScript LanceDB example against a loopback OTLP receiver.
//
// VDB_TS_DIR must name a directory where the packages from the page's install
// command are installed. The example runs unchanged from that directory, writes
// its local database there, and exports to FI_BASE_URL on 127.0.0.1 only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const page = fs.readFileSync(path.join(root, 'src/pages/docs/integrations/traceai/vector-databases.mdx'), 'utf8');

function pageBlock(section, tab, language) {
  const parts = page.split(`\n## ${section}\n`);
  assert.equal(parts.length, 2, `Missing section: ${section}`);
  const body = parts[1].split('\n## ')[0];
  const tabs = body.split(`<Tab title="${tab}">`);
  assert.equal(tabs.length, 2, `Missing ${tab} tab in ${section}`);
  const tabBody = tabs[1].split('</Tab>')[0];
  const blocks = [...tabBody.matchAll(new RegExp('^```' + language + '\\n([\\s\\S]*?)^```$', 'gm'))].map(m => m[1]);
  assert.equal(blocks.length, 1, `Expected one ${language} block in ${section}/${tab}`);
  return blocks[0];
}

function startReceiver() {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      let body = Buffer.concat(chunks);
      if ((req.headers['content-encoding'] || '').toLowerCase() === 'gzip') body = zlib.gunzipSync(body);
      requests.push({ path: req.url, headers: req.headers, body });
      res.writeHead(200, { 'Content-Type': 'application/x-protobuf', 'Content-Length': 0 });
      res.end();
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, requests })));
}

function run(script, cwd, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 120_000);
    child.on('error', reject);
    child.on('close', code => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
  });
}

test('TypeScript LanceDB example exports its spans and no row contents', async () => {
  const workdir = process.env.VDB_TS_DIR;
  assert.ok(workdir && fs.existsSync(path.join(workdir, 'node_modules', '@traceai', 'lancedb')), 'Set VDB_TS_DIR to the install directory');
  const code = pageBlock('LanceDB', 'TypeScript', 'javascript');
  const script = path.join(workdir, 'lancedb-tracing.mjs');
  fs.writeFileSync(script, code);

  const { server, requests } = await startReceiver();
  const { port } = server.address();
  try {
    const result = await run(script, workdir, {
      PATH: process.env.PATH || '/usr/bin:/bin',
      HOME: process.env.HOME || workdir,
      FI_BASE_URL: `http://127.0.0.1:${port}`,
      FI_API_KEY: 'synthetic-api',
      FI_SECRET_KEY: 'synthetic-secret',
      NO_PROXY: '127.0.0.1,localhost',
    });
    assert.equal(result.code, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /\[ 1n? \]/);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }

  assert.ok(requests.length > 0, 'No OTLP export reached the receiver');
  for (const request of requests) {
    assert.equal(request.path, '/tracer/v1/traces');
    assert.equal(request.headers['x-api-key'], 'synthetic-api');
    assert.equal(request.headers['x-secret-key'], 'synthetic-secret');
  }
  // OTLP protobuf stores strings as UTF-8 bytes, so names and values are searchable.
  const raw = Buffer.concat(requests.map(request => request.body));
  for (const expected of ['lancedb createTable', 'lancedb search', 'VECTOR_DB', 'vector-search', 'db.response.returned_rows']) {
    assert.ok(raw.includes(Buffer.from(expected)), `Missing from export: ${expected}`);
  }
  for (const secret of ['Search documentation', 'Deployment guide']) {
    assert.ok(!raw.includes(Buffer.from(secret)), `Row contents were exported: ${secret}`);
  }
});
