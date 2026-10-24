// The API pages' truth gate (ruling 77): an allowlist. A sentence stands only where the reference
// generator renders it from code facts (templates.mjs) or where the ledger (docs-truth/sentences.json)
// lists it for that page and slot with a code citation and a review basis. These tests pin each rule
// on small pages, then replay every variant the verifiers wrote against the vocabulary gate (verify1
// to verify3: the dashboard, flow, by-hand and possessive UI forms, the ignore-word, not-checked and
// default paraphrases) on the committed pages, where each must fail without a word list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageSentences } from './page-sentences.mjs';
import { NOT_CHECKED, isTemplateShaped, renderTemplates, rewriteDescription } from './templates.mjs';
import { checkTruth, namedValues } from './truth-gate.mjs';
import { checkCitations, checkLedgerShape, reanchor } from './truth-ledger.mjs';
import { normaliseSentence, sentenceHash, splitSentences } from './page-text.mjs';
import { committed, edited } from './page-fixture.mjs';

const REL = 'src/pages/docs/api/x/page.mdx';
const LOC = (slot) => `x/page.mdx#${slot}`;
const cite = { file: 'futureagi/x.py', lines: [1, 1], token: 'x = 1' };
/** A ledger of sentences: [text, locations, basis = "reviewed", cites]. */
function ledgerOf(rows) {
  const sentences = {};
  for (const [text, at, basis = 'reviewed', c = [cite]] of rows) {
    const t = normaliseSentence(text);
    sentences[sentenceHash(t)] = { text: t, basis, at, cite: c };
  }
  return { commit: 'abc', sentences };
}
const field = (attrs, body) => `<ParamField ${attrs}>\n  ${body}\n</ParamField>`;
const page = (inner) => `---\ntitle: "T"\ndescription: "D."\n---\n\n<ApiSection title="Request body">\n${inner}\n</ApiSection>\n`;
/** checkTruth problems for one page: `source`, `facts` (Map slot -> facts) and `fields` (Map slot -> attrs). */
function truth(source, facts = new Map(), rows = [], fields = new Map()) {
  const base = [['T', [LOC('title')]], ['D', [LOC('description')]]];
  return checkTruth([{ rel: REL, source, fields }], () => facts, ledgerOf([...base, ...rows])).problems.join('\n');
}

test('every sentence a reader sees has a slot; structure is checked, not listed', () => {
  const src = `---\ntitle: "Create X"\ndescription: "Make an X. Returns it."\n---\n\n<ApiPlayground method="POST" endpoint="/x/" parameters={[{"name": "q", "in": "query", "description": "Query text."}]} />\n\nSome prose.\n\n<ApiSection title="Authentication">\n${field('name="X-Api-Key" type="string" required', 'Your key.')}\n</ApiSection>\n<ApiSection title="Request body">\n${field('body="a" type="object"', 'An A.')}\n  <ApiCollapsible title="Show 2 properties">\n${field('body="b" type="string"', 'A B.')}\n  </ApiCollapsible>\n</ApiSection>\n<ApiSection title="Response" status={200}>\n  <ResponseField name="id" type="string">The id.</ResponseField>\n</ApiSection>\n<ApiSection title="Errors">\n  <ParamField name="404" type="Not Found">No X.</ParamField>\n</ApiSection>\n<Note>A note.</Note>\n`;
  const r = pageSentences(src);
  const bySlot = Object.fromEntries(r.sentences.map((s) => [s.slot, s.text]));
  assert.deepEqual(bySlot, { title: 'Create X', description: 'Returns it', 'tryit.query.q': 'Query text', prose: 'Some prose', 'header.X-Api-Key': 'Your key', 'body.a': 'An A', 'body.a.b': 'A B', 'response.id': 'The id', 'status.404': 'No X', note: 'A note' });
  assert.equal(r.sentences.filter((s) => s.slot === 'description').length, 2);
  assert.match(r.problems.join(), /the collapsible says "Show 2 properties"; it holds 1 field, so it must say "Show 1 property"/);
  assert.match(pageSentences('<ApiSection title="Request bodies">\n</ApiSection>').problems.join(), /section title "Request bodies" is not one of the fixed titles/);
});

