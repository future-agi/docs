import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('DocsLayout renders omegaRequires and omegaAppliesTo frontmatter as scope pills', () => {
  const layout = fs.readFileSync(path.join(ROOT, 'src/layouts/DocsLayout.astro'), 'utf8');
  assert.match(layout, /omegaRequires\?:/, 'DocsLayout Props accepts omegaRequires');
  assert.match(layout, /omegaAppliesTo\?:/, 'DocsLayout Props accepts omegaAppliesTo');
  assert.match(layout, /data-omega-scope-pills/, 'DocsLayout renders omega scope pill container');
  assert.match(layout, /Applies to:\s*\{scope\}/, 'DocsLayout renders omegaAppliesTo pill');
  assert.match(layout, /Requires:\s*\{req\}/, 'DocsLayout renders omegaRequires pill');
});
