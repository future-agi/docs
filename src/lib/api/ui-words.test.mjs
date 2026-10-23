// The UI vocabulary (ui-words.mjs) and the notUi ledger (ui-claims.mjs). Launch-review finding
// (r4 docs r3 verify4, P2, the third round of this class): 12 of 15 new UI sentences passed, because
// the vocabulary was a closed list fitted to the earlier plants. The design changed to a broad
// vocabulary plus a reviewed ledger of flagged sentences that are not UI claims.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkUiClaims, uiSentences } from './ui-claims.mjs';
import { uiWordOf } from './ui-words.mjs';
import { loadEvidence, readApiSources } from '../../../scripts/tools/api-contract-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const evidence = loadEvidence(ROOT);
const pages = readApiSources(ROOT);
const FILE = 'src/data/api/backend-evidence.json';
const check = (pgs, notUi = evidence.notUi) => checkUiClaims(pgs, evidence.uiClaims, null, FILE, notUi);
const withEdit = (rel, old, next) => {
  const p = pages.find((q) => q.rel === `src/pages/docs/api/${rel}`);
  assert.equal(p.source.split(old).length - 1, 1, `${rel}: ${old}`);
  return pages.map((q) => (q === p ? { ...q, source: q.source.replace(old, next) } : q));
};
const fails = (plants) => {
  for (const [rel, old, next] of plants) {
    const out = check(withEdit(rel, old, next));
    assert.equal(out.length, 1, `${rel}: ${next}\n${out.join('\n')}`);
    assert.match(out[0], /describes the user interface/);
  }
};

test("the verifier's 12 missed UI sentences and its 3 controls fail (verbatim)", () => {
  fails([
    ['personas/updatepersona.mdx', '    Searchable tags.\n', '    Searchable tags. They show up next to the persona name.\n'],
    ['personas/createpersona.mdx', 'Searchable tags for filtering personas.', 'Searchable tags, listed under the persona name in the persona list.'],
    ['personas/listpersonas.mdx', 'Case-insensitive search across name, description, and keywords.', 'Case-insensitive search across name, description, and keywords, the same search as the search box above the persona list.'],
    ['annotations/scores/create-score.mdx', 'The score value as JSON.', 'The score value as JSON. Annotators see it as a row of stars.'],
    ['annotations/queues/add-label.mdx', 'Whether this label is required for annotators (default: false).', 'Whether this label is required for annotators (default: false). Required labels are marked with a red asterisk.'],
    ['personas/createpersona.mdx', 'Name for the persona. Must be unique', 'Name for the persona, shown as its title. Must be unique'],
    ['scenarios/createscenario.mdx', '<ParamField body="name" type="string" required>\n', '<ParamField body="name" type="string" required>\n    The new scenario opens in the scenario editor.\n'],
    ['annotations/labels/update-label.mdx', '  Updated description.\n', '  Updated description. Hover over the label name to read it.\n'],
    ['personas/updatepersona.mdx', '    Free-form behavioral instructions.\n', '    Free-form behavioral instructions. Users pick these when they set up a simulation.\n'],
    ['annotations/scores/create-score.mdx', 'Optional freeform notes to attach to the score.', 'Optional freeform notes to attach to the score. Notes are highlighted in yellow while you annotate.'],
    ['personas/listpersonas.mdx', 'Case-insensitive search across name, description, and keywords.', 'Case-insensitive search across name, description, and keywords, as under Simulate -> Personas.'],
    ['personas/createpersona.mdx', 'Searchable tags for filtering personas.', 'Searchable tags for filtering personas in the Personas section.'],
    ['personas/listpersonas.mdx', 'Case-insensitive search across name, description, and keywords.', 'Case-insensitive search across name, description, and keywords, as in the web dashboard.'],
    ['personas/updatepersona.mdx', '    Searchable tags.\n', '    Searchable tags, edited on the persona page.\n'],
    ['personas/createpersona.mdx', 'which organization Owners and Admins and workspace Admins can open.', 'which every workspace member can open.'],
  ]);
});