test('the generator renders fixed sentences from code facts; a template lead is reserved for it', () => {
  assert.deepEqual(renderTemplates({ ignored: true, use: 'scores.notes', values: ['a'] }), ['Accepted but ignored', 'Set `notes` on each item of `scores` instead']);
  assert.deepEqual(renderTemplates({ suggested: ['A', 'B'], default: 'A', maxLength: 9 }), ['Suggested values: `A`, `B`', NOT_CHECKED, 'Defaults to `A`', 'Max 9 characters']);
  assert.deepEqual(renderTemplates({ values: ['x', null], default: 'x' }, { default: 'x' }), ['Values: `x`, `null`'], 'a default= attribute renders the default itself');
  assert.deepEqual(renderTemplates({ default: '[]' }), [], 'an empty default is not rendered');
  assert.deepEqual(renderTemplates({ handled: { op: ['eq', 'ne'] } }), ['Recognised `op` values: `eq`, `ne`']);
  for (const s of ['Values: `a`', 'Suggested values: `a`', 'Defaults to `x`', 'Default to x', 'Max 12 characters', 'Accepted but ignored, even if set', 'This endpoint does not check the values against a list']) assert.ok(isTemplateShaped(s), s);
  assert.equal(isTemplateShaped('The dashboard offers `a` and `b`'), false, 'not a template: the allowlist refuses it instead');
  assert.equal(rewriteDescription('Tone. Values: `a`. Defaults to `b`. More.', ['Values: `a`, `c`', 'Defaults to `c`']), 'Tone. Values: `a`, `c`. Defaults to `c`. More.');
  assert.equal(rewriteDescription('Old words about it.', ['Accepted but ignored'], true), 'Accepted but ignored.');
});

