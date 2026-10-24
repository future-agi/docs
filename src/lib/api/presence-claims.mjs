/**
 * No conditional-presence claims in the API reference (ruling 138, item 1). A response key the code
 * does not provably always send is documented by the generator as "May be absent or null." (or, in
 * its parent's Holds, "`x` may be absent or null."); a key the fill rule proves (response-keys.mjs)
 * reads "Always included; may be null.". Conservative wording is always true. A hand sentence that
 * ties a key's presence to a condition ("Only present when `run=true`", "Present only when ...",
 * "Omitted when there are none", "When `include_counts=true`, also includes `label_count`") is a
 * claim the static analysis could not prove in more than ten verify rounds, so the gate refuses it
 * structurally, unless its ledger entry names a test or contract case that drives both branches
 * against the handler:
 *
 *   "tests": [{ "file": "futureagi/<app>/tests/test_x.py", "name": "test_y", "branches": "<what each run sets>" }]
 *
 * Under --git each test must stand in its file at the ledger's commit (`def test_y(`); whether it
 * drives both branches is what the entry's review reads. The ledger entry is the page's citation of
 * the test, and entryHash covers `tests`, so adding or changing one asks for a new review.
 *
 * Where a sentence is read (its ledger locations):
 *   - response slots (a Response field's description): the field is the subject, so a presence word
 *     with a condition word anywhere in the sentence, or a sentence that opens on a condition ("Only
 *     when `source_type` is `observation_span`: ..."; "When the run failed, ..."), is refused;
 *   - prose, note, description and title slots: a code span named as present, absent, included and
 *     so on with a condition ("`details` is included only when ..."), a presence word right after
 *     "only" or before a condition ("returned only when", "only present if"), or a condition that
 *     says what the result or response then holds ("With `preview: false` ... the result is `{...}`").
 * Request slots (body, query, path, header, Try it) describe what a client sends, and status rows
 * say when a status is answered (status-claims.mjs checks those conditions); neither says what a
 * response holds, so neither is read here.
 *
 * These patterns decide nothing true: they only refuse. The ledger review (ledger-review.mjs) reads
 * every remaining sentence against its code. The static branch reading (python-blocks.mjs) proves no
 * presence any more (ruling 138: sometimesPath and needleBranch are a backstop only).
 *
 * Launch review (DOCS-API-SWEEP verify3 of r3, 2026-10-23, finding 1, P2): updateevalconfig said
 * "Only present when `run=true`" for test_execution_id, call_execution_count and note, which every
 * success return sends (EvalConfigUpdateResponseSerializer(...).data with allow_null=True), and plant
 * vfy7-presence-omitted-errors ("Omitted when there are none" on bulk-annotate-spans `errors`, with a
 * signed ledger entry) passed every check.
 */
import { pythonSymbolSource } from './python-source.mjs';

