// Markup no sentence channel reads (page-markup.mjs), the channels page-sentences.mjs now reads (HTML
// tag attributes, a comment after code, a code-only table cell) and a hand sentence that restates a
// generated default or length (truth-gate.mjs restatedFacts). Launch review (DOCS-API-SWEEP
// fix-round-1 verify, 2026-10-23, findings 2 and 3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageMarkupProblems } from './page-markup.mjs';
import { pageSentences, trailingComment } from './page-sentences.mjs';
import { checkTruth, restatedFacts } from './truth-gate.mjs';
import { normaliseSentence, sentenceHash } from './page-text.mjs';

const REL = 'src/pages/docs/api/x/page.mdx';
const markup = (src) => pageMarkupProblems(REL, `---\ntitle: "T"\ndescription: "D."\n---\n\n${src}\n`).join('\n');
const prose = (src) => pageSentences(`---\ntitle: "T"\ndescription: "D."\n---\n\n${src}\n`).sentences.filter((s) => s.slot !== 'title' && s.slot !== 'description').map((s) => `${s.slot}: ${s.text}`);

test('an expression prop, an MDX expression and an import or export are refused', () => {
  assert.match(markup('<Card title={"The dashboard offers 51 accents"} href="https://x" />'), /<Card title=\{\.\.\.\}> prints what the expression evaluates to/);
  assert.match(markup('<Note title={"Restore it from the archive tab"}>\n  Soft delete.\n</Note>'), /<Note title=\{\.\.\.\}>/);
  assert.match(markup('<Tooltip tip={"Fifty-one accents."}>`accent`</Tooltip>'), /<Tooltip tip=\{\.\.\.\}>/);
  const exported = markup('export const tipText = "The dashboard offers 51 accents.";\n\n<Tooltip tip={tipText}>`accent`</Tooltip>');
  assert.match(exported, /an export statement on an API page/);
  assert.match(exported, /<Tooltip tip=\{\.\.\.\}>/);
  assert.match(markup('Some text {"The dashboard offers 51 accents."} here.'), /an MDX expression \{\.\.\.\} in the text/);
  // Data props, code spans and code blocks are not expressions to refuse.
  assert.equal(markup('<ApiPlayground method="GET" endpoint="/x/{id}/" responseStatus={200} requestBody={{"a": 1}} parameters={[{"name": "id", "in": "path", "required": true, "description": "The id.", "type": "string"}]} />\n\nSend `{"a": 1}` as the body.\n\n```python\nimport requests\nx = {"a": 1}\n```'), '');
});

test('a Try it parameter has only the keys the panel renders, and a type of type words', () => {
  const play = (p) => markup(`<ApiPlayground method="GET" endpoint="/x/" parameters={[${p}]} />`);
  assert.match(play('{"name": "simulation_type", "in": "query", "description": "Type.", "type": "string", "enum": ["voice", "text", "chat"]}'), /Try it parameter simulation_type: key "enum" prints a value dropdown/);
  assert.match(play('{"name": "q", "in": "query", "description": "Q.", "type": "string", "placeholder": "from the dashboard"}'), /key "placeholder" is not one the Try it panel renders/);
  assert.match(play('{"name": "q", "in": "query", "description": "Q.", "type": "string, set in the dashboard"}'), /typed "string, set in the dashboard"/);
  assert.equal(play('{"name": "q", "in": "query", "required": false, "description": "Q.", "type": "integer"}'), '');
});

test('a json block parses, and stands in its field or under a 2xx heading', () => {
  assert.match(markup('```json\n// The dashboard offers 51 accents.\n{"status": true}\n```'), /a json block that does not parse[\s\S]*outside a field and not under a 2xx heading/);
  assert.match(markup('```json\n{"accent_code": "klingon"}\n```'), /a json block outside a field and not under a 2xx heading/);
  assert.match(markup('### 404 — Not found\n\n```json\n{"status": false}\n```'), /not under a 2xx heading/);
  assert.equal(markup('### 200 — By `id`\n\n```json\n{"status": true}\n```'), '');
  assert.equal(markup('<ParamField query="filters" type="string">\n  Filters.\n\n  ```json\n  [{"column_id": "status"}]\n  ```\n</ParamField>'), '');
  assert.match(markup('<ParamField query="filters" type="string">\n  Filters.\n\n  ```json\n  [{"column_id": "status"}] // the dashboard\'s\n  ```\n</ParamField>'), /does not parse/);
});

