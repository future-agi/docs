// The site stylesheets in src/styles go through Tailwind's CSS minifier (Lightning CSS), which treats
// `backdrop-filter` and `-webkit-backdrop-filter` as one property and keeps only the LAST of the
// two. With the unprefixed one first, the compiled CSS kept only `-webkit-backdrop-filter`, so
// Chromium drew the 94% header with no blur and page text showed through it (r2 review, P3c).
// Rule: in a declaration block the prefixed twin comes first, the standard property last.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STYLES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../styles');

/** Each prefixed declaration that follows its standard twin in the same block, as "prop (line n)". */
export function prefixAfterStandard(css) {
  const out = [];
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  for (const m of noComments.matchAll(/\{([^{}]*)\}/g)) {
    const seen = new Set();
    for (const d of m[1].matchAll(/(?:^|;)\s*(-(?:webkit|moz|ms)-)?([a-z-]+)\s*:/g)) {
      if (!d[1]) { seen.add(d[2]); continue; }
      if (seen.has(d[2])) out.push(`${d[1]}${d[2]} (line ${noComments.slice(0, m.index + 1 + d.index + d[0].indexOf(d[1])).split('\n').length})`);
    }
  }
  return out;
}

test('the rule catches the r2 header pair and passes the fixed order', () => {
  assert.deepEqual(prefixAfterStandard('.h{\n  backdrop-filter: blur(4px);\n  -webkit-backdrop-filter: blur(4px);\n}'), ['-webkit-backdrop-filter (line 3)']);
  assert.deepEqual(prefixAfterStandard('.h{ -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); }'), []);
  assert.deepEqual(prefixAfterStandard('/* backdrop-filter: x; */ .h{ -webkit-font-smoothing: antialiased; }'), []);
});

test('no stylesheet in src/styles puts a prefixed declaration after its standard property', () => {
  const files = fs.readdirSync(STYLES).filter((f) => f.endsWith('.css'));
  assert.ok(files.includes('global.css'));
  for (const f of files) assert.deepEqual(prefixAfterStandard(fs.readFileSync(path.join(STYLES, f), 'utf8')), [], f);
});
