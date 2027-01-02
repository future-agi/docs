// The Markdown version of the docs pages ('<page>.md'), made from the real pages. Needs Node 22.18 or later, which reads
// TypeScript, and the installed packages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mapProse, mdxToMarkdown } from './mdx-markdown.ts';
import { DOCS_DIR, SITE, markdownPages, pageMarkdown } from './page-markdown.ts';

const pages = await markdownPages();
const textOf = async (href) => pageMarkdown(href, pages.find((page) => page.href === href)?.title);
const proseOf = (markdown) => { const parts = []; mapProse(markdown, (prose) => { parts.push(prose); return prose; }); return parts.join(' '); };
const codeOf = (markdown) => markdown.match(/^```[^\n]*\n[\s\S]*?^```$/gm) ?? [];

test('a page starts with its title and address, and keeps its code as it is', async () => {
  const href = '/docs/integrations/traceai/openai';
  const text = await textOf(href);
  assert.ok(text.startsWith(`# ${pages.find((page) => page.href === href).title}\n\nURL: ${SITE}${href}\n`), text.slice(0, 200));
  const source = codeOf(readFileSync(`${DOCS_DIR}/integrations/traceai/openai.mdx`, 'utf8'));
  assert.ok(source.length > 0);
  assert.deepEqual(codeOf(text), source);
});

test('what a component shows stays: titles, links, the text inside', () => {
  const text = mdxToMarkdown([
    'import X from "y";', '', '<CardGroup cols={2}>', '  <Card title="FAQ" href="/docs/faq" icon="x">', '    Short answers', '  </Card>', '</CardGroup>',
    '<Accordion title="When does it fire?">', '  After a minute.', '</Accordion>', '<ParamField query="limit" type="number" required enum="10, 20">Page size.</ParamField>',
    '{/* a note for editors */}', '<div style={{ color: "red" }}>Plain<br />text</div>', '<a href="/docs/x">here</a> <img src="/a.png" alt="A" />',
  ].join('\n'));
  for (const part of ['[FAQ](/docs/faq)', 'Short answers', '**When does it fire?**', 'After a minute.', '- `limit` (number, query parameter, required, one of 10, 20): Page size.', 'Plain\ntext', '[here](/docs/x)', '![A](/a.png)']) {
    assert.ok(text.includes(part), `${part}\n---\n${text}`);
  }
  assert.doesNotMatch(text, /import|editors|<\/?\w/);
});

test('code is copied as it is: types, samples of Markdown, a block in a block, a diagram', () => {
  for (const code of ['`Promise<Document>`', '``a ` <B>``', '````md\n```js\nimport x from "y";\n```\n[a](/b)\n````', '~~~\n```\n<Card title="x" />\n~~~']) {
    assert.equal(mdxToMarkdown(`Text\n\n${code}\n\nEnd`), `Text\n\n${code}\n\nEnd`);
    assert.ok(mapProse(`[c](/d)\n${code}\n[c](/d)`, (prose) => prose.replaceAll('/', '#')).includes(code));
  }
  // A line in an attribute that looks like the start of a code block
  assert.equal(mdxToMarkdown('<Mermaid chart={`flowchart TD\n  A["one\\ntwo"] --> B\n~~~\n`} />\n\nEnd'), '```mermaid\nflowchart TD\n  A["one\\ntwo"] --> B\n~~~\n```\n\nEnd');
});

test('no tag takes long to read', () => {
  const nasty = [`<div ${'a={b} '.repeat(80)}title="<">x</div>`, `<Card title={"${'{'.repeat(400)}"}>`, '<'.repeat(20_000), '`'.repeat(5_000) + 'a', '{'.repeat(20_000), '<div '.repeat(4_000)];
  for (const text of nasty) {
    const started = performance.now();
    mdxToMarkdown(text);
    assert.ok(performance.now() - started < 500, `${text.slice(0, 20)}... took ${Math.round(performance.now() - started)} ms`);
  }
});

test('an API page keeps both examples, as JSON', async () => {
  const text = await textOf('/docs/api/agent-versions/changeagentversion');
  assert.match(text, /`POST https:\/\/api\.futureagi\.com\/simulate\/agent-definitions\/\{agent_id\}\/versions\/change\/`/);
  const [request, response] = codeOf(text).map((block) => JSON.parse(block.replace(/^```json\n|```$/g, '')));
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

test('every page: no tags are left, links work outside the site, and titles, links and inline code of the page are there', async () => {
  assert.ok(pages.length > 2000, `${pages.length} pages`);
  const wrong = [];
  for (const { href, title } of pages) {
    const text = await pageMarkdown(href, title);
    if (!text) { wrong.push(`${href}: empty`); continue; }
    const prose = proseOf(text);
    if (/\]\((?![a-z][a-z0-9+.-]*:)[^)]/i.test(prose)) wrong.push(`${href}: a link without a host`);
    if (/<\/?(?:[A-Z][a-z]\w+|div|span|section|figure|details|summary|img|video|iframe)[\s/>]/.test(prose)) wrong.push(`${href}: a tag`);

    const file = [`${DOCS_DIR}${href.slice(5)}.mdx`, `${DOCS_DIR}${href.slice(5)}/index.mdx`].find(existsSync);
    const source = readFileSync(file, 'utf8').replace(/^[ \t]*(`{3,}|~{3,})[\s\S]*?^[ \t]*\1$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    for (const [, name, shown, to] of source.matchAll(/<(Card|Accordion|Step|Tab|Expandable) title="([^"&\\]+)"(?: href="([^"#?]+)")?/g)) {
      if (!text.includes(shown)) wrong.push(`${href}: ${name} "${shown}"`);
      if (to && !text.includes(`](${new URL(to, SITE + href).href}`)) wrong.push(`${href}: link to ${to}`);
    }
  }
  assert.deepEqual(wrong.slice(0, 20), []);
});
