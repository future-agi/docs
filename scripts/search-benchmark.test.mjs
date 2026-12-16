import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadBenchmarkFixture, runSearchBenchmark } from './search-benchmark.mjs';
import {
  PAGEFIND_RANKING,
  ZERO_WEIGHT_BODY_PATHS,
  ZERO_WEIGHT_BODY_PREFIXES,
  docsBodyWeight,
  expandStemHints,
  isLowPriorityDocsRoute,
  isZeroWeightBodyRoute,
  routeFromPagesFile,
} from '../src/lib/search-config.mjs';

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

test('body-only recall queries target low-priority pages that exist, with zero internal IDs', () => {
  const fixture = loadBenchmarkFixture();
  const body = fixture.bodyQueries;
  assert.ok(body && Array.isArray(body.queries), 'fixture has bodyQueries');
  assert.ok(body.queries.length >= 20, `expected at least 20 body-only queries, got ${body.queries.length}`);
  assert.equal(body.topK, 10);
  assert.ok(body.minScore >= body.queries.length - 2);
  const ids = new Set();
  for (const row of body.queries) {
    assert.ok(!ids.has(row.id), `duplicate id: ${row.id}`);
    ids.add(row.id);
    assert.ok(Array.isArray(row.expected) && row.expected.length > 0, row.id);
    assert.doesNotMatch(JSON.stringify(row), /\b(?:OME|TH)-\d+\b/);
    for (const target of row.expected) {
      assert.ok(routeExists(target), `${row.id}: missing page for ${target}`);
      assert.ok(
        target.startsWith('/docs/api/') || isLowPriorityDocsRoute(target),
        `${row.id}: ${target} is not a down-weighted page, so it does not guard recall`,
      );
    }
  }
});

test('layouts, reference components, and rehype pipeline define index-time Pagefind weights and ranking config', () => {
  const astroCfg = fs.readFileSync(path.join(ROOT, 'astro.config.mjs'), 'utf8');
  assert.match(astroCfg, /rehypePagefindWeights/);
  assert.match(astroCfg, /data-pagefind-weight/);
  // Aggregate pages get no heading/table/code weights, so their body stays at 0.
  assert.match(astroCfg, /if \(route && isZeroWeightBodyRoute\(route\)\) return;/);

  const docsLayout = fs.readFileSync(path.join(ROOT, 'src/layouts/DocsLayout.astro'), 'utf8');
  assert.match(docsLayout, /data-pagefind-weight=\{isLowPriority \? '2\.5' : '10'\}/);
  assert.match(docsLayout, /isLowPriorityDocsRoute/);
  // Every page body stays in the index at a low weight; low-priority pages are
  // ranked down, never left out of the index.
  assert.match(docsLayout, /<div class="docs-content" data-pagefind-weight=\{docsBodyWeight\(normalizedPath\)\}>/);
  assert.doesNotMatch(docsLayout, /<div class="docs-content"[^>]*data-pagefind-ignore/);

  const apiLayout = fs.readFileSync(path.join(ROOT, 'src/layouts/ApiLayout.astro'), 'utf8');
  assert.match(apiLayout, /<h1 data-pagefind-weight="0\.8"/);
  assert.match(apiLayout, /<div class="docs-content api-docs-content" data-pagefind-weight="0\.05">/);
  assert.doesNotMatch(apiLayout, /api-docs-content"[^>]*data-pagefind-ignore/);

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
  assert.equal(isLowPriorityDocsRoute('/docs/api/experiments'), true);
  assert.equal(isLowPriorityDocsRoute('/docs/api'), false);
  assert.ok(expandStemHints('running evaluations').includes('run'));
});

test('only aggregate pages get a zero body weight, and every one of them is a low-priority page that exists', () => {
  for (const route of ['/docs/release-notes', '/docs/upgrade-notes', '/docs/omega/help/changelog', '/docs/omega/help/known-issues', '/docs/omega/releases/1.0.0']) {
    assert.equal(isZeroWeightBodyRoute(route), true, route);
    assert.equal(isZeroWeightBodyRoute(`${route}/`), true, `${route}/`);
    assert.equal(docsBodyWeight(route), '0', route);
    assert.equal(isLowPriorityDocsRoute(route), true, route);
    assert.ok(routeExists(route), `missing page for ${route}`);
  }
  for (const route of ['/docs/cli/runs', '/docs/omega/reference/memory', '/docs/omega/help/faq', '/docs/dataset/guides/create-a-dataset', '/docs/api/experiments']) {
    assert.equal(isZeroWeightBodyRoute(route), false, route);
    assert.equal(docsBodyWeight(route), '0.05', route);
  }
  for (const route of ZERO_WEIGHT_BODY_PATHS) assert.ok(isLowPriorityDocsRoute(route), route);
  for (const prefix of ZERO_WEIGHT_BODY_PREFIXES) assert.ok(isLowPriorityDocsRoute(`${prefix}x`), prefix);

  assert.equal(routeFromPagesFile('/repo/src/pages/docs/cli/runs.mdx'), '/docs/cli/runs');
  assert.equal(routeFromPagesFile('/repo/src/pages/docs/omega/reference/memory/index.mdx'), '/docs/omega/reference/memory');
  assert.equal(routeFromPagesFile('/repo/src/pages/docs/omega/help/changelog.mdx'), '/docs/omega/help/changelog');
  assert.equal(routeFromPagesFile('C:\\repo\\src\\pages\\docs\\release-notes.mdx'), '/docs/release-notes');
  assert.equal(routeFromPagesFile('/repo/src/components/Card.astro'), null);
  assert.equal(routeFromPagesFile(undefined), null);
});

const distDir = process.env.SEARCH_BENCHMARK_DIST || path.join(ROOT, 'dist');
const hasPagefind = fs.existsSync(path.join(distDir, 'pagefind', 'pagefind.js'));
const requireDist = process.env.SEARCH_BENCHMARK_REQUIRE_DIST === '1';

test(
  'built Pagefind index scores at least 36/40 on the 40-query search benchmark and still returns every body-only page',
  { skip: !hasPagefind && !requireDist ? 'set SEARCH_BENCHMARK_REQUIRE_DIST=1 or build dist/pagefind first' : false },
  async () => {
    const report = await runSearchBenchmark({ distDir });
    assert.equal(report.total, 40);
    assert.ok(
      report.passK >= report.minScore,
      `Expected >= ${report.minScore}/40, got ${report.passK}/40`,
    );
    const changelog = fs.readFileSync(path.join(distDir, 'docs/omega/help/changelog/index.html'), 'utf8');
    const changelogBody = changelog.slice(changelog.indexOf('<div class="docs-content"'));
    assert.match(changelogBody, /^<div class="docs-content" data-pagefind-weight="0">/);
    assert.doesNotMatch(changelogBody, /data-pagefind-weight="(?!0")/, 'no weighted element inside a zero-weight body');
    const guide = fs.readFileSync(path.join(distDir, 'docs/dataset/guides/create-a-dataset/index.html'), 'utf8');
    assert.match(guide, /<div class="docs-content" data-pagefind-weight="0\.05">/);

    const { body } = report;
    const missed = body.rows.filter((r) => !r.hitK).map((r) => `${r.query} -> ${r.expected[0]}`);
    assert.ok(
      body.passK >= body.minScore,
      `Expected >= ${body.minScore}/${body.total} body-only queries to return their page in the top ${body.topK}; missed: ${missed.join('; ')}`,
    );
  },
);
