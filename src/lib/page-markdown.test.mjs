// The Markdown version of the docs pages ('<page>.md'), made from the real pages. Needs Node 22.18 or later, which reads
// TypeScript, and the installed packages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOCS_DIR, SITE, pageMarkdown, walkDocsPages } from './page-markdown.ts';

const pages = await walkDocsPages(DOCS_DIR);
const FENCE = /```[\s\S]*?```/g;

test('a page starts with its title and address, and keeps its code as it is', async () => {
  const { href, title } = pages.find((page) => page.href === '/docs/integrations/traceai/openai');
  const text = await pageMarkdown(href, title);
  assert.ok(text.startsWith(`# ${title}\n\nURL: ${SITE}${href}\n`), text.slice(0, 200));
  const source = readFileSync(`${DOCS_DIR}/integrations/traceai/openai.mdx`, 'utf8');
  assert.ok(source.match(FENCE).length > 0);
  assert.deepEqual(text.match(FENCE), source.match(FENCE));
});

test('a title may hold an apostrophe', () => {
  const titles = pages.map(({ title }) => title);
  assert.ok(titles.includes("Analysis doesn't finish"));
  assert.deepEqual(titles.filter((title) => /^["']|\\/.test(title)), []);
});

test('every page has a Markdown version without components, and its links work outside the site', async () => {
  assert.ok(pages.length > 2000, `${pages.length} pages`);
  const wrong = [];
  for (const { href, title } of pages) {
    const prose = (await pageMarkdown(href, title))?.replace(FENCE, '');
    if (!prose) wrong.push(`${href}: empty`);
    else if (/\]\(\/(?!\/)/.test(prose)) wrong.push(`${href}: a link without a host`);
    else if (/<\/?[A-Z]\w+/.test(prose)) wrong.push(`${href}: a component`);
  }
  assert.deepEqual(wrong, []);
});
