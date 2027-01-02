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

test('a field without a text is a line of its own', () => {
  const text = mdxToMarkdown('<ParamField body="sql" type="string" required />\n<ParamField body="reuse" type="boolean">\n  Use the last result.\n</ParamField>\n<ParamField body="end" type="string" />\n\n#### Returns');
  assert.deepEqual(text.split('\n').filter(Boolean), [
    '- `sql` (string, body parameter, required)', '- `reuse` (boolean, body parameter): Use the last result.', '- `end` (string, body parameter)', '#### Returns',
  ]);
});

test('the properties of a field stand under it, also those of a property', async () => {
  const text = mdxToMarkdown([
    '<ApiSection title="Response">', '  <ResponseField name="result" type="object">The list.</ResponseField>', '    <ApiCollapsible title="Show 2 properties">',
    '      <ResponseField name="rows" type="array">', '        The rows.', '        <ApiCollapsible title="Show 1 property">', '          <ResponseField name="id" type="string">Its id.</ResponseField>',
    '        </ApiCollapsible>', '      </ResponseField>', '      <ResponseField name="total" type="integer">How many.</ResponseField>', '    </ApiCollapsible>',
    '  <ResponseField name="status" type="boolean">`true`.</ResponseField>', '</ApiSection>', '<ApiSection title="Body">', '<ApiCollapsible title="Show 1 property">', '<ParamField body="x" type="string">X.</ParamField>', '</ApiCollapsible>', '</ApiSection>',
  ].join('\n'));
  assert.deepEqual(text.split('\n').filter(Boolean), [
    '**Response**', '- `result` (object): The list.', '  - `rows` (array): The rows.', '    - `id` (string): Its id.', '  - `total` (integer): How many.', '- `status` (boolean): `true`.',
    '**Body**', '- `x` (string, body parameter): X.',
  ]);
  // Groups without a field above them
  const group = (name) => `<ApiCollapsible title="Show 1 property">\n<ParamField body="${name}" type="string" />\n</ApiCollapsible>`;
  assert.deepEqual(mdxToMarkdown(`${group('a')}\n${group('b')}`).split('\n').filter(Boolean), ['- `a` (string, body parameter)', '- `b` (string, body parameter)']);
  const lines = (await textOf('/docs/api/datasets/list-datasets')).split('\n').map((line) => /^( *- `\w+`)/.exec(line)?.[1]);
  for (const field of ['- `result`', '  - `datasets`', '    - `id`', '  - `total_pages`']) assert.ok(lines.includes(field), field);
});

test('the indentation of components goes, and that of a list stays', () => {
  const block = ['```py', 'def f():', '    a = 1', '', '', '    return a', '```'];
  const indent = (lines, by) => lines.map((line) => line && ' '.repeat(by) + line);
  const list = ['1. First', '', ...indent(block, 3), '', '   More about it.', '2. Second', '   - a', '   - b'];
  const text = mdxToMarkdown(['<Steps>', '  <Step title="One">', '    Text.', '', ...indent(block, 4), '', ...indent(list, 4), '  </Step>', '</Steps>'].join('\n'));
  assert.equal(text, ['**One**', '', 'Text.', '', ...block, '', ...list].join('\n'));
});

test('tables and code in HTML become Markdown, and scripts are left out', () => {
  const text = mdxToMarkdown([
    '<script>{`run();`}</script>', '<table style={{ width: "9%" }}>', '  <tr><th>Name</th><th>Example</th></tr>',
    '  <tr>', '    <td><code>a.b</code></td>', "    <td><code>{`{'x': \"1|2\"}`}</code> or <code>1</code></td>", '  </tr>', '</table>',
  ].join('\n'));
  assert.equal(text, "| Name | Example |\n| --- | --- |\n| `a.b` | `{'x': \"1\\|2\"}` or `1` |");
  assert.equal(mdxToMarkdown('| a | b |\n|---|---|\n| one<br/>two | 3 |'), '| a | b |\n|---|---|\n| one two | 3 |');
});

test('a placeholder in the text is not a tag', () => {
  assert.equal(mdxToMarkdown('Call \\<tool> on &lt;server&gt; with \\{id\\} &lt; 3 and `\\<x>`'), 'Call \\<tool> on \\<server> with {id} < 3 and `\\<x>`');
});