// Written and committed (09650278) before this vocabulary, spread over page locations.
test('the 20 held-out UI sentences fail', () => {
  fails([
    ['annotations/queues/get-progress.mdx', 'Overall completion percentage (0–100).', 'Overall completion percentage (0–100), drawn as the progress bar at the top of the queue.'],
    ['annotations/queues/get-progress.mdx', 'with per-annotator breakdowns."', 'with per-annotator breakdowns, as in the counters above the item list."'],
    ['annotations/items/get-next-item.mdx', 'description: "Queue UUID", required: true', 'description: "Queue UUID, the last part of the address bar while the queue is open", required: true'],
    ['annotations/items/get-next-item.mdx', 'Items already in progress by the current user are returned first.', 'Items already in progress by the current user are returned first, the same order you get by pressing the right arrow key.'],
    ['simulation-analytics/runs.mdx', 'The specified run test, execution, or call execution was not found.', 'The specified run test, execution, or call execution was not found. The run then disappears from your runs list.'],
    ['annotations/queues/get-progress.mdx', '<ApiCollapsible title="Show 9 properties">', '<ApiCollapsible title="The 9 counts the progress widget uses">'],
    ['datasets/add-empty-rows.mdx', 'Confirmation message.</ResponseField>', 'Confirmation message, the same text as the toast you get after adding rows.</ResponseField>'],
    ['annotations/labels/create-label.mdx', 'Display name for the label. Must be unique', 'Display name for the label, printed above the rating control. Must be unique'],
    ['annotations/labels/create-label.mdx', 'Type-specific configuration (e.g. `{"no_of_stars": 5}` for star labels).', 'Type-specific configuration (e.g. `{"no_of_stars": 5}` for star labels). Numeric labels get a slider.'],
    ['annotations/queues/list-queues.mdx', 'description: "Include item counts (default: true)"', 'description: "Include item counts (default: true); they are the numbers beside each queue name"'],
    ['annotations/queues/get-progress.mdx', '    The annotation queue ID\n', '    The annotation queue ID. Use the copy icon beside the queue name to get it.\n'],
    ['annotations/queues/update-status.mdx', 'Invalid transitions return a `400` error.', 'Invalid transitions return a `400` error. Paused queues are greyed out in the queue list.'],
    ['annotations/queues/create-queue.mdx', '    List of annotation label UUIDs to attach\n', '    List of annotation label UUIDs to attach. Drag labels to reorder them.\n'],
    ['annotations/queues/create-queue.mdx', '<ResponseField name="name" type="string">Queue name.</ResponseField>', '<ResponseField name="name" type="string">Queue name, entered on the first step of the queue setup wizard.</ResponseField>'],
    ['annotations/queues/get-progress.mdx', 'Per-annotator breakdown.', 'Per-annotator breakdown; expand an annotator row to read it.'],
    ['annotations/labels/create-label.mdx', '  Optional description of what this label measures.\n', '  Optional description of what this label measures. Annotators read it in a tooltip.\n'],
    ['annotations/queues/update-status.mdx', 'The queue after the change, with every field Get Queue returns.', 'The queue after the change, with every field Get Queue returns. Annotators get a bell notification when a queue becomes active.'],
    ['annotations/queues/create-queue.mdx', 'Queue members (nested objects with `id`, `user_id`, `name`, `email`, `role`).', 'Queue members (nested objects with `id`, `user_id`, `name`, `email`, `role`). Their initials fill the round avatars on the queue.'],
    ['personas/listpersonas.mdx', 'Results per page. Defaults to `10`.', 'Results per page, matching the rows-per-page picker. Defaults to `10`.'],
  ]);
  // The 20th (runs.mdx "every required input is filled in") is also a requirement sentence; the UI
  // rule catches it on its own here.
  assert.equal(uiWordOf('The request is not sent until every required input is filled in'), 'filled in');
});

test('docs chrome, field words and cross-references are not UI words; their UI twins are', () => {
  for (const s of ['Show 9 properties', 'Show 1 property', 'Show span entry properties', 'Display name for the agent', 'Each choice with a display label',
    'Personas are generated automatically (see `personas`)', 'See Create Label for the settings', 'Specify each column\'s name and data type in the request body',
    'Expanded agent definition details, or `null`', 'Mapping of placeholder names to column UUIDs']) {
    assert.equal(uiWordOf(s), null, s);
  }
  for (const [s, w] of [['Show the dashboard properties', 'Show'], ['The name is displayed in bold', 'displayed'], ['Annotators see it as a score', 'see'],
    ['Type it into the search field', 'Type it into'], ['Click Expand to read it', 'Click'], ['Expand the row to read it', 'Expand']]) {
    assert.equal(uiWordOf(s), w, s);
  }
});

