/**
 * API reference pages make no UI claims (ruling 105, item 5, 2026-10-23): any ledger sentence, whatever
 * its basis or citation, that names a UI surface (UI_SURFACE: the dashboard, an editor, a card, a tab,
 * a button, "the Keys page", ...) fails. Before the ruling a frontend citation let one stand (the Keys
 * page sentences on every Authentication section); now none does.
 *
 * This is the second line behind gloss-words.mjs (a gloss's words stand in its citations, so a gloss
 * cannot carry "dashboard" from a backend line) and the review (a reviewed entry cites the code that
 * does what it says). It is a vocabulary, so a paraphrase with no surface word ("as the run view
 * prints it") passes it; such a sentence is a reviewed claim, held by the review alone.
 *
 * Not a surface: "page" in paging (page number, next page, per page, one page of ...), "form data",
 * "free-form",
 * words in code spans and URLs (`app.futureagi.com`).
 *
 * Launch review (DOCS-API-SWEEP fix-round-1 verify, 2026-10-23, finding 1): a reviewed entry "Average
 * response time in milliseconds, as the KPI card on the run page shows it", cited to a backend SQL
 * line, passed; so did the ten "The dashboard offers ..." sentences of the crash verdict before them.
 */

export const UI_SURFACE = /\b(?:dashboard|console|UI|user interface|front[- ]?end|editor|screen|buttons?|tabs?|cards?|tiles?|widgets?|modals?|dialogs?|drawers?|sidebar|side panel|panels?|menus?|drop-?downs?|pickers?|toolbar|toggles?|checkbox(?:es)?|click(?:s|ed|ing)?|taps?|web app|app)\b/i;
// What a screen draws or how a person works it (verify after ruling 105, P3: six UI sentences with no
// surface word above survived): boxes, tables, charts, toasts, banners, highlighting, colours, keys,
// a flow that offers something (vf6: "The persona creation flow offers the same five"), and a named
// view ("the run view"; a bare "view" is Django's and stays). Fix round 2 after ruling 105 (verify
// finding 3: 21 of 30 independently worded UI sentences passed this backstop): the product surfaces
// and the ways a person meets them that probe used (Agent Playground, Studio, a wizard, the dataset
// grid, a notification, a voice selector, an inbox, "shown in the persona list", "reviewers see it",
// "appears next to", "above each simulated call"). Still a vocabulary: the review is the proof.
export const UI_RENDERING = /\b(?:playground|studio|wizards?|grids?|notifications?|selectors?|inbox(?:es)?|(?:users?|reviewers?|annotators?|people|you|they|members?|admins?) (?:see|sees|view|views|open|opens|pick|picks|choose|chooses)|(?:in|on|from) the (?:persona|dataset|queue|label|run|trace|session|eval|prompt|agent|scenario) list\b|shown (?:in|on|under) the (?!example\b)|appears? (?:in|on|under|next to|beside|above|below)|(?:above|below|beside) each|(?:search |text |input |list |check |combo |select )?box(?:es)?|tables?|plot(?:s|ted|ting)?|charts?|graphed|bars?|toasts?|banners?|highlight(?:s|ed|ing)?|gr[ae]y(?:ed|s)?(?: out)?|icons?|badges?|tooltips?|hover(?:s|ed|ing)?|scroll(?:s|ed|ing)?|pop-?ups?|keyboard|shortcuts?|hotkeys?|press(?:es|ed|ing)?|(?:yellow|red|green|blue|orange|purple|grey|gray)|displayed|displays|flows?|offer(?:s|ed)?|(?:run|list|detail|table|grid|card|kanban|tree|split|settings|trace|session|queue|dataset|persona|summary) views?)\b/i;
// "page" as paging, not a screen: after one of these words, or before one of the AFTER words.
const PAGING_BEFORE = new Set(['next', 'previous', 'prev', 'first', 'last', 'current', 'one', 'each', 'a', 'an', 'per', 'this', 'that', 'same', 'the', 'every', 'single', 'any', 'another', 'its', 'which', 'what', 'zero', 'indexed', 'based', 'requested', 'whole']);
const PAGING_AFTER = /^(?:numbers?|sizes?|of|parameters?|query|token|cursor|count|limit|\d)/i;

const plain = (text) => String(text).replace(/`[^`]*`/g, ' ').replace(/\(https?:[^)]*\)|https?:\/\/\S+/g, ' ');

/** The UI surfaces a sentence names: [string]. */
export function uiSurfaces(text) {
  const t = plain(text);
  const out = [...t.matchAll(new RegExp(UI_SURFACE.source, 'gi')), ...t.matchAll(new RegExp(UI_RENDERING.source, 'gi'))].map((m) => m[0]);
  for (const m of t.matchAll(/(\S+)\s+page\b\s*(\S*)/gi)) {
    const before = m[1].toLowerCase().replace(/[^a-z-]/g, '');
    if (!PAGING_BEFORE.has(before) && !/-(?:indexed|based)$/.test(before) && !PAGING_AFTER.test(m[2])) out.push(`${m[1]} page`);
  }
  for (const m of t.matchAll(/(\S+\s+)?(?<![\w-])forms?\b\s*(\S*)/gi)) if (!/^data/i.test(m[2]) && !/multipart/i.test(m[1] || '')) out.push('form');
  return out;
}

/**
 * Problems: a ledger sentence that names a UI surface. API reference pages make no UI claims at all
 * (ruling 105, item 5), whatever the citation: what a screen shows belongs on the product pages. This
 * vocabulary is the backstop; the ledger review (ledger-review.mjs) is the proof.
 */
export function checkUiClaims(ledger, file = 'docs-truth/sentences.json') {
  const out = [];
  for (const [key, e] of Object.entries(ledger?.sentences || {})) {
    if (typeof e?.text !== 'string') continue;
    const surfaces = uiSurfaces(e.text);
    if (!surfaces.length) continue;
    out.push(`${file}: ${key.slice(0, 12)} "${e.text.slice(0, 70)}" at ${(e.at || []).slice(0, 2).join(', ')}${(e.at || []).length > 2 ? ', ...' : ''}: names the UI (${[...new Set(surfaces)].map((x) => `"${x}"`).join(', ')}); an API reference page says what the API does, and the UI belongs on the product pages`);
  }
  return out;
}
