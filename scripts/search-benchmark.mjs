#!/usr/bin/env node
/**
 * Pagefind search benchmark against a built `dist/` site.
 *
 * Two query sets live in the fixture:
 * - `queries`: 40 title and navigation queries; the expected page must rank in the top `topK`.
 * - `bodyQueries`: words that appear only in the body of a page that ranks low on purpose
 *   (API endpoints, CLI and SDK reference, traceAI Java/.NET/Go, release notes). The page
 *   must still be returned in the top `bodyQueries.topK`, so down-weighting never drops
 *   a page from the index.
 *
 * Usage:
 *   node scripts/search-benchmark.mjs [dist-dir]
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { PAGEFIND_RANKING } from '../src/lib/search-config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE_PATH = path.join(ROOT, 'scripts', 'fixtures', 'search-benchmark-40.json');

const MIME_TYPES = {
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.html': 'text/html',
};

export function loadBenchmarkFixture(fixturePath = FIXTURE_PATH) {
  return JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
}

function normalizeUrl(url) {
  return String(url || '').replace(/\/+$/, '') || '/';
}

async function scoreQueries(pf, queries, topK) {
  const rows = [];
  let pass1 = 0;
  let passK = 0;
  for (const item of queries) {
    const res = await pf.search(item.query);
    const data = await Promise.all(res.results.slice(0, Math.max(topK, 5)).map((r) => r.data()));
    const urls = data.map((d) => normalizeUrl(d.url));
    const expected = item.expected.map(normalizeUrl);
    const hit1 = expected.includes(urls[0]);
    const hitK = expected.some((e) => urls.slice(0, topK).includes(e));
    const at = urls.findIndex((u) => expected.includes(u));
    if (hit1) pass1++;
    if (hitK) passK++;
    rows.push({
      id: item.id,
      query: item.query,
      expected,
      topUrls: urls.slice(0, topK),
      rank: at === -1 ? null : at + 1,
      results: res.results.length,
      hit1,
      hitK,
    });
  }
  return { total: queries.length, topK, pass1, passK, rows };
}

export async function runSearchBenchmark({
  distDir = path.join(ROOT, 'dist'),
  fixturePath = FIXTURE_PATH,
  ranking = PAGEFIND_RANKING,
} = {}) {
  const absDist = path.resolve(distDir);
  const pfJsPath = path.join(absDist, 'pagefind', 'pagefind.js');
  if (!fs.existsSync(pfJsPath)) {
    throw new Error(`Pagefind index not found at ${pfJsPath}. Run "npm run build && npx pagefind --site dist" first.`);
  }

  const fixture = loadBenchmarkFixture(fixturePath);
  const topK = fixture.topK || 3;
  const minScore = fixture.minScore || 36;

  const srv = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    const rel = reqPath.replace(/^\/+/, '');
    const filePath = path.resolve(absDist, rel);
    if (!filePath.startsWith(absDist) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'content-type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const origin = `http://127.0.0.1:${port}`;
  const origFetch = globalThis.fetch;
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevLocation = globalThis.location;

  try {
    globalThis.fetch = (u, opts) => origFetch(typeof u === 'string' && u.startsWith('/') ? `${origin}${u}` : u, opts);
    globalThis.window = globalThis;
    globalThis.document = { currentScript: { src: `${origin}/pagefind/pagefind.js` } };
    globalThis.location = { href: `${origin}/pagefind/`, origin, pathname: '/pagefind/' };

    const pf = await import(pathToFileURL(pfJsPath).href);
    await pf.options(ranking ? { basePath: '/pagefind/', ranking } : { basePath: '/pagefind/' });
    await pf.init();

    const titles = await scoreQueries(pf, fixture.queries, topK);
    const bodyFixture = fixture.bodyQueries || { queries: [] };
    const body = await scoreQueries(pf, bodyFixture.queries, bodyFixture.topK || 10);
    body.minScore = bodyFixture.minScore ?? bodyFixture.queries.length;

    return {
      total: titles.total,
      topK,
      minScore,
      pass1: titles.pass1,
      passK: titles.passK,
      rows: titles.rows,
      body,
    };
  } finally {
    globalThis.fetch = origFetch;
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.location = prevLocation;
    srv.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const distArg = process.argv[2] || path.join(ROOT, 'dist');
  const report = await runSearchBenchmark({ distDir: distArg });
  for (const row of report.rows) {
    const tag = row.hitK ? 'PASS' : 'MISS';
    console.log(`[${tag}] ${row.id} (${JSON.stringify(row.query)}) -> ${row.topUrls.join(', ')}`);
    if (!row.hitK) {
      console.log(`       expected one of: ${row.expected.join(', ')}`);
    }
  }
  console.log(`\nSearch benchmark score (top-${report.topK}): ${report.passK}/${report.total} (top-1: ${report.pass1}/${report.total}, threshold: ${report.minScore}/${report.total})`);
  const { body } = report;
  if (body.total > 0) {
    console.log('');
    for (const row of body.rows) {
      const tag = row.hitK ? 'PASS' : 'MISS';
      const where = row.rank ? `#${row.rank} of ${row.results}` : `not in top ${body.topK} (${row.results} results)`;
      console.log(`[${tag}] ${row.id} (${JSON.stringify(row.query)}) -> ${row.expected[0]} ${where}`);
    }
    console.log(`\nBody-only recall (top-${body.topK}): ${body.passK}/${body.total} (top-1: ${body.pass1}/${body.total}, threshold: ${body.minScore}/${body.total})`);
  }
  if (report.passK < report.minScore || body.passK < body.minScore) {
    process.exit(1);
  }
}
