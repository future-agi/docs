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
const pages = readApiSources(ROOT);
const page = (rel) => pages.find((p) => p.rel === `src/pages/docs/api/${rel}`);
const withEdit = (rel, old, next) => {
  const p = page(rel);
  assert.equal(p.source.split(old).length - 1, 1, `${rel}: ${old}`);
  return pages.map((q) => (q === p ? { ...q, source: q.source.replace(old, next) } : q));
};

test('the committed API pages pass: every UI sentence is cited', () => {
  assert.deepEqual(checkUiClaims(pages, evidence.uiClaims), []);
});

test('the old key boilerplate (Dashboard under Settings) fails', () => {
  const old = 'Create keys on the [Keys page](https://app.futureagi.com/dashboard/keys) of the dashboard, which organization Owners and Admins and workspace Admins can open.';
  const out = checkUiClaims(withEdit('personas/createpersona.mdx', old, 'You can find and manage your API keys in the [Dashboard](https://app.futureagi.com) under Settings.'), evidence.uiClaims);
  assert.equal(out.length, 1);
  assert.match(out[0], /createpersona\.mdx:\d+: "You can find and manage your API keys in the Dashboard \(https:\/\/app\.futureagi\.com\) under Settings" describes the user interface/);
});

test('a dashboard sentence with no value list fails too (not only the value-list rule)', () => {
  const out = checkUiClaims(withEdit('personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. The dashboard offers a tag picker.'), evidence.uiClaims);
  assert.equal(out.length, 1);
  assert.match(out[0], /The dashboard offers a tag picker/);
});

test('tabs, panels and links into the app are UI sentences; code spans and examples are not', () => {
  const src = [
    '---', 'title: "T"', 'description: "Shows the annotation interface."', '---', '',
    'This is the same data as the **Critical Issues** panel.',
    'Set `visible_ui` to hide it. Open [the app](https://app.futureagi.com/x).',
    '<ApiPlayground requestBody={{ note: "click the button" }} parameters={[',
    '  {"name": "q", "in": "query", "description": "As in the Search tab."}',
    ']} />',
    '```js', 'console.log("dashboard")', '```',
  ].join('\n');
  const found = uiSentences(src).map((s) => [s.line, s.word]);
  assert.deepEqual(found, [[3, 'interface'], [6, 'panel'], [7, 'app.futureagi.com'], [9, 'tab']]);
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
  const out = checkUiClaims(pages, claims, readFile);
  assert.equal(out.length, 1);
  assert.match(out[0], /uiClaims\[0\] proof 0: frontend\/src\/routes\/paths\.js no longer contains/);
});

test('a claim no page uses, or without proof, is a problem', () => {
  const out = checkUiClaims(pages, [...evidence.uiClaims, { text: 'The Foo tab lists bars.', why: 'x' }]);
  assert.deepEqual(out, ['src/data/api/backend-evidence.json: uiClaims[3]: no proof', 'src/data/api/backend-evidence.json: uiClaims "The Foo tab lists bars" is on no API page']);
});

test('every proof is a frontend file, or a backend file with its symbol', () => {
  for (const c of evidence.uiClaims) for (const p of c.proof) assert.ok(/^frontend\/src\//.test(p.file) || (/^futureagi\/.*\.py$/.test(p.file) && p.symbol), p.file);
  assert.ok(fs.existsSync(path.join(ROOT, 'src/lib/api/ui-claims.mjs')));
});
