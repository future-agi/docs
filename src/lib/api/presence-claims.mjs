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
 * Launch review (DOCS-API-SWEEP verify after ruling 138, 2026-10-24, findings 2 and 3, P3): a case named
 * as a noun phrase before a colon ("Pass/Fail templates: ...", "Preset evals: ..."), a presence word with
 * a preposition instead of a condition word ("Absent for ...", "Missing for ...", "Not sent for ..."),
 * and prose forms with other verbs ("`details` is there only when ...", "comes back only when ...",
 * "carried only by ...", "Errors without field-level details have no `details` key", "Score templates
 * have `total_avg` ... instead", "a Pass/Fail template has `total_pass_rate`", "Each entry includes ...
 * depending on the eval type") passed: 8 of 8 verifier plants with a re-signed entry, and 29 of 30
 * paraphrases in its probe. The vocabulary below is wider (PRESENCE_ANY), and these forms are refused
 * in response and prose slots alike: a presence word bound to a preposition, a case lead (a lead before
 * a colon that names no kind of value: CASE_LEAD), a key a kind of object has or carries (CASE_HAS), a
 * named key an object has no (HAS_NO) or that is missing from it (WITHOUT_SPAN), a key in place of
 * another (INSTEAD), and an object's contents that depend on something (DEPENDS).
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

// The wider vocabulary (verify after ruling 138): presence said with other verbs.
const PRESENCE_ANY = String.raw`(?:${PRESENCE}|there|carried|carr(?:y|ies)|comes?\s+back|shows?\s+up|turns?\s+up|given|available|reported|provided|added|attached|set|filled)`;
const PREP = String.raw`(?:for|on|in|with|without|under|by|except|during|after|before|unless|when|whenever|if|once|until|while)`;
// "Absent for spans that succeeded", "Not sent for ...", "Missing for ...": a presence word (not the
// wider set, whose words are common in values: "set by its type") bound to a preposition.
// "for each ..." is a count, and "included in the request" says what a client sends.
const PRESENCE_PREP = new RegExp(String.raw`\b(?:not\s+)?${PRESENCE}\s+(?:only\s+)?(?:for|on|in|with|without|under|by|except|during|unless)\b(?!\s+(?:each|every|all)\b|\s+(?:the|your|a)\s+(?:request|body|query)\b)`, 'i');
// A hedge that tells the reader not to count on a key is the conservative wording itself.
const HEDGE = /\b(?:do\s+not|don't|never)\s+(?:assume|rely|expect|count)\b/i;
// "`details` is there only when ...", "comes back only when ...", "carried only by ...".
const BOUND_ANY = new RegExp(String.raw`\b(?:only\s+${PRESENCE_ANY}\s+${PREP}|${PRESENCE_ANY}\s+only\s+${PREP}|(?:is|are)\s+there\s+${PREP})\b`, 'i');
const SPAN = String.raw`\x60[^\x60]+\x60`;
const SPAN_ONLY = new RegExp(String.raw`${SPAN}[^.;]{0,60}\bonly\s+${PREP}\b`, 'i');
// A lead before a colon names the kind of value the field holds ("Label type: ...", "Always null: ...",
// "The template output type: ...") or a case ("Pass/Fail templates: ...", "Preview: ...", "Preset evals:
// ..."), which ties the field to that case. A lead is a value lead only when it opens on a determiner
// or a question word, or names a kind of value.
const LEAD = /^([^:.;`]{1,60}):\s/;
const VALUE_LEAD = /^(?:the|a|an|its|this|what|how|which|whether|always|null|note|e\.g)\b|\b(?:type|status|mode|role|category|strategy|state|kind|value|message|label|definitions?|confirmation|speaker|format|unit|reason|source|origin|action|name|id|count|date|time)\b/i;
const caseLead = (t) => { const m = LEAD.exec(t.trim()); return Boolean(m) && !VALUE_LEAD.test(m[1].trim()); };
// The same case set off by a comma in a field's description ("For preset evals, whether ..."); "For each
// item, ..." counts and is no case.
const COMMA_LEAD = /^(?:for|with|in|on|under|during)\s+(?!each\b|every\b|all\b)[^,.;:]{1,60},/i;
// "a Pass/Fail template has `total_pass_rate`", "Numeric and star labels carry `correlation`": a kind
// of object (a word before the noun that is not each, every, all, the, its or this) holding a named key.
const KINDS = String.raw`(?:templates?|labels?|evals?|evaluations?|items?|calls?|rows?|spans?|runs?|executions?|entries|entry|errors?|responses?|columns?|configs?|results?|scores?|records?|queues?|datasets?|tasks?|versions?|agents?|personas?|scenarios?)`;
const CASE_HAS = new RegExp(String.raw`(?:^|[\s(,;:])(?!(?:each|every|all|the|its|this|these|those|an?|any)\s)([\w/-]+)\s+${KINDS}\s+(?:also\s+)?(?:has|have|holds?|carr(?:y|ies)|contains?|includes?|gets?|sends?|returns?)\s+(?:a\s+|an\s+)?${SPAN}`, 'i');
// "... have no `details` key", "... without `eval_explanation_summary`": a named key an object lacks.
const HAS_NO = new RegExp(String.raw`\b(?:has|have|holds?|carr(?:y|ies)|contains?|includes?|gets?|sends?|returns?)\s+no\s+${SPAN}`, 'i');
const WITHOUT_SPAN = new RegExp(String.raw`\bwithout\s+(?:the\s+|a\s+|an\s+)?${SPAN}`, 'i');
// "Score templates have `total_avg` ... instead", "carry a `message` field instead".
const INSTEAD = new RegExp(String.raw`\b(?:has|have|holds?|carr(?:y|ies)|contains?|includes?|gets?|sends?)\s+(?:a\s+|an\s+)?${SPAN}[^.]*\binstead\b|${SPAN}(?:\s+(?:key|field|property))?\s+instead\b`, 'i');
// "Its fields depend on ...", "Each entry includes ... depending on the eval type".
const DEPENDS = /\b(?:fields?|keys?|properties|contents?|includ\w*|holds?|has|have|carr\w*|contain\w*)\b[^.]*\b(?:depend(?:s|ing)?\s+on|var(?:y|ies)\s+(?:by|with)|differs?\s+by|according\s+to)\b/i;

// Verify after fix round 1 of ruling 138 (2026-10-24, finding 2, P3): 28 of 32 fresh paraphrases passed,
// among them "Set for score templates alone", "Null unless the template is a score template", "Pass/Fail
// templates lack it", "The weighted average; Pass/Fail templates omit it", "Only score templates send
// this", "Absent from Pass/Fail summaries", "Pass/Fail templates lack `total_avg`." and "`total_avg` is
// set for score templates alone.". The forms they use, each refused below:
//   a kind of object with "alone" ("for score templates alone");
const ALONE = new RegExp(String.raw`\b${KINDS}\s+alone\b|\balone\s+(?:have|has|get|gets|carry|carries|send|sends|hold|holds)\b`, 'i');
//   a sentence that opens on null unless a kind of object ("Null unless the template is a score
//   template"); a value's null case ("UUID of the agent, or `null` if using a prompt template", "`null`
//   when there are none") says what the key holds, not whether it is there, and stays;
const NULL_UNLESS = new RegExp(String.raw`^\x60?null\x60?\s+(?:unless|except)\b[^.;]*\b${KINDS}`, 'i');
//   a kind of object that lacks or leaves out the key ("Pass/Fail templates lack it", "... omit it");
const KIND_LACKS = new RegExp(String.raw`\b${KINDS}\s+(?:do\s+not\s+|don't\s+|never\s+)?(?:lack|lacks|omit|omits|skip|skips|leave\s+out|leaves\s+out|drop|drops|miss|misses)\b`, 'i');
//   only a kind of object sending it ("Only score templates send this");
const ONLY_KIND = new RegExp(String.raw`\bonly\s+(?:[\w/-]+\s+){0,3}?${KINDS}\s+(?:send|sends|return|returns|carry|carries|have|has|hold|holds|get|gets|include|includes|set|sets|fill|fills|add|adds|report|reports)\b`, 'i');
//   a presence word with "from" ("Absent from Pass/Fail summaries"); "excluded from both rollups" says
//   which runs a sum counts, and stays.
const ABSENT_FROM = /\b(?:absent|missing|omitted|not\s+(?:sent|returned|included|present))\s+from\b/i;

/** The wider forms, in response and prose slots alike (verify after ruling 138). */
function widerClaim(t) {
  if (PRESENCE_PREP.test(t) && !HEDGE.test(t)) return 'binds a presence word to a preposition';
  if (BOUND_ANY.test(t) || SPAN_ONLY.test(t)) return 'binds presence to a condition';
  if (caseLead(t)) return 'names a case before a colon';
  if (CASE_HAS.test(t)) return 'says a kind of object has a named key';
  if (HAS_NO.test(t) || WITHOUT_SPAN.test(t)) return 'says an object lacks a named key';
  if (INSTEAD.test(t)) return 'says an object has one key in place of another';
  if (DEPENDS.test(t)) return 'says an object\'s contents depend on something';
  if (ALONE.test(t)) return 'ties the key to a kind of object alone';
  if (NULL_UNLESS.test(t)) return 'ties null to a condition about a kind of object';
  if (KIND_LACKS.test(t) || ONLY_KIND.test(t)) return 'says only some kinds of object carry the key';
  if (ABSENT_FROM.test(t) && !HEDGE.test(t)) return 'says the key is absent from some objects';
  return null;
}

const RESPONSE_SLOT = /#(?:tryit\.)?response\./;
const PROSE_SLOT = /#(?:prose|note|description|title)$/;

/** Why `text` is a conditional-presence claim at `loc` (page.mdx#slot), or null. */
export function presenceClaim(text, loc) {
  const t = String(text);
  if (RESPONSE_SLOT.test(loc)) {
    if (COND_LEAD.test(t.trim()) || COMMA_LEAD.test(t.trim())) return 'opens on a condition about the field';
    if ((PRESENCE_RE.test(t) && CONDITION_RE.test(t)) || PRESENCE_TIMED.test(t)) return 'ties the field\'s presence to a condition';
    return widerClaim(t);
  }
  if (PROSE_SLOT.test(loc)) {
    if (SPAN_PRESENT.test(t) && CONDITION_RE.test(t)) return 'says a named key is present or absent under a condition';
    if (BOUND.test(t)) return 'binds a presence word to a condition';
    if (RESULT_UNDER.test(t)) return 'says which keys the result holds under a condition';
    // A prose case lead is a heading's or a sentence's subject ("Analytics for an execution: ..."), not
    // a field's: only the other wider forms are read there.
    const w = widerClaim(t);
    if (w && w !== 'names a case before a colon') return w;
  }
  return null;
}

const testsOf = (e) => (Array.isArray(e?.tests) ? e.tests : []);
// What a cited test must assert (verify after fix round 1 of ruling 138, finding 3, P3: a citation of an
// existing test that drives another branch passed every check): under --git each test's body quotes, as
// a string literal, a key the sentence names in a code span or its `branches` names (snake_case), and
// the tests together quote every key the sentence names. A lexical backstop: what the test asserts
// about the key is the review's reading.
const spanKeys = (text) => [...String(text).matchAll(/\x60([A-Za-z_]\w*)\x60/g)].map((m) => m[1]);
const branchKeys = (text) => [...String(text || '').matchAll(/\b[A-Za-z]\w*_\w+\b/g)].map((m) => m[0]);
const quotes = (body, k) => body.includes(`"${k}"`) || body.includes(`'${k}'`);
/** The source of `def name(` in `src`, up to the next line indented no deeper than the def. */
function testBody(src, name) {
  const lines = String(src).split('\n');
  const at = lines.findIndex((l) => new RegExp(String.raw`^\s*(?:async\s+)?def ${name}\(`).test(l));
  if (at < 0) return '';
  const depth = /^\s*/.exec(lines[at])[0].length;
  let end = at + 1;
  while (end < lines.length && (!lines[end].trim() || /^\s*/.exec(lines[end])[0].length > depth || /^\s*[)\]]/.test(lines[end]))) end++;
  return lines.slice(at, end).join('\n');
}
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
    const bodies = [];
    for (const t of tests.filter(isTest)) {
      let text = null;
      try { text = readFile(t.file); } catch { text = null; }
      if (text === null || text === undefined) { out.push(`${where}: "${String(e.text).slice(0, 60)}": test file ${t.file} is not in the backend`); continue; }
      const cls = t.symbol ? pythonSymbolSource(text, t.symbol) : text;
      if (!cls || !new RegExp(String.raw`^\s*(?:async\s+)?def ${t.name}\(`, 'm').test(cls)) { out.push(`${where}: "${String(e.text).slice(0, 60)}": ${t.file} defines no ${t.name}${t.symbol ? ` in ${t.symbol}` : ''}`); continue; }
      const body = testBody(cls, t.name);
      bodies.push(body);
      const named = [...new Set([...spanKeys(e.text), ...branchKeys(t.branches)])];
      if (named.length && !named.some((k) => quotes(body, k))) out.push(`${where}: "${String(e.text).slice(0, 60)}": ${t.name} quotes none of ${named.map((k) => `"${k}"`).join(', ')} (the keys the sentence and its branches name), so it does not drive this claim (cite the test that asserts them)`);
    }
    if (bodies.length) for (const k of spanKeys(e.text)) if (!bodies.some((b) => quotes(b, k))) out.push(`${where}: "${String(e.text).slice(0, 60)}": no cited test quotes "${k}", which the sentence names`);
  }
  return out;
}
