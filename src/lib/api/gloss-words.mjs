/**
 * A gloss (ledger basis "gloss") only names what a field, parameter or endpoint is, and its proof is
 * the code line that declares or reads it. So a gloss may use only naming words: every word of it
 * (outside code spans and URLs) is
 *   - a word of one of its own cited tokens at that location (an identifier's parts, a help_text's
 *     words: `assistant_id = validated.get("assistant_id")` grounds "Assistant identifier"),
 *   - a word of the field path its location names (body.dataset_row_ids: dataset, row, ids),
 *   - for a title, a word of the method, the endpoint path or the handler's class (backend-views.json),
 *     which the route check proves are the page's,
 *   - or one of the closed sets below: function words, and nouns that name a value's shape.
 * Words compare by stem (stem below: "rows" and "row", "creation" and "created"), and a short form
 * stands for its long one (ABBREVIATIONS). Any other word is a claim about what the code does, so the
 * entry is reviewed against the code that does it (basis "reviewed", citing that code), or the word
 * goes. To ground a word in code, cite the line that carries it (a help_text, a docstring, a class).
 *
 * Launch review (DOCS-API-SWEEP fix-round-1 verify, 2026-10-23, finding 1, P2): three published
 * glosses stated an effect no code has, "Array of dataset row UUIDs to restrict execution to specific
 * data entries" (a store line), "Whether to route evaluation requests through the AGI proxy" (a
 * write nothing reads) and "Response fields vary by agent type (voice vs. text)" (a def line), and
 * plants with "typed into the persona editor of the dashboard" and "translated to English before each
 * call" passed as glosses. claim-words.mjs checked only units, bounds, numbers, formats and
 * emptiness; 734 glosses had been accepted by a triage split without being opened.
 */

// Function words: they join names and claim nothing themselves. No negation, condition or time word
// (not, no, if, when, before, after, unless, until): those are behaviour.
export const FUNCTION_WORDS = new Set(['a', 'an', 'the', 'of', 'for', 'in', 'on', 'at', 'by', 'with', 'from', 'to', 'and', 'or', 'its', 'their', 'this', 'that', 'these', 'those', 'each', 'per', 'as', 'into', 'which', 'whose', 'whether', 'is', 'are', 'was', 'were', 'be', 'it']);
// Nouns that name a value's shape or role, not what the code does with it.
export const SHAPE_WORDS = new Set(['id', 'uuid', 'identifier', 'name', 'display', 'list', 'array', 'object', 'number', 'count', 'total', 'type', 'kind', 'status', 'value', 'key', 'map', 'mapping', 'string', 'text', 'flag', 'url', 'timestamp', 'date', 'time', 'field', 'data', 'item', 'entry', 'record', 'set', 'detail', 'info', 'metadata', 'setting', 'config', 'option', 'summary', 'result', 'response', 'request', 'new', 'updated', 'current', 'json', 'boolean', 'integer', 'example', 'structure']);
// Words that name how a value relates to another record or to its source, not what the code does.
export const RELATION_WORDS = new Set(['associated', 'containing', 'linked', 'owning', 'owner', 'attached', 'parent', 'child', 'target', 'source', 'origin', 'original', 'related', 'underlying', 'last', 'latest', 'modified', 'human', 'readable', 'custom', 'additional', 'primary', 'external', 'other', 'own']);
// A short form and the long form (or words) it stands for.
export const ABBREVIATIONS = Object.freeze({ eval: 'evaluation', auth: 'authentication', config: 'configuration', info: 'information', id: 'identifier', ids: 'identifiers', desc: 'description', msg: 'message', org: 'organization', env: 'environment', param: 'parameter', params: 'parameters', kb: ['knowledge', 'base'], avg: 'average' });

