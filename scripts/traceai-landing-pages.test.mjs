// Run: node --test scripts/traceai-landing-pages.test.mjs
// The traceAI overview and quickstart must be reachable from the sidebar and
// point readers at the existing canonical tracing pages instead of drifting from them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const nav = read('src/lib/navigation.ts');
const pages = {
  '/docs/traceai': 'src/pages/docs/traceai/index.mdx',
  '/docs/traceai/quickstart': 'src/pages/docs/traceai/quickstart.mdx',
};

test('traceAI landing pages are in the traceAI sidebar group', () => {
  const start = nav.indexOf("group: 'traceAI'");
  assert.ok(start > 0, 'traceAI sidebar group exists');
  const group = nav.slice(start, nav.indexOf("title: 'How-to guides'", start));
  for (const href of Object.keys(pages)) {
    assert.ok(group.includes(`href: '${href}'`), `${href} is listed in the traceAI group`);
  }
});

test('traceAI landing pages exist and cross-link the canonical tracing pages', () => {
  for (const file of Object.values(pages)) {
    const body = read(file);
    assert.doesNotMatch(body, /^## In this page$/m, `${file} has no mislabelled "In this page" heading`);
    assert.match(body, /\]\(\/docs\/sdk\/tracing\)|href="\/docs\/sdk\/tracing"/, `${file} links /docs/sdk/tracing`);
  }
  assert.match(read(pages['/docs/traceai']), /\/docs\/observe\/concepts\/traceai/);
  assert.match(read(pages['/docs/traceai/quickstart']), /\/docs\/get-started\/send-your-first-trace/);
});