test('HTML attributes, a comment after code and a code-only value cell are sentences', () => {
  assert.deepEqual(prose('<img alt="The dashboard offers 51 accents." src="/x.png" />'), ['prose: The dashboard offers 51 accents']);
  assert.deepEqual(prose('<span title="Typed into the editor.">Persona text.</span>'), ['prose: Typed into the editor', 'prose: Persona text']);
  assert.deepEqual(prose('<abbr title="Fifty-one accents.">`accent`</abbr>'), ['prose: Fifty-one accents', 'prose: `accent`']);
  assert.deepEqual(prose('```python\nimport requests  # the dashboard offers 51 accents\nurl = "https://x/#frag"  # see the docs\n```'), ['prose: the dashboard offers 51 accents', 'prose: see the docs']);
  assert.deepEqual(prose('```javascript\nfetch("https://x/y"); // from the dashboard\nconst u = `a//b`;\n```'), ['prose: from the dashboard']);
  assert.deepEqual(prose('```bash\ncurl "https://x/#a" -H "X: y" # comment\necho $#\n```'), ['prose: comment']);
  assert.equal(trailingComment('python', 'x = "a # b"'), null);
  assert.equal(trailingComment('bash', '#!/bin/bash'), null);
  // A table of values is a list of claims; a table of the page's own names or of headers is structure.
  assert.deepEqual(prose('| Value |\n|---|\n| `klingon` |\n| `vulcan` |'), ['prose: `klingon`', 'prose: `vulcan`']);
  assert.deepEqual(prose('<ParamField body="accent" type="string">\n  Accent.\n</ParamField>\n\n| Field |\n|---|\n| `accent` |\n| `X-Api-Key` |'), ['body.accent: Accent']);
});

test('a hand sentence that restates the generated default or maximum length fails', () => {
  assert.equal(restatedFacts('Whether this label is required for annotators (default: false)', ['Defaults to `false`']), 'a default');
  assert.equal(restatedFacts('Default: `"elevenlabs"`', ['Defaults to `elevenlabs`', 'Max 100 characters']), 'a default');
  assert.equal(restatedFacts('When `true` (the default), returns a preview', [], { default: 'true' }), 'a default');
  assert.equal(restatedFacts('Must be 1–255 characters', ['Max 255 characters']), 'the maximum length 255');
  assert.equal(restatedFacts('Maximum 100,000 characters', ['Max 100000 characters']), 'the maximum length 100000');
  assert.equal(restatedFacts('Cannot exceed 255 characters', ['Max 255 characters']), 'the maximum length 255');
  assert.equal(restatedFacts('Name for the test run', ['Max 255 characters']), null);
  assert.equal(restatedFacts('Uses 2550 tokens', ['Max 255 characters']), null);
  assert.equal(restatedFacts('The default queue is used', ['Max 255 characters']), null, 'no default shown, so naming one is not a restatement');
  // On a page: the sentence is in the ledger for its slot, and still fails.
  const t = normaliseSentence('Voice provider. Default: `"elevenlabs"`');
  const src = '---\ntitle: "T"\ndescription: "D."\n---\n\n<ApiSection title="Request body">\n<ParamField body="voice_provider" type="string">\n  Voice provider. Default: `"elevenlabs"`. Defaults to `elevenlabs`. Max 100 characters.\n</ParamField>\n</ApiSection>\n';
  const rows = ['T', 'D', 'Voice provider', 'Default: `"elevenlabs"`'].map((x, i) => [normaliseSentence(x), ['x/page.mdx#title', 'x/page.mdx#description', 'x/page.mdx#body.voice_provider', 'x/page.mdx#body.voice_provider'][i]]);
  const ledger = { commit: 'abc', sentences: Object.fromEntries(rows.map(([x, at]) => [sentenceHash(x), { text: x, basis: 'reviewed', at: [at], cite: [{ file: 'futureagi/x.py', lines: [1, 1], token: 'x' }] }])) };
  void t;
  const out = checkTruth([{ rel: REL, source: src, fields: new Map([['body.voice_provider', {}]]) }], () => new Map([['body.voice_provider', { default: 'elevenlabs', maxLength: 100 }]]), ledger).problems.join('\n');
  assert.match(out, /body\.voice_provider: "Default: `"elevenlabs"`" states a default, which the field already shows/);
});