const SUFFIXES = ['ations', 'ation', 'ments', 'ment', 'itions', 'ition', 'ions', 'ion', 'ings', 'ing', 'ers', 'er', 'ors', 'or', 'ies', 'ied', 'ed', 'es', 's', 'e', 'y', 'ly'];
/**
 * A word's roots: lower case, no possessive, a short form read as its long one, and the word with
 * each suffix that fits taken off (keeping three letters). Two words match when they share a root:
 * "creation" and "created" (creat), "rows" and "row", "annotator" and "annotation" (annotat).
 */
export function roots(word) {
  const word0 = String(word).toLowerCase().replace(/'s$|'$/g, '');
  const out = new Set([word0]);
  for (const w of [ABBREVIATIONS[word0] || word0].flat()) {
    out.add(w);
    for (const s of SUFFIXES) if (w.endsWith(s) && w.length - s.length >= 3) out.add(w.slice(0, -s.length));
  }
  return out;
}

/** The roots of code text: identifiers split at `_`, `-`, `.`, `/` and camelCase (`TTSVoice`: TTS, Voice). */
export function codeRoots(text) {
  const out = new Set();
  const words = String(text || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  for (const w of words.split(/[^A-Za-z0-9]+/)) if (/[A-Za-z]/.test(w)) for (const r of roots(w)) out.add(r);
  return out;
}

/** The words of a sentence that a gloss must ground: outside code spans and URLs, letters only. */
export function glossWords(text) {
  const t = String(text).replace(/`[^`]*`/g, ' ').replace(/\b(?:e\.g|i\.e)\./g, ' ').replace(/\(https?:[^)]*\)|https?:\/\/\S+/g, ' ');
  return t.match(/[A-Za-z][A-Za-z']*/g) || [];
}

const CLOSED = new Set([...FUNCTION_WORDS, ...SHAPE_WORDS, ...RELATION_WORDS].flatMap((w) => [...roots(w)]));
const grounded = (word, allowed) => [...roots(word)].some((r) => allowed.has(r));

/**
 * The words of gloss `text` at location `loc` that nothing grounds. `tokens`: the cited tokens that
 * apply there; `view`: the page's backend-views.json entry (endpoint, symbol), read for a title only.
 */
export function ungroundedWords(text, loc, tokens, view = null) {
  const [, slot = ''] = String(loc).split('#');
  const allowed = new Set(CLOSED);
  for (const r of codeRoots(slot.includes('.') ? slot.slice(slot.indexOf('.') + 1) : '')) allowed.add(r);
  for (const t of tokens) for (const r of codeRoots(t)) allowed.add(r);
  if (slot === 'title' && view) for (const r of codeRoots(`${view.method || ''} ${view.endpoint || ''} ${view.symbol || ''}`)) allowed.add(r);
  return glossWords(text).filter((w) => !grounded(w, allowed));
}

/**
 * Problems: each gloss location with a word no citation, path or closed set grounds. `views`:
 * backend-views.json pages keyed by page file (for titles).
 */
export function checkGlossWords(ledger, views = {}, file = 'docs-truth/sentences.json') {
  const out = [];
  for (const [key, e] of Object.entries(ledger?.sentences || {})) {
    if (e?.basis !== 'gloss' || typeof e.text !== 'string') continue;
    for (const loc of e.at || []) {
      const tokens = (e.cite || []).filter((c) => !c?.at || c.at.includes(loc)).map((c) => String(c?.token || ''));
      const view = views?.[`src/pages/docs/api/${loc.split('#')[0]}`] || null;
      const loose = ungroundedWords(e.text, loc, tokens, view);
      if (loose.length) out.push(`${file}: ${key.slice(0, 12)} "${e.text.slice(0, 70)}" at ${loc}: a gloss only names, and ${[...new Set(loose)].map((w) => `"${w}"`).join(', ')} stand${loose.length === 1 ? 's' : ''} in none of its cited lines; cite the code that carries ${loose.length === 1 ? 'it' : 'them'} (a help_text, a docstring, the code that does it, as basis "reviewed"), or say less`);
    }
  }
  return out;
}
