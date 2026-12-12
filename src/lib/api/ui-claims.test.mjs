// A sentence about the UI cites frontend code (ui-claims.mjs). Launch review (DOCS-API-SWEEP
// fix-round-1 verify, 2026-10-23, finding 1): a reviewed "as the KPI card on the run page shows it",
// cited to a backend SQL line, passed the gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkUiClaims, uiSurfaces } from './ui-claims.mjs';
import { normaliseSentence, sentenceHash } from './page-text.mjs';

const ledgerOf = (rows) => ({
  commit: 'abc',
  sentences: Object.fromEntries(rows.map(([text, basis, at, cite]) => {
    const t = normaliseSentence(text);
    return [sentenceHash(t), { text: t, basis, at, cite }];
  })),
});
const back = (token) => ({ file: 'futureagi/simulate/utils/sql_query.py', lines: [373, 373], token });
const front = (token, extra = {}) => ({ file: 'frontend/src/routes/paths.js', lines: [1, 1], token, ...extra });

test('UI surfaces, and paging that is not one', () => {
  assert.deepEqual(uiSurfaces('Average response time in milliseconds, as the KPI card on the run page shows it'), ['card', 'run page']);
  assert.deepEqual(uiSurfaces('The dashboard offers American, Australian and Neutral'), ['dashboard', 'offers']);
  assert.deepEqual(uiSurfaces('Free-form instructions, typed into the persona editor of the dashboard'), ['editor', 'dashboard']);
  assert.deepEqual(uiSurfaces('Create keys on the Keys page (https://app.futureagi.com/dashboard/keys)'), ['Keys page']);
  assert.deepEqual(uiSurfaces('Pick it from the drop-down, or click Save in the form'), ['drop-down', 'click', 'form']);
  for (const paging of ['Results per page', 'Page number, starting from `1`', 'URL of the next page, or `null`', 'One page of personas', 'Zero-indexed page number', 'The page this response holds', 'This endpoint returns only the first page', 'Uploading a file as multipart form data', 'Free-form notes', 'Supports paging, name search and sort query parameters', 'The `app` field', 'Tabular data']) {
    assert.deepEqual(uiSurfaces(paging), [], paging);
  }
});

test('an API page makes no UI claim at all: a frontend citation excuses none (ruling 105, item 5)', () => {
  const out = checkUiClaims(ledgerOf([
    // The verifier's plant vf-reviewed-ui-kpi.
    ['Average response time in milliseconds, as the KPI card on the run page shows it', 'reviewed', ['test-executions/getkpis.mdx#response.avg_response'], [back('ROUND(AVG(response_time_ms)::numeric) AS avg_response,')]],
    // vf-gloss-ui-attribution, as a gloss.
    ['Free-form behavioral instructions, typed into the persona editor of the dashboard', 'gloss', ['personas/updatepersona.mdx#body.additional_instruction'], [back('additional_instruction = models.TextField(')]],
    // The Keys page sentences cited the frontend route that shows it; before ruling 105 that let them stand.
    ['Create keys on the Keys page (https://app.futureagi.com/dashboard/keys) of the dashboard', 'evidence', ['a.mdx#header.X-Api-Key'], [front("keys: `${ROOTS.DASHBOARD}/keys`,")]],
    ['The persona editor lists these values', 'reviewed', ['a.mdx#body.accent', 'b.mdx#body.accent'], [front('accentList', { at: ['a.mdx#body.accent'] }), back('accent = models.CharField(')]],
    ['Average response time in milliseconds', 'reviewed', ['test-executions/getkpis.mdx#response.avg_response'], [back('ROUND(AVG(response_time_ms)::numeric) AS avg_response,')]],
  ])).join('\n');
  assert.match(out, /"Average response time in milliseconds, as the KPI card on the run page" at test-executions\/getkpis\.mdx#response\.avg_response: names the UI \("card", "run page"\)/);
  assert.match(out, /typed into the persona editor of th" at personas\/updatepersona\.mdx#body\.additional_instruction: names the UI \("editor", "dashboard"\)/);
  assert.match(out, /"Create keys on the Keys page/);
  assert.match(out, /"The persona editor lists these values" at a\.mdx#body\.accent, b\.mdx#body\.accent/);
  assert.equal(out.split('\n').length, 4, 'one problem per entry; the plain KPI sentence passes');
});

// Launch review (verify after ruling 105, P3): six UI sentences with no surface word survived, each with
// its own self-signed ledger entry; the vocabulary now knows what a screen draws and how a person works it.
test('rendering and interaction words are UI claims; Django views and data words are not', () => {
  for (const t of [
    'The search box above the persona table matches the same way',
    'The run summary plots it as a bar',
    'A toast repeats it after the import',
    'The same text appears in the yellow banner',
    'Matching personas are highlighted and the rest are greyed out',
    'Press R in the run view to refresh it',
    'The persona creation flow offers the same five',
  ]) assert.ok(uiSurfaces(t).length, t);
  for (const t of [
    'The view answers 400 when the body is not JSON',
    'Display name for the agent',
    'Each row of the dataset holds one value per column',
    'Filter by agent type, search by name or assistant ID',
    'Auto-generate a conversation graph from the agent definition or prompt template',
    'Soft-deleted eval runs are skipped in both aggregations',
  ]) assert.deepEqual(uiSurfaces(t), [], t);
});

// Fix round 2 after ruling 105 (verify finding 3): the probe's surfaces that passed the backstop. Each is
// caught now; the ledger review stays the proof for a sentence no vocabulary knows.
test('the verify probe\'s product surfaces and the ways a person meets them are UI claims', () => {
  const caught = [
    'The tags are shown in the persona list',
    'Open it in the Agent Playground',
    'Studio uses the same value',
    'The wizard asks for it first',
    'It fills the dataset grid',
    'A notification is sent when it finishes',
    'Matches the voice selector',
    'Reviewers see it in their inbox',
    'Annotators see it above each simulated call',
    'The label appears next to the score',
  ];
  for (const text of caught) assert.ok(uiSurfaces(text).length, text);
  // Paging, the example and plain API words stay out.
  for (const text of ['`preview` defaults to `true`, and then the result is a conversion preview, shown in the example', 'Each `metrics` is left empty here; it holds what the block above shows', 'Returns a list of personas', 'Returns the run test UUID, name, and associated scenario list', 'The next page of results']) assert.deepEqual(uiSurfaces(text), [], text);
});