const PRESENCE = String.raw`(?:present|absent|omit(?:s|ted)?|includ(?:e|es|ed)|exclud(?:e|es|ed)|missing|returned|sent|appears?|appeared|listed|populated|filled\s+in|left\s+out|dropped|exists?\s+only|also\s+(?:holds?|has|carries|contains|lists|returns|sends|gets|adds))`;
const CONDITION = String.raw`(?:only|when|whenever|if|unless|except|otherwise|once|until|while|provided)`;
const WORD = (s) => new RegExp(String.raw`\b${s}\b`, 'i');
const PRESENCE_RE = WORD(PRESENCE);
// A presence word right before a time condition ("Populated after the run completes"); "after this
// response is returned" puts the time on something else, so after and before are read only here.
const PRESENCE_TIMED = new RegExp(String.raw`\b${PRESENCE}\s+(?:only\s+)?(?:after|before)\b`, 'i');
const CONDITION_RE = WORD(CONDITION);
// A sentence that opens on a condition about the field itself.
// ("When the call started; for a chat ..." is a time, not a condition: a clause with a semicolon is no lead.)
// A case named before a colon ("For a `preset` or `previously_configured` eval: whether ...") says the
// field is about that case only, which is a presence condition too.
const COND_LEAD = /^(?:only\s+(?:when|if|for|on|with|in|after|while|unless|once)\b|(?:when|whenever|if|unless|once)\b[^.;]*[,:]|(?:for|with|in|on|under|during|after|before)\b[^.;:]*:)/i;
// Prose: a code span said to be present (or absent) under a condition, or a presence word bound to one.
const SPAN_PRESENT = new RegExp(String.raw`\x60[^\x60]+\x60\s+(?:is|are|will\s+be|gets?)\s+(?:only\s+)?${PRESENCE}\b`, 'i');
// ("Only included fields are updated" names the fields a client sends: "only" before a presence word
// binds it only when a condition follows.)
const AFTER = String.raw`(?:when|whenever|if|unless|once|until|while|for|on|in|after)`;
const BOUND = new RegExp(String.raw`\b(?:only\s+${PRESENCE}\s+${AFTER}|${PRESENCE}\s+only\s+${AFTER}|${PRESENCE}\s+(?:when|whenever|if|unless|once|until|while))\b`, 'i');
// Prose: under a condition, the result (or response, body) is or holds a set of keys.
const RESULT_UNDER = /\b(?:with|when|if|unless|only)\b[^.]*\b(?:result|response|body|payload)\s+(?:is|holds|has|contains|includes)\s+`\{/i;

const RESPONSE_SLOT = /#(?:tryit\.)?response\./;
const PROSE_SLOT = /#(?:prose|note|description|title)$/;

/** Why `text` is a conditional-presence claim at `loc` (page.mdx#slot), or null. */
export function presenceClaim(text, loc) {
  const t = String(text);
  if (RESPONSE_SLOT.test(loc)) {
    if (COND_LEAD.test(t.trim())) return 'opens on a condition about the field';
    if ((PRESENCE_RE.test(t) && CONDITION_RE.test(t)) || PRESENCE_TIMED.test(t)) return 'ties the field\'s presence to a condition';
    return null;
  }
  if (PROSE_SLOT.test(loc)) {
    if (SPAN_PRESENT.test(t) && CONDITION_RE.test(t)) return 'says a named key is present or absent under a condition';
    if (BOUND.test(t)) return 'binds a presence word to a condition';
    if (RESULT_UNDER.test(t)) return 'says which keys the result holds under a condition';
  }
  return null;
}

const testsOf = (e) => (Array.isArray(e?.tests) ? e.tests : []);
const isTest = (t) => t && typeof t.file === 'string' && /\.py$/.test(t.file) && !t.file.startsWith('/') && typeof t.name === 'string' && /^test_\w+$/.test(t.name) && typeof t.branches === 'string' && t.branches.trim();

/**
 * Problems: every ledger sentence that makes a conditional-presence claim at one of its locations,
 * unless the entry names well-formed tests (offline: shape only; `readFile`, the backend at the
 * ledger's commit, re-reads each one: `def <name>(` in the file).
 */
export function checkPresenceClaims(ledger, readFile = null, where = 'docs-truth/sentences.json') {
  const out = [];
  for (const [key, e] of Object.entries(ledger?.sentences || {})) {
    const hits = (e.at || []).map((loc) => [loc, presenceClaim(e.text, loc)]).filter(([, why]) => why);
    const tests = testsOf(e);
    if (e?.tests !== undefined && (!tests.length || !tests.every(isTest))) out.push(`${where}: ${key.slice(0, 12)}: tests must be [{ file: "<backend test file>.py", name: "test_<name>", branches: "<what each run sets>" }]`);
    if (!hits.length) continue;
    if (!tests.length) {
      for (const [loc, why] of hits) out.push(`${where}: "${String(e.text).slice(0, 90)}" at ${loc} ${why} (ruling 138): document the key "May be absent or null." (the generator does), or name the test that drives both branches against the handler in the entry's tests`);
      continue;
    }
    if (!readFile) continue;
    for (const t of tests.filter(isTest)) {
      let text = null;
      try { text = readFile(t.file); } catch { text = null; }
      if (text === null || text === undefined) { out.push(`${where}: "${String(e.text).slice(0, 60)}": test file ${t.file} is not in the backend`); continue; }
      const cls = t.symbol ? pythonSymbolSource(text, t.symbol) : text;
      if (!cls || !new RegExp(String.raw`^\s*(?:async\s+)?def ${t.name}\(`, 'm').test(cls)) out.push(`${where}: "${String(e.text).slice(0, 60)}": ${t.file} defines no ${t.name}${t.symbol ? ` in ${t.symbol}` : ''}`);
    }
  }
  return out;
}
