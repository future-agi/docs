import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { articleStats, isStub, overBudget, pageStats, redirectProblems, searchIndexStats } from './page-budget.mjs';

function dist(pages) {
  const d = mkdtempSync(join(tmpdir(), 'budget-'));
  for (const [rel, bytes] of Object.entries(pages)) {
    mkdirSync(join(d, rel, '..'), { recursive: true });
    writeFileSync(join(d, rel), 'x'.repeat(bytes));
  }
  return d;
}

test('median and max over reference pages, fragments under /reference/- excluded', () => {
  const s = pageStats(dist({
    'reference/a/index.html': 10_000, 'reference/b/index.html': 20_000, 'reference/c/index.html': 30_000,
    'reference/-/widgets/index.html': 900_000, 'docs/x/index.html': 900_000,
  }));
  assert.equal(s.pages, 3);
  assert.equal(s.median, 20_000);
  assert.equal(s.max, 30_000);
  assert.deepEqual(overBudget(s), []);
});

test('a page over 400 kB or a median over 60 kB fails', () => {
  const s = pageStats(dist({ 'reference/a/index.html': 70_000, 'reference/b/index.html': 70_000, 'reference/c/index.html': 400_001 }));
  const bad = overBudget(s).join('\n');
  assert.match(bad, /median page 70\.0 kB exceeds 60\.0 kB/);
  assert.match(bad, /largest page 400\.0 kB \(reference\/c\/index\.html\) exceeds 400\.0 kB/);
});

const page = (type, words, links = 0, extra = '') => `<html><body><main data-ref-type="${type}"><article class="ref-article"><div class="ref-rail-inline"><div>skip me please</div></div>${extra}<p>${Array.from({ length: words }, (_, i) => `w${i}`).join(' ')}</p>${'<a href="/x">l</a>'.repeat(links)}</article></main></body></html>`;

test('words and links are counted over the article, the inline actions strip left out', () => {
  const s = articleStats(page('home', 5, 2, '<script>var a = 1;</script>'));
  assert.deepEqual(s, { type: 'home', words: 7, links: 2 });
});

test('word and link budgets per page type; redirect stubs are not pages', () => {
  const stub = '<!doctype html><html lang="en" data-pagefind-ignore="all"><head><meta http-equiv="refresh" content="0;url=/x"></head><body></body></html>';
  assert.ok(isStub(stub));
  const d = dist({});
  writeFileSync(join(d, 'home.html'), '');
  const files = { 'reference/index.html': page('home', 250, 3), 'reference/typescript/index.html': page('interface', 100, 70), 'reference/p/index.html': page('package', 100), 'reference/old/index.html': stub };
  for (const [rel, html] of Object.entries(files)) { mkdirSync(join(d, rel, '..'), { recursive: true }); writeFileSync(join(d, rel), html); }
  const s = pageStats(d);
  assert.equal(s.pages, 3);
  assert.equal(s.stubs, 1);
  const bad = overBudget(s).join('\n');
  assert.match(bad, /reference\/index\.html: 25\d words \(a home page has at most 200\)/);
  assert.match(bad, /reference\/typescript\/index\.html: 70 links \(a interface page has at most 60\)/);
  assert.doesNotMatch(bad, /reference\/p\//);
});

test('redirect coverage and search index size', () => {
  const d = dist({ 'reference/new/index.html': 10, 'reference/old/index.html': 10, 'reference/old.md': 10, 'reference/-/search/typescript.json': 3_600_000 });
  assert.deepEqual(redirectProblems(d, new Map([['/reference/old', '/reference/new']])).problems, []);
  assert.match(redirectProblems(d, new Map([['/reference/gone', '/reference/new']])).problems.join('\n'), /no stub for \/reference\/gone/);
  assert.match(searchIndexStats(d).problems.join('\n'), /typescript\.json is 3\.60 MB/);
});
