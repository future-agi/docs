import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadBenchmarkFixture, runSearchBenchmark } from './search-benchmark.mjs';
import { PAGEFIND_RANKING, isLowPriorityDocsRoute, expandStemHints } from '../src/lib/search-config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function routeExists(route) {
  const clean = route.replace(/^\/+|\/+$/g, '');
  const candidates = [
    path.join(ROOT, 'src/pages', `${clean}.mdx`),
    path.join(ROOT, 'src/pages', `${clean}.md`),
    path.join(ROOT, 'src/pages', `${clean}.astro`),
    path.join(ROOT, 'src/pages', clean, 'index.mdx'),
    path.join(ROOT, 'src/pages', clean, 'index.md'),
    path.join(ROOT, 'src/pages', clean, 'index.astro'),
  ];
  return candidates.some((c) => fs.existsSync(c));
}

test('40-query search benchmark fixture covers 40 valid routes with zero internal IDs', () => {
  const fixture = loadBenchmarkFixture();
  assert.equal(fixture.queries.length, 40);
  assert.ok(fixture.minScore >= 36);
  const ids = new Set();
  const queries = new Set();
  for (const row of fixture.queries) {
    assert.ok(!ids.has(row.id), `duplicate id: ${row.id}`);
    assert.ok(!queries.has(row.query.toLowerCase()), `duplicate query: ${row.query}`);
    ids.add(row.id);
    queries.add(row.query.toLowerCase());
    assert.ok(Array.isArray(row.expected) && row.expected.length > 0, row.id);
    assert.doesNotMatch(JSON.stringify(row), /\b(?:OME|TH)-\d+\b/);
    for (const target of row.expected) {
      assert.ok(routeExists(target), `${row.id}: missing page for ${target}`);
    }
  }
});

test('layouts, reference components, and rehype pipeline define index-time Pagefind weights and ranking config', () => {
  const astroCfg = fs.readFileSync(path.join(ROOT, 'astro.config.mjs'), 'utf8');
  assert.match(astroCfg, /rehypePagefindWeights/);
  assert.match(astroCfg, /data-pagefind-weight/);

  const docsLayout = fs.readFileSync(path.join(ROOT, 'src/layouts/DocsLayout.astro'), 'utf8');
  assert.match(docsLayout, /data-pagefind-weight=\{isLowPriority \? '2\.5' : '10'\}/);
  assert.match(docsLayout, /isLowPriorityDocsRoute/);

  const apiLayout = fs.readFileSync(path.join(ROOT, 'src/layouts/ApiLayout.astro'), 'utf8');
  assert.match(apiLayout, /<h1 data-pagefind-weight="0\.8"/);
  assert.match(apiLayout, /api-docs-content" data-pagefind-ignore/);

  for (const refCmp of [
    'src/components/reference/PackagePage.astro',
    'src/components/reference/LandingPage.astro',
    'src/components/reference/SymbolPage.astro',
    'src/components/reference/CliCommand.astro',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, refCmp), 'utf8');
    assert.match(src, /data-pagefind-body data-pagefind-weight="0\.05"/, refCmp);
  }

  assert.equal(PAGEFIND_RANKING.termFrequency, 0);
  assert.equal(isLowPriorityDocsRoute('/docs/release-notes'), true);
  assert.equal(isLowPriorityDocsRoute('/docs/integrations/traceai/openai'), false);
  assert.ok(expandStemHints('running evaluations').includes('run'));
});

const distDir = process.env.SEARCH_BENCHMARK_DIST || path.join(ROOT, 'dist');
const hasPagefind = fs.existsSync(path.join(distDir, 'pagefind', 'pagefind.js'));
const requireDist = process.env.SEARCH_BENCHMARK_REQUIRE_DIST === '1';

test(
  'built Pagefind index scores at least 36/40 on the 40-query search benchmark',
  { skip: !hasPagefind && !requireDist ? 'set SEARCH_BENCHMARK_REQUIRE_DIST=1 or build dist/pagefind first' : false },
  async () => {
    const report = await runSearchBenchmark({ distDir });
    assert.equal(report.total, 40);
    assert.ok(
      report.passK >= report.minScore,
      `Expected >= ${report.minScore}/40, got ${report.passK}/40`,
    );
  },
);
