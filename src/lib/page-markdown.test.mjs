// The Markdown version of the docs pages ('<page>.md'), made from the real pages. Needs Node 22.18 or later, which reads
// TypeScript, and the installed packages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOCS_DIR, SITE, markdownPages, pageMarkdown, readPageContent, splitCode } from './page-markdown.ts';

const pages = await markdownPages();
const textOf = async (href) => pageMarkdown(href, pages.find((page) => page.href === href)?.title);
const code = (markdown) => splitCode(markdown).filter((_, i) => i % 2);
const prose = (markdown) => splitCode(markdown).filter((_, i) => i % 2 === 0).join('\n').replace(/`[^`\n]*`/g, '');

test('a page starts with its title and address, and keeps its code as it is', async () => {
  const href = '/docs/integrations/traceai/openai';
  const text = await textOf(href);
  assert.ok(text.startsWith(`# ${pages.find((page) => page.href === href).title}\n\nURL: ${SITE}${href}\n`), text.slice(0, 200));
  const source = code(readFileSync(`${DOCS_DIR}/integrations/traceai/openai.mdx`, 'utf8'));
  assert.ok(source.length > 0);
  assert.deepEqual(code(text), source);
});

test('a code block ends with the mark it began with', () => {
  const four = '````md\n```js\nimport x from "y";\n```\n[a](/b)\n````\n';
  const tildes = '~~~\n```\n~~~\n';
  assert.deepEqual(splitCode(`Text\n${four}More\n${tildes}End`), ['Text\n', four, 'More\n', tildes, 'End']);
  assert.deepEqual(splitCode('Use ```inline``` here\n'), ['Use ```inline``` here\n']);
});

test('code with types keeps them, and a page that shows Markdown keeps its samples', async () => {
  assert.match(await textOf('/docs/omega/tutorials/extract-documents'), /Promise<DocumentInput>/);
  const source = readFileSync(`${DOCS_DIR}/omega/contributing/writing-docs.mdx`, 'utf8');
  for (const sample of code(source)) assert.ok((await textOf('/docs/omega/contributing/writing-docs')).includes(sample.trim()), sample);
});

test('an API page keeps both examples, as JSON', async () => {
  const text = await textOf('/docs/api/agent-versions/changeagentversion');
  assert.match(text, /`POST https:\/\/api\.futureagi\.com\/simulate\/agent-definitions\/\{agent_id\}\/versions\/change\/`/);
  const [request, response] = code(text).map((block) => JSON.parse(block.replace(/^```json\n|```\n?$/g, '')));
  assert.equal(request.commit_message, 'Update system prompt and model');
  assert.equal(response.version.version_number, 3);
  assert.match(text, /Example response \(201\):/);
});

test('a title may hold an apostrophe', () => {
  const titles = pages.map(({ title }) => title);
  assert.ok(titles.includes("Analysis doesn't finish"));
  assert.deepEqual(titles.filter((title) => /^["']|\\/.test(title)), []);
});

test('the home page has a version; hidden, unlisted and navigation-hidden pages have none', () => {
  const have = new Set(pages.map(({ href }) => href));
  assert.ok(have.has('/docs'));
  const { hidden } = JSON.parse(readFileSync('scripts/tools/nav-hidden.json', 'utf8'));
  const routes = hidden.map((entry) => entry.path ?? entry);
  assert.ok(routes.length > 0);
  assert.deepEqual(routes.filter((route) => have.has(route)), []);
});

test('every page has a version without components and layout tags, its links work outside the site, and no text is lost', async () => {
  assert.ok(pages.length > 2000, `${pages.length} pages`);
  const words = (text) => (prose(text).replaceAll(SITE, '').replace(/<\/?(?:div|span|section|figure)\b[\s\S]*?>/g, ' ').match(/[\p{L}\p{N}_]+/gu) ?? []).length;
  const wrong = [];
  for (const { href, title } of pages) {
    const text = await pageMarkdown(href, title);
    if (!text) { wrong.push(`${href}: empty`); continue; }
    const shown = prose(text);
    if (/\]\((?![a-z][a-z0-9+.-]*:)[^)]/i.test(shown) || /\s(?:href|src)="\//.test(shown)) wrong.push(`${href}: a link without a host`);
    if (/<\/?[A-Z]\w+/.test(shown)) wrong.push(`${href}: a component`);
    if (/<\/?(?:div|span|section|figure)\b/.test(shown)) wrong.push(`${href}: a layout tag`);
    if (words(text.split('\n\n').slice(2).join('\n\n')) < words(await readPageContent(href))) wrong.push(`${href}: lost text`);
  }
  assert.deepEqual(wrong, []);
});
