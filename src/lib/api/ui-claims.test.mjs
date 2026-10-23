// Sentences about the user interface on API pages must cite the frontend code they describe
// (src/lib/api/ui-claims.mjs). Launch-review finding (r4 docs r3 verify2, P2): ten "The dashboard
// offers ..." sentences on the persona pages named lists the dashboard does not show; the class fix
// found "find and manage your API keys in the Dashboard under Settings" on 144 pages, also false.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkUiClaims, uiSentences, visibleLines } from './ui-claims.mjs';
import { loadEvidence, readApiSources } from '../../../scripts/tools/api-contract-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const evidence = loadEvidence(ROOT);
const FILE = 'src/data/api/backend-evidence.json';
const check = (pgs, claims = evidence.uiClaims, readFile = null) => checkUiClaims(pgs, claims, readFile, FILE, evidence.notUi);
const pages = readApiSources(ROOT);
const page = (rel) => pages.find((p) => p.rel === `src/pages/docs/api/${rel}`);
const withEdit = (rel, old, next) => {
  const p = page(rel);
  assert.equal(p.source.split(old).length - 1, 1, `${rel}: ${old}`);
  return pages.map((q) => (q === p ? { ...q, source: q.source.replace(old, next) } : q));
};

test('the committed API pages pass: every UI sentence is cited', () => {
  assert.deepEqual(check(pages), []);
});

test('the old key boilerplate (Dashboard under Settings) fails', () => {
  const old = 'Create keys on the [Keys page](https://app.futureagi.com/dashboard/keys) of the dashboard, which organization Owners and Admins and workspace Admins can open.';
  const out = check(withEdit('personas/createpersona.mdx', old, 'You can find and manage your API keys in the [Dashboard](https://app.futureagi.com) under Settings.'));
  assert.equal(out.length, 1);
  assert.match(out[0], /createpersona\.mdx:\d+: "You can find and manage your API keys in the Dashboard \(https:\/\/app\.futureagi\.com\) under Settings" describes the user interface/);
});

test('a dashboard sentence with no value list fails too (not only the value-list rule)', () => {
  const out = check(withEdit('personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. The dashboard offers a tag picker.'));
  assert.equal(out.length, 1);
  assert.match(out[0], /The dashboard offers a tag picker/);
});

test('tabs, panels and links into the app are UI sentences; code spans and examples are not', () => {
  const src = [
    '---', 'title: "T"', 'description: "Shows the annotation interface."', '---', '',
    'This is the same data as the **Critical Issues** panel.',
    'Set `visible_ui` to leave it out. Open [the app](https://app.futureagi.com/x).',
    '<ApiPlayground requestBody={{ note: "click the button" }} parameters={[',
    '  {"name": "q", "in": "query", "description": "As in the Search tab."}',
    ']} />',
    '```js', 'console.log("dashboard")', '```',
  ].join('\n');
  const found = uiSentences(src).map((s) => [s.line, s.word]);
  assert.deepEqual(found, [[3, 'Shows'], [6, 'panel'], [7, 'app.futureagi.com'], [9, 'tab']]);
  assert.equal(visibleLines(src).some((l) => /click the button|console\.log/.test(l.text)), false);
});

test('a claim is re-read from the frontend: a needle that is gone fails', () => {
  const claims = evidence.uiClaims.map((c, i) => (i === 0 ? { ...c, proof: [{ file: 'frontend/src/routes/paths.js', needle: 'keys: `${ROOTS.DASHBOARD}/settings/keys`,' }] } : c));
  const readFile = (f) => {
    if (f === 'frontend/src/routes/paths.js') return 'DASHBOARD: "/dashboard",\n    keys: `${ROOTS.DASHBOARD}/keys`,\n';
    const proofs = claims.flatMap((c) => c.proof).filter((p) => p.file === f);
    if (!proofs.length) throw new Error('missing');
    if (!f.endsWith('.py')) return proofs.map((p) => p.needle).join('\n');
    // A backend proof names Class.method: write that method with the needles in its body.
    const [cls, method] = proofs[0].symbol.split('.');
    return `class ${cls}:\n    def ${method}(self):\n${proofs.map((p) => `        ${p.needle}`).join('\n')}\n        return 1\n`;
  };
  const out = check(pages, claims, readFile);
  assert.equal(out.length, 1);
  assert.match(out[0], /uiClaims\[0\] proof 0: frontend\/src\/routes\/paths\.js no longer contains/);
});

test('a claim no page uses, or without proof, is a problem', () => {
  const out = check(pages, [...evidence.uiClaims, { text: 'The Foo tab lists bars.', why: 'x' }]);
  assert.deepEqual(out, ['src/data/api/backend-evidence.json: uiClaims[3]: no proof', 'src/data/api/backend-evidence.json: uiClaims "The Foo tab lists bars" is on no API page']);
});