test('an example is the value that the page shows: a string stays a string, and a file is sent as a form', async () => {
  const call = (rest) => mdxToMarkdown(`<ApiPlayground method="POST" endpoint="/x" ${rest} />`);
  for (const example of ['"1 + 2"', '{"1 + 2"}', '{`1 + 2`}']) assert.ok(call(`responseExample=${example}`).includes('```json\n"1 + 2"\n```'), example);
  for (const href of ['/docs/api/datasets/upload-dataset', '/docs/api/datasets/add-rows-from-file']) {
    const text = await textOf(href);
    assert.match(text, /```sh\ncurl -X POST [\s\S]*?-F "file=@data\.csv"/);
    assert.doesNotMatch(text, /\(binary\)/);
  }
  assert.match(await textOf('/docs/api/datasets/upload-dataset'), /-F "model_type=GenerativeLLM"/);
});

test('the steps for each editor are on the pages that show them as tabs', async () => {
  for (const href of ['/docs/falcon-ai/guides/use-the-mcp-server', '/docs/environments/guides/fix-with-your-coding-agent']) {
    const text = await textOf(href);
    for (const part of ['**Cursor**', '~/.cursor/mcp.json', 'claude mcp add futureagi --transport http https://api.futureagi.com/mcp', 'codex mcp login futureagi']) assert.ok(text.includes(part), `${href}: ${part}`);
  }
});

test('no tag takes long to read', () => {
  const nasty = ['<table>'.repeat(4_000), '<code>'.repeat(4_000), '{"'.repeat(20_000), ' '.repeat(20_000) + '\n', `<div ${'a={b} '.repeat(80)}title="<">x</div>`, `<Card title={"${'{'.repeat(400)}"}>`, '<'.repeat(20_000), '`'.repeat(5_000) + 'a', '{'.repeat(20_000), '<div '.repeat(4_000)];
  for (const text of nasty) {
    const started = performance.now();
    mdxToMarkdown(text);
    assert.ok(performance.now() - started < 500, `${text.slice(0, 20)}... took ${Math.round(performance.now() - started)} ms`);
  }
});

test('an API page shows the whole request, with the headers for the keys, and the response as JSON', async () => {
  const text = await textOf('/docs/api/agent-versions/changeagentversion');
  assert.match(text, /`POST https:\/\/api\.futureagi\.com\/simulate\/agent-definitions\/\{agent_id\}\/versions\/change\/`/);
  const [request, response] = codeOf(text);
  assert.match(request, /^```sh\ncurl -X POST .*\/versions\/change\/' \\\n  -H "X-Api-Key: YOUR_API_KEY" \\\n  -H "X-Secret-Key: YOUR_SECRET_KEY" \\\n/);
  assert.equal(JSON.parse(/-d '([\s\S]*)'\n```$/.exec(request)[1]).commit_message, 'Update system prompt and model');
  assert.equal(JSON.parse(response.replace(/^```json\n|```$/g, '')).version.version_number, 3);
  assert.match(text, /Example response \(201\):/);
  assert.match(await textOf('/docs/api/datasets/list-datasets'), /```sh\ncurl -X GET https:\/\/api\.futureagi\.com\/model-hub\/develops\/get-datasets\/ \\\n {2}-H "X-Api-Key/);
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
    if (/<\/?(?:[A-Z][a-z]\w+|div|span|section|figure|details|summary|img|video|iframe|table|td|script|style)[\s/>]/.test(prose)) wrong.push(`${href}: a tag`);
    if (/^ *- `[^`\n]+` \([^\n]*\): (?:- `|#)/m.test(text)) wrong.push(`${href}: two fields on one line`);
    if (/^ {6,}(?:`{3,}|~{3,})/m.test(text)) wrong.push(`${href}: a code block that shows its marks`);

    const file = [`${DOCS_DIR}${href.slice(5)}.mdx`, `${DOCS_DIR}${href.slice(5)}/index.mdx`].find(existsSync);
    const source = readFileSync(file, 'utf8').replace(/^[ \t]*(`{3,}|~{3,})[\s\S]*?^[ \t]*\1$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    for (const [, name, shown, to] of source.matchAll(/<(Card|Accordion|Step|Tab|Expandable) title="([^"&\\]+)"(?: href="([^"#?]+)")?/g)) {
      if (!text.includes(shown)) wrong.push(`${href}: ${name} "${shown}"`);
      if (to && !text.includes(`](${new URL(to, SITE + href).href}`)) wrong.push(`${href}: link to ${to}`);
    }
  }
  assert.deepEqual(wrong.slice(0, 20), []);
});
