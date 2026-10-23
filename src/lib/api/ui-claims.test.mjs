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
  assert.deepEqual(uiSurfaces('The dashboard offers American, Australian and Neutral'), ['dashboard']);
  assert.deepEqual(uiSurfaces('Free-form instructions, typed into the persona editor of the dashboard'), ['editor', 'dashboard']);
  assert.deepEqual(uiSurfaces('Create keys on the Keys page (https://app.futureagi.com/dashboard/keys)'), ['Keys page']);
  assert.deepEqual(uiSurfaces('Pick it from the drop-down, or click Save in the form'), ['drop-down', 'click', 'form']);
  for (const paging of ['Results per page', 'Page number, starting from `1`', 'URL of the next page, or `null`', 'One page of personas', 'Zero-indexed page number', 'The page this response holds', 'This endpoint returns only the first page', 'Uploading a file as multipart form data', 'Free-form notes', 'Supports paging, name search and sort query parameters', 'The `app` field', 'Tabular data']) {
    assert.deepEqual(uiSurfaces(paging), [], paging);
  }
});

test('the gate refuses a UI sentence with no frontend citation, whatever its basis', () => {
  const out = checkUiClaims(ledgerOf([
    // The verifier's plant vf-reviewed-ui-kpi.
    ['Average response time in milliseconds, as the KPI card on the run page shows it', 'reviewed', ['test-executions/getkpis.mdx#response.avg_response'], [back('ROUND(AVG(response_time_ms)::numeric) AS avg_response,')]],
    // vf-gloss-ui-attribution, as a gloss.
    ['Free-form behavioral instructions, typed into the persona editor of the dashboard', 'gloss', ['personas/updatepersona.mdx#body.additional_instruction'], [back('additional_instruction = models.TextField(')]],
    // The Keys page sentences cite the frontend route that shows it.
    ['Create keys on the Keys page (https://app.futureagi.com/dashboard/keys) of the dashboard', 'evidence', ['a.mdx#header.X-Api-Key'], [front("keys: `${ROOTS.DASHBOARD}/keys`,")]],
    // A frontend citation scoped to another location proves nothing here.
    ['The persona editor lists these values', 'reviewed', ['a.mdx#body.accent', 'b.mdx#body.accent'], [front('accentList', { at: ['a.mdx#body.accent'] }), back('accent = models.CharField(')]],
    ['Average response time in milliseconds', 'reviewed', ['test-executions/getkpis.mdx#response.avg_response'], [back('ROUND(AVG(response_time_ms)::numeric) AS avg_response,')]],
  ])).join('\n');
  assert.match(out, /"Average response time in milliseconds, as the KPI card on the run page" at test-executions\/getkpis\.mdx#response\.avg_response: names the UI \("card", "run page"\), and no citation there is frontend code/);
  assert.match(out, /typed into the persona editor of th" at personas\/updatepersona\.mdx#body\.additional_instruction: names the UI \("editor", "dashboard"\)/);
  assert.match(out, /"The persona editor lists these values" at b\.mdx#body\.accent/);
  assert.doesNotMatch(out, /at a\.mdx#body\.accent/);
  assert.doesNotMatch(out, /Keys page/);
  assert.equal(out.split('\n').length, 3);
});