test('the committed notUi ledger is clean, and every entry is a sentence the detector flags', () => {
  assert.deepEqual(check(pages), []);
  assert.ok(evidence.notUi.length > 0 && evidence.notUi.length <= 20, `ledger size ${evidence.notUi.length}`);
  for (const e of evidence.notUi) assert.ok(uiWordOf(e.text.replace(/`[^`]*`/g, ' ')), e.text);
});

test('the ledger is reviewed: a missing why or page, a wrong page, a stale entry, a double listing fail', () => {
  const [first, ...rest] = evidence.notUi;
  const run = (entry) => check(pages, [entry, ...rest]);
  assert.match(run({ ...first, why: '' }).join('\n'), /notUi\[0\]: no why/);
  assert.match(run({ ...first, pages: [] }).join('\n'), /notUi\[0\]: no pages/);
  const moved = run({ ...first, pages: ['personas/createpersona.mdx'] }).join('\n');
  assert.match(moved, /is not on personas\/createpersona\.mdx/);
  assert.match(moved, /notUi lists it for personas\/createpersona\.mdx only/);
  assert.match(run({ ...first, text: 'Searchable tags for filtering personas.' }).join('\n'), /names no UI word or shape, so it needs no entry/);
  assert.match(check(pages, [...evidence.notUi, { text: evidence.uiClaims[0].text, pages: ['index.mdx'], why: 'x' }]).join('\n'), /is also a uiClaims entry/);
});

test('a ledgered sentence copied onto another page fails there', () => {
  const s = 'Whether the column is visible.';
  assert.ok(evidence.notUi.some((e) => e.text === s));
  const out = check(withEdit('personas/updatepersona.mdx', '    Searchable tags.\n', `    Searchable tags. ${s}\n`));
  assert.equal(out.length, 1);
  assert.match(out[0], /updatepersona\.mdx:\d+: "Whether the column is visible" describes the user interface/);
});

test('uiSentences reads the vocabulary in every location: frontmatter, Try it, Note, props', () => {
  const src = ['---', 'title: "T"', 'description: "Lists them. They appear in the sidebar."', '---', '',
    '<ApiPlayground parameters={[', '  {"name": "q", "in": "query", "description": "Hover to read it."}', ']} />',
    '<Note>Rows are greyed out.</Note>', '<ApiCollapsible title="The fields the widget uses">', '</ApiCollapsible>'].join('\n');
  assert.deepEqual(uiSentences(src).map((s) => [s.line, s.word]), [[3, 'appear'], [7, 'Hover'], [9, 'greyed out'], [10, 'widget']]);
});

// Fix round 2, after the guide-page probe (sample A, product guides written by other authors): words
// those pages use for screens that the vocabulary lacked.
test('guide-page UI wordings fail: left nav, key combos, this detail view, to the right of, open <Name>', () => {
  for (const [s, w] of [['You reach it from Dataset in the left nav', 'nav'], ['Cmd/Ctrl+Enter submits the item', 'Cmd/Ctrl'],
    ['This detail view is where the work happens', 'This detail view'], ['It sits to the right of the radar', 'to the right of'],
    ['Open Variable Mapping and point any input at a column', 'Open Va'], ['Both are manager-only surfaces', 'surfaces'],
    ['You get both transcripts side by side', 'side by side'], ['Choose Optimizer is a search-select', 'search-select'],
    // sample B's misses, added after it was measured
    ['It carries a name for the canvas', 'canvas'], ['There is no download from the trace explorer', 'explorer'], ['Use the property name in the Basic builder', 'builder']]) {
    assert.equal(uiWordOf(s), w, s);
  }
  for (const s of ['Threads move through open, addressed and resolved', 'Each page of results holds 10 items', 'The view does not lock the row']) assert.equal(uiWordOf(s), null, s);
});
