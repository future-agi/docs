// Shown text outside sentences (shown-text.mjs): attribute values the components print, status table
// rows, code block tab titles and card titles. Each rule on a small page, then the verifier's plants
// of the r77 fix-round verify (finding 2, channels a, e and f) on the committed pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REASON_PHRASES, TYPE, apiNavGroups, shownTextProblems } from './shown-text.mjs';
import { ROOT, edited } from './page-fixture.mjs';

const REL = 'src/pages/docs/api/x/page.mdx';
const nav = apiNavGroups(fs.readFileSync(path.join(ROOT, 'src/lib/navigation.ts'), 'utf8'));
const shown = (src, n = nav) => shownTextProblems(REL, src, n).join('\n');

test('a field type is type words only; every type the pages use is one', () => {
  for (const t of ['string', 'array of string', 'array of objects', 'array of UUIDs', 'string or null', 'string | null', 'number | boolean | array | null', 'ISO-8601 datetime', 'string | file', 'any']) assert.ok(TYPE.test(t), t);
  for (const t of ['array of string, at most 10', 'string (from the dashboard)', 'Not Found', 'integer, 1 to 500']) assert.ok(!TYPE.test(t), t);
  assert.match(shown('<ParamField body="k" type="array of string, at most 10" optional>K.</ParamField>'), /typed "array of string, at most 10"/);
  assert.equal(shown('<ParamField body="k" type="array of string" optional>K.</ParamField>'), '');
});

test('an Errors row prints its code\'s reason phrase, once per code', () => {
  assert.equal(shown('<ParamField name="404" type="Not Found">No X.</ParamField>'), '');
  assert.match(shown('<ParamField name="404" type="Not Found in the dashboard">No X.</ParamField>'), /404 row's type is "Not Found in the dashboard"/);
  assert.match(shown('<ParamField name="418" type="Too Many Requests">Slow.</ParamField>'), /reason phrase "of a known code"/);
  assert.match(shown('<ParamField name="404" type="Not Found">A.</ParamField>\n<ParamField name="404" type="Not Found">B.</ParamField>'), /status 404 is listed twice/);
});

test('a status table row starts with its code\'s reason phrase, and no code repeats', () => {
  const table = (rows) => `| Code | Description |\n|------|-------------|\n${rows}\n`;
  assert.equal(shown(table('| 429 | Too Many Requests — Rate limit exceeded |')), '');
  assert.match(shown(table('| 429 | Too Many Requests — Rate limit exceeded |\n| 418 | Too Many Requests — Rate limit exceeded |')), /418 row says "Too Many Requests"/);
  assert.match(shown(table('| 429 | Too Many Requests — A |\n| 429 | Too Many Requests — B |')), /status 429 is listed twice/);
});

test('response status texts and Authentication header types are fixed', () => {
  assert.match(shown('<ApiPlayground method="GET" endpoint="/x/" responseStatus={201} responseStatusText="Saved" />'), /responseStatusText="Saved" on status 201; it prints the reason phrase "Created"/);
  assert.equal(shown('<ApiPlayground method="GET" endpoint="/x/" responseStatus={204} responseStatusText="No Content" />'), '');
  assert.match(shown('<ApiSection title="Response" status={200} statusText="OK, saved">\n</ApiSection>'), /statusText="OK, saved" on status 200/);
  assert.match(shown('<ApiSection title="Authentication">\n<ParamField name="X-Api-Key" type="API Key from the dashboard" required>K.</ParamField>\n</ApiSection>'), /X-Api-Key header's type is "API Key from the dashboard"; it is "API Key"/);
  assert.equal(REASON_PHRASES[402], 'Payment Required');
});

test('ParamField enum={...} is refused: a value list comes only from the generator', () => {
  assert.match(shown('<ParamField body="k" type="string" enum={["a", "b"]}>K.</ParamField>'), /prints an "Allowed values" list/);
});

test('a code block\'s tab title is its language\'s own', () => {
  assert.equal(shown('```python Python\nx = 1\n```\n```bash cURL\ncurl x\n```'), '');
  assert.match(shown('```python Python (from the dashboard)\nx = 1\n```'), /a python block titled "Python \(from the dashboard\)"; its tab title is "Python"/);
  assert.match(shown('```json Example\n{}\n```'), /its tab title is none/);
});

test('a card linking to an API page carries its navigation group\'s title', () => {
  assert.equal(nav.get('/docs/api/personas/createpersona'), 'Personas');
  assert.equal(shown('<Card title="Personas" href="/docs/api/personas/createpersona" icon="code" />'), '');
  assert.match(shown('<Card title="Personas (edit them in the dashboard)" href="/docs/api/personas/createpersona" icon="code" />'), /its title is the navigation group's, "Personas"/);
  assert.match(shown('<Card title="X" href="/docs/api/nope/missing" icon="code" />'), /which no API navigation group holds/);
  // Every card on the landing page links to a page the rendered navigation holds.
  const index = fs.readFileSync(path.join(ROOT, 'src/pages/docs/api/index.mdx'), 'utf8');
  assert.equal(shownTextProblems('src/pages/docs/api/index.mdx', index, nav).join('\n'), '');
});

test('the verifier\'s shown-text plants fail on the committed pages', () => {
  assert.match(edited('personas/updatepersona.mdx', '<ParamField name="404" type="Not Found">', '<ParamField name="404" type="Not Found in the dashboard">'), /404 row's type/);
  assert.match(edited('personas/updatepersona.mdx', '  responseStatusText="OK"\n', '  responseStatusText="Saved in the dashboard"\n'), /responseStatusText="Saved in the dashboard"/);
  assert.match(edited('personas/updatepersona.mdx', '<ParamField body="keywords" type="array of string" optional>', '<ParamField body="keywords" type="array of string, at most 10" optional>'), /typed "array of string, at most 10"/);
  assert.match(edited('index.mdx', '<Card title="Personas"', '<Card title="Personas (edit them in the dashboard)"'), /navigation group's, "Personas"/);
  assert.match(edited('index.mdx', '| 429 | Too Many Requests — Rate limit exceeded |\n', '| 429 | Too Many Requests — Rate limit exceeded |\n| 418 | Too Many Requests — Rate limit exceeded |\n'), /418 row says "Too Many Requests"/);
});