test('every proof is a frontend file, or a backend file with its symbol', () => {
  for (const c of evidence.uiClaims) for (const p of c.proof) assert.ok(/^frontend\/src\//.test(p.file) || (/^futureagi\/.*\.py$/.test(p.file) && p.symbol), p.file);
  assert.ok(fs.existsSync(path.join(ROOT, 'src/lib/api/ui-claims.mjs')));
});

// Launch-review finding (r4 docs r3 verify3, P2): 9 of 9 edge plants passed: UI sentences without
// a UI word, and a one-line component prop. Each is applied to the committed page here.
test('UI sentences without a UI word, and string props on one line, fail', () => {
  const KEY = 'Create keys on the [Keys page](https://app.futureagi.com/dashboard/keys) of the dashboard, which organization Owners and Admins and workspace Admins can open.';
  const plants = [
    ['personas/updatepersona.mdx', KEY, 'Find and manage your API keys under Settings > API Keys.'],
    ['simulation-analytics/analytics.mdx', "it holds entries like the first one's.", "it holds entries like the first one's. This is the data the Analytics page of the app shows."],
    ['annotations/scores/bulk-create-scores.mdx', '<ApiCollapsible title="Show 4 properties">', '<ApiCollapsible title="The 4 fields the dashboard annotation drawer shows">'],
    ['personas/listpersonas.mdx', 'Results per page. Defaults to `10`.', 'Results per page, the same as the Personas view. Defaults to `10`.'],
    ['personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags, shown as chips on the persona card in the app.'],
    ['personas/updatepersona.mdx', 'Turns multi-language support on or off.', 'Same as the Multilingual toggle on the persona form.'],
    ['personas/updatepersona.mdx', 'System personas cannot be modified."', 'System personas cannot be modified. Matches the Edit Persona page."'],
    ['annotations/labels/list-labels.mdx', 'description: "Results per page, 1 to 500 (default: 10)"', 'description: "Results per page, 1 to 500 (default: 10), as on the Labels page"'],
    ['personas/updatepersona.mdx', '<ApiSection title="Authentication">', '<Note>Keys live under Settings in the Future AGI app.</Note>\n\n<ApiSection title="Authentication">'],
    ['personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. Open the persona page to add them.'],
    ['personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags, added in the web app.'],
  ];
  for (const [rel, old, next] of plants) {
    const out = check(withEdit(rel, old, next));
    assert.equal(out.length, 1, `${rel}: ${next}`);
    assert.match(out[0], /describes the user interface/);
  }
});

test('pagination pages, settings objects and form data are not UI sentences', () => {
  for (const s of ['Results per page. Defaults to `10`.', 'The page this response holds.', 'One page of personas.', 'Current page number.',
    'Zero-indexed page number.', 'The label settings object, for example `{"min": 1}`.', 'Send it as multipart/form-data.', 'The view does not lock the row.',
    'Results on the next page of the list.']) {
    assert.deepEqual(uiSentences(`---\ntitle: "T"\ndescription: "D"\n---\n\n${s}\n`), [], s);
  }
  assert.deepEqual(uiSentences('---\ntitle: "T"\ndescription: "D"\n---\n\n<ParamField body="x" type="string" default="tab">x</ParamField>\n'), [], 'identifier props are not prose');
});

// Fix round 1 probes past the verifier's plants: a lower-case screen after any verb, "the product",
// Future AGI as a place, account settings and a named list. "next to the persona name" names no
// screen by any word or shape and stays a limitation (evidence.json).
test('more UI shapes fail; data types, pagination and Future AGI Cloud do not', () => {
  const plants = [
    ['personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. Use the persona page to add them.'],
    ['personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. You can also add them by hand in the product.'],
    ['personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. The Personas list shows them.'],
    ['personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. Edit them in Future AGI.'],
    ['personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. Your keys are in your account settings.'],
  ];
  for (const [rel, old, next] of plants) {
    const out = check(withEdit(rel, old, next));
    assert.equal(out.length, 1, `${rel}: ${next}`);
  }
  for (const s of ['The JSON list of IDs.', 'A UUID list.', 'Comma-separated list of item UUIDs.', 'Complete list of keys.', 'Paginated list of rows.',
    'Returns the response page.', 'The product of two values.', 'Future AGI Cloud only: the plan does not include it.', 'The label settings object.', 'Use the materialized view.']) {
    assert.deepEqual(uiSentences(`---\ntitle: "T"\ndescription: "D"\n---\n\n${s}\n`), [], s);
  }
});
