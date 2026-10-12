import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { overBudget, pageStats } from './page-budget.mjs';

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