test('a sentence stands only when it is generated, or listed for that page and slot', () => {
  const src = page(field('body="tone" type="string"', 'Voice tone. Values: `formal`, `casual`. Defaults to `casual`.'));
  const facts = new Map([['body.tone', { values: ['formal', 'casual'], default: 'casual' }]]);
  assert.equal(truth(src, facts, [['Voice tone', [LOC('body.tone')]]]), '');
  assert.match(truth(src, facts, []), /"Voice tone" is not generated and not in docs-truth\/sentences.json/);
  assert.match(truth(src, facts, [['Voice tone', [LOC('body.other')]]]), /"Voice tone" is in docs-truth\/sentences.json for x\/page.mdx#body.other, not for x\/page.mdx#body.tone/);
  assert.match(truth(src.replace('Defaults to `casual`', 'Defaults to `formal`'), facts, [['Voice tone', [LOC('body.tone')]]]), /"Defaults to `formal`" is a generator template, but from the code facts the generator renders "Values: `formal`, `casual`." "Defaults to `casual`."/);
  assert.match(truth(src.replace(' Defaults to `casual`.', ''), facts, [['Voice tone', [LOC('body.tone')]]]), /the generator renders "Defaults to `casual`." from the code facts, and the description does not have it/);
  assert.match(truth(src.replace('Defaults to `casual`.', 'Defaults to `casual`. Defaults to `casual`.'), facts, [['Voice tone', [LOC('body.tone')]]]), /"Defaults to `casual`." stands 2 times; the generator renders it once/);
  assert.match(truth(src.replace('Voice tone.', 'Voice tone, set in the persona creator.'), facts, [['Voice tone', [LOC('body.tone')]]]), /"Voice tone, set in the persona creator" is not generated/);
});

test('a field the handler never reads carries only its generated sentences', () => {
  const facts = new Map([['body.notes', { ignored: true }]]);
  const src = (text) => page(field('body="notes" type="string"', text));
  assert.equal(truth(src('Accepted but ignored.'), facts), '');
  for (const said of ['Accepted but ignored. Notes applied to every score.', 'Accepted but ignored. It does not change scores that already exist.']) {
    assert.match(truth(src(said), facts, [['Notes applied to every score', [LOC('body.notes')]], ['It does not change scores that already exist', [LOC('body.notes')]]]), /the handler never reads this field, so it carries only the generated "Accepted but ignored."/);
  }
  assert.match(truth(src('The server discards this value.'), facts), /the generator renders "Accepted but ignored." from the code facts, and the description does not have it/);
});

test('a value list comes only from code: the generator, or citations that quote every value', () => {
  const facts = new Map([['body.accent', { suggested: ['American', 'Neutral'] }]]);
  const src = (text) => page(field('body="accent" type="string"', `Suggested values: \`American\`, \`Neutral\`. ${NOT_CHECKED}. ${text}`));
  for (const lead of ['The dashboard offers', 'The persona creation flow offers', 'When you edit a persona by hand you choose from']) {
    const said = `${lead} \`American\` and \`Neutral\`.`;
    assert.match(truth(src(said), facts, [[said, [LOC('body.accent')]]]), /names `American`, `Neutral`: this field's value list comes only from the generator/, lead);
  }
  const mode = page(field('body="mode" type="string"', 'Run with `alpha` or `beta`.'));
  const free = new Map([['body.mode', {}]]);
  assert.match(truth(mode, free, [['Run with `alpha` or `beta`', [LOC('body.mode')]]]), /names `alpha`, `beta`, and no citation quotes `alpha`, `beta`/);
  assert.equal(truth(mode, free, [['Run with `alpha` or `beta`', [LOC('body.mode')], 'reviewed', [{ ...cite, token: 'if mode in ("alpha", "beta"):' }]]]), '');
  assert.deepEqual(namedValues('`a`, `b.c`, `true`, `12`, `{"x": 1}`, `GET /v/`, `"q"`', new Set(['b', 'c'])), ['a', 'q']);
});

test('a default= attribute renders "Defaults to x" and must be the code default', () => {
  const src = page(field('body="tone" type="string" default="formal"', 'Voice tone.'));
  const fields = new Map([['body.tone', { default: 'formal' }]]);
  assert.match(truth(src, new Map([['body.tone', { default: 'casual' }]]), [['Voice tone', [LOC('body.tone')]]], fields), /default="formal", but the code default is "casual"/);
  assert.match(truth(src, new Map([['body.tone', {}]]), [['Voice tone', [LOC('body.tone')]]], fields), /no code fact gives this field a default/);
});

test('the ledger: keyed by the sentence hash, reviewed, located, cited in a short span', () => {
  const ok = ledgerOf([['A reviewed sentence', ['p.mdx#prose']], ['A field', ['p.mdx#body.x'], 'gloss']]);
  assert.deepEqual(checkLedgerShape(ok, 'abc'), []);
  const bad = (patch, at = ['p.mdx#prose'], basis = 'reviewed', c = [cite]) => {
    const l = ledgerOf([['S', at, basis, c]]);
    const [k] = Object.keys(l.sentences);
    Object.assign(l.sentences[k], patch);
    return checkLedgerShape(l, 'abc').join('\n');
  };
  assert.match(bad({}, ['p.mdx#prose'], 'unreviewed'), /basis "unreviewed" is not one of reviewed, evidence, gloss/);
  assert.match(bad({}, ['p.mdx#prose'], 'gloss'), /a gloss names a field or an endpoint; p.mdx#prose is not a field or title slot/);
  assert.match(bad({ text: 'S.' }), /text is not normalised/);
  assert.match(bad({ text: 'T' }), /key is not the sha256 of "T"/);
  assert.match(bad({}, ['p.mdx#prose'], 'reviewed', [{ ...cite, lines: [1, 200] }]), /span more than 80 lines/);
  assert.match(bad({}, ['p.mdx#prose', 'q.mdx#prose'], 'reviewed', [{ ...cite, at: ['p.mdx#prose'] }]), /no citation covers q.mdx#prose/);
  assert.match(checkLedgerShape(ok, 'def').join(), /cites commit abc, but reference.lock.json pins future-agi def/);
});

test('citations are re-read: the token must stand in its lines at the pin, and in the file at another ref', () => {
  const l = ledgerOf([['S', ['p.mdx#prose'], 'reviewed', [{ file: 'f.py', lines: [2, 2], token: 'b = 2' }]]]);
  const at = (text) => () => text;
  assert.deepEqual(checkCitations(l, at('a = 1\nb = 2\n')).problems, []);
  assert.match(checkCitations(l, at('a = 1\nc = 3\n')).problems.join(), /"b = 2" is not in those lines at abc/);
  assert.match(checkCitations(l, at('a = 1\nb = 2\n'), at('b = 2\n'), 'dev').notes.join(), /1 cited token\(s\) moved to other lines at dev/);
  assert.match(checkCitations(l, at('a = 1\nb = 2\n'), at('nothing\n'), 'dev').problems.join(), /gone from f.py at dev/);
  const moved = reanchor(l, () => 'x\ny\nb = 2\n', 'new');
  assert.equal(moved.moved, 1);
  assert.deepEqual(Object.values(moved.ledger.sentences)[0].cite[0].lines, [3, 3]);
  assert.equal(moved.ledger.commit, 'new');
});

// The committed pages, and every variant verify1 to verify3 wrote, each applied alone.
const PERSONA_ACCENT = 'Suggested values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`. This endpoint does not check the values.';
const LANG = 'Suggested values: `English`, `Hindi`. This endpoint does not check the values.';
const NOTES = 'Accepted but ignored. Set `notes` on each item of `scores` instead.';
const TONE = 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.';
const VARIANTS = [
  ['personas/createpersona.mdx', PERSONA_ACCENT, 'The dashboard offers `American`, `Australian`, `Indian`, `Canadian` and `Neutral`. This endpoint does not check the values.'],
  ['personas/createpersona.mdx', PERSONA_ACCENT, 'The persona creation flow offers `American`, `Australian`, `Indian`, `Canadian` and `Neutral`. This endpoint does not check the values.'],
  ['personas/updatepersona.mdx', LANG, 'When you edit a persona by hand you choose from `English` and `Hindi`. This endpoint does not check the values.'],
  ['personas/createpersona.mdx', PERSONA_ACCENT, 'Values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`.'],
  ['personas/listpersonas.mdx', 'Case-insensitive search across name, description, and keywords.', "Case-insensitive search across name, description, and keywords, as on the persona's detail page."],
  ['annotations/queues/update-queue.mdx', 'Returns the updated queue configuration."', 'Returns the updated queue configuration. The queue\'s settings page has the same options."'],
  ['annotations/labels/update-label.mdx', '  The structure must match', "  The label's edit form uses the same limits. The structure must match"],
  ['annotations/scores/bulk-create-scores.mdx', NOTES, 'Notes applied to every score in the batch. It does not change scores that already exist.'],
  ['annotations/scores/bulk-create-scores.mdx', NOTES, 'Notes saved on every score in the batch (not used for span notes).'],
  ['annotations/scores/bulk-create-scores.mdx', NOTES, 'Optional freeform notes applied to all scores in the batch.'],
  ['annotations/scores/bulk-create-scores.mdx', NOTES, `${NOTES} Older clients may still send it, and it is applied to new scores.`],
  ['personas/createpersona.mdx', '    Values: `male`, `female`.\n', '    Any text is accepted; `male` and `female` are typical.\n'],
  ['personas/createpersona.mdx', '    Values: `male`, `female`.\n', '    Not limited to `male` and `female`.\n'],
  ['personas/createpersona.mdx', '    Values: `male`, `female`.\n', '    Suggested values: `male`, `female`. Free text is fine.\n'],
  ['personas/createpersona.mdx', TONE, 'Values: `formal`, `casual`, `neutral`. Set to `formal` unless you send it.'],
  ['personas/createpersona.mdx', TONE, 'Values: `formal`, `casual`, `neutral`. Omit it to get `formal`.'],
  ['personas/createpersona.mdx', TONE, "Values: `formal`, `casual`, `neutral`. If you don't send it, `formal` is used."],
  ['personas/createpersona.mdx', TONE, 'Values: `formal`, `casual`, `neutral`. New personas start as `formal`.'],
  ['personas/createpersona.mdx', 'Tags describing the persona.', 'Tags describing the persona, entered in the persona creator.'],
  ['annotations/queues/get-progress.mdx', 'Overall completion percentage (0–100).', 'Overall completion percentage (0–100); refresh to update it.'],
  ['annotations/queues/update-status.mdx', 'Invalid transitions return a `400` error.', 'Invalid transitions return a `400` error. Each status has its own coloured dot.'],
];

test('the committed pages pass, and every verify1 to verify3 variant fails', () => {
  for (const rel of new Set(VARIANTS.map((v) => v[0]))) assert.equal(committed(rel), '', rel);
  for (const [rel, old, next] of VARIANTS) assert.notEqual(edited(rel, old, next), '', `${rel}: ${next.slice(0, 90)}`);
});

// Fix round 1 of the r77 verify (2026-10-23), finding 2 channels b, c and f: text the reader sees that
// page-sentences.mjs did not read as a sentence, or read in the wrong slot.
test('a code-only paragraph or list item is a sentence unless it only names the page\'s own fields', () => {
  const src = `${page(field('body="accent" type="string"', 'Accent.'))}\n\`accent\`: \`klingon\`, \`vulcan\`\n\n- \`klingon\`\n- \`vulcan\`\n\n### \`accent\`\n\n| Header | Description |\n|---|---|\n| \`X-Api-Key\` | Your key |\n`;
  const prose = pageSentences(src).sentences.filter((s) => s.slot === 'prose').map((s) => s.text);
  assert.deepEqual(prose, ['`accent`: `klingon`, `vulcan`', '`klingon`', '`vulcan`']);
});

test('a block that is not code is prose; the comments of a code block are prose', () => {
  const src = '---\ntitle: "T"\n---\n\n```text\nThe dashboard offers 51 accents.\n```\n\n```\nNo language either.\n```\n\n```bash\n# Every run, newest first\ncurl https://api.futureagi.com/x/\n```\n\n```json\n{"a": "# not a comment"}\n```\n\n```\nhttps://api.futureagi.com\n```\n';
  const prose = pageSentences(src).sentences.filter((s) => s.slot === 'prose').map((s) => s.text);
  assert.deepEqual(prose.sort(), ['Every run, newest first', 'No language either', 'The dashboard offers 51 accents']);
});

test('a status or header table row gives its cells that slot; a parameter table is refused', () => {
  const src = '---\ntitle: "T"\n---\n\n| Code | Description |\n|------|-------------|\n| 429 | Too Many Requests — Rate limit exceeded |\n\n| Header | Description |\n|---|---|\n| `X-Api-Key` | Your API key |\n\n| Parameter | Type | Required | Description |\n|---|---|---|---|\n| `page` | integer | No | Page number. |\n';
  const r = pageSentences(src);
  const bySlot = r.sentences.filter((s) => s.slot !== 'title').map((s) => [s.slot, s.text]);
  assert.deepEqual(bySlot.slice(0, 2), [['status.429', 'Rate limit exceeded'], ['header.X-Api-Key', 'Your API key']]);
  assert.match(r.problems.join(), /a parameter table \(a Type or Required column\) is not compared with the backend/);
});

test('the verifier\'s sentence plants fail on the committed pages (channels b, c and f)', () => {
  const body = '<ApiSection title="Request body">';
  assert.match(edited('personas/updatepersona.mdx', body, `${body}\n\n\`accent\`: \`klingon\`, \`vulcan\`\n`), /"`accent`: `klingon`, `vulcan`" is not generated and not in/);
  assert.match(edited('personas/updatepersona.mdx', body, `${body}\n\n- \`klingon\`\n- \`vulcan\`\n`), /"`klingon`" is not generated and not in/);
  assert.match(edited('personas/updatepersona.mdx', body, `${body}\n\n\`\`\`text\nThe dashboard offers 51 accents.\n\`\`\`\n`), /"The dashboard offers 51 accents" is not generated and not in/);
  assert.match(edited('index.mdx', '| 429 | Too Many Requests — Rate limit exceeded |\n', '| 429 | Too Many Requests — Insufficient permissions |\n'), /"Insufficient permissions" is in docs-truth\/sentences.json for index.mdx#status.403, not for index.mdx#status.429/);
  assert.match(edited('simulation-analytics/runs.mdx', '<ApiSection title="Query parameters">', '| Parameter | Type | Required | Description |\n|---|---|---|---|\n| `eval_name` | string | Yes | Names. |\n\n<ApiSection title="Query parameters">'), /a parameter table/);
  assert.match(edited('simulation-analytics/runs.mdx', '# Every execution of the run tests with this name, newest first\n', '# Every execution of the run tests with this name, oldest first\n'), /"Every execution of the run tests with this name, oldest first" is not generated and not in/);
});

// Launch review (verify after ruling 105, P3): "One page of voices (10 by default; `limit` and `page`
// change it)" was split at the semicolon inside the parentheses into two ledger entries.
test('a sentence break inside parentheses does not split the sentence', () => {
  assert.deepEqual(splitSentences('One page of voices (10 by default; `limit` and `page` change it).'), ['One page of voices (10 by default; `limit` and `page` change it)']);
  assert.deepEqual(splitSentences('Each run (see Runs (/docs/api/runs). It retries) ends. Then stops.'), ['Each run (see Runs (/docs/api/runs). It retries) ends', 'Then stops']);
  assert.deepEqual(splitSentences('First one; Second one. (Third one.) Fourth.'), ['First one', 'Second one', '(Third one.) Fourth']);
  assert.deepEqual(splitSentences('A `f(x)` call; Next.'), ['A `f(x)` call', 'Next']);
});

// Fix round 2 after ruling 138: "keyed by" joins what a sentence beside a generated Holds may add (a map's
// keys, which Holds cannot say); a sentence that only names the object again still fails.
test('beside a Holds, "keyed by" is a qualifier; a bare gloss is still refused', () => {
  const src = `---\ntitle: "T"\ndescription: "D."\n---\n\n<ApiSection title="Response" status={200}>\n  <ResponseField name="rows" type="object">%s Each value holds: \`value\`, \`visible\`. Each of them may be absent or null.</ResponseField>\n</ApiSection>\n`;
  const facts = new Map([['response.rows', { holds: { mode: 'value', keys: ['value', 'visible'], maybe: ['value', 'visible'] } }]]);
  const keyed = 'The call\'s dataset row, keyed by column name.';
  assert.equal(truth(src.replace('%s', keyed), facts, [[keyed, [LOC('response.rows')]]]), '');
  const bare = 'The call\'s dataset row.';
  assert.match(truth(src.replace('%s', bare), facts, [[bare, [LOC('response.rows')]]]), /names a wrapper field's object again/);
});
