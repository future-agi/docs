/**
 * The keys of a response field's entries or object come only from code facts, and a count names what
 * the code counts (DOCS-API-SWEEP verify after fix round 1 of ruling 138, 2026-10-24, finding 1, P2).
 *
 * Launch review: four reviewed ledger sentences were false at ea12cc3f44. bulk-annotate-spans `errors`
 * said "Each entry has `record_index`, `span_id`, and an error message field", while the five
 * validation entries of _validate_record carry no span_id and one adds note_index; `errors_count` said
 * "Number of records that failed" over `len(errors)`, which counts error entries (one record can add
 * several); simulation analytics said `eval_averages` is a "Flat key-value map" whose "Keys follow the
 * pattern `avg_{eval_name}`", while a choices evaluation adds `{name}` holding a `{choice: count}` map.
 * A hand sentence that lists the keys of an array's entries, or names the unit of a count, on a field
 * whose children the page does not declare escaped every structural check: the Holds generator covers
 * declared children only (ruling 105.1), the return rule reads one builder's return statements (not a
 * list many append calls build), and the presence phrases name no condition here.
 *
 * So, read over every ledger entry (whatever its basis and review, so a signed entry cannot stand):
 *
 *   key lists (keyListClaim): in a response slot, a sentence that lists keys every entry or the object
 *     holds ("Each entry has `x`, `y`", "each cluster carries `x`", "each with its `id` and `name`",
 *     "Queue summary with `id`, `name`", "Expanded details for each config, including `id`"), and in a
 *     response or prose slot, a sentence that gives the form of every key ("Keys follow the pattern
 *     `avg_{eval_name}`"). The keys come from the generator ("Each item holds: ...", "Each value holds:
 *     ...", "Holds: ...", response-holds.mjs) over a declared shape: a serializer, or a code-cited shape
 *     in backend-evidence.json whose every key is quoted in a proof needle and whose presence the return
 *     rule proves (or "maybe" flags: "may be absent or null"). A per-case key list inside a clause
 *     ("... by the output type of its first result: `pass` and `fail` percentages ... with `pass_count`
 *     and `fail_count` (`Pass/Fail`), ...") opens on no object and is not read: it is a conditional
 *     description, which the ledger review holds (presence-claims.mjs reads its condition words). In
 *     prose an object's keys ("an object with `code`, `message` and `detail`") are not read either: no
 *     generator writes prose, and the review holds them; an array's entries and a key form are.
 *   count units (countUnitClaim): a response-slot sentence that opens "Number of ...", "Count of ...",
 *     "Total number of ..." or "How many ...", cited to code that counts with `len(x)` or `x.count()`,
 *     must name what is counted: a word of `x` or of the field's own name in the counted noun phrase,
 *     the words after "of" up to the first comma, semicolon, parenthesis or linking word ("with",
 *     "that", "because", "in", "of", ...), or in a code span the phrase is "in", "of" or "from" ("Number
 *     of error entries" or "Count of the entries in `errors`" over `len(errors)`; "Number of records that
 *     failed", "Number of failed records with errors" and "... with `errors`" fail).
 *     A lexical backstop: what the noun means is the review's reading.
 *
 * Fix round 3 after ruling 138 (verify at 0387c59d, findings 4 and 6, P3): the count rule read every
 * word of the sentence, so "Number of failed records with errors" over `len(errors)` passed on the word
 * after "with"; and KEYS_ON_EACH needed a participle, so "`id` and `name` are on every item" passed.
 */

const SPAN = String.raw`\x60[^\x60]+\x60`;
// Words that may stand between the verb and the first key ("each with its `id`", "has the keys `a`").
const FILL = String.raw`(?:(?:its|their|a|an|the|own|keys?|fields?|propert(?:y|ies)|named)\s+)*`;
const LIST = String.raw`${SPAN}(?:\s*(?:,|\band\b|\bor\b|\()\s*(?:and\s+|or\s+)?${FILL}${SPAN})*`;
const HAVE = String.raw`(?:has|have|holds?|carr(?:y|ies)|contains?|includes?|including|lists?|gets?|sends?|returns?|is\s+an?\s+(?:object|map|dict)\s+with|are\s+objects?\s+with|with)`;
// "Each entry has `a`", "every item holds `x`", "the templates, each with its `id`": a key every entry holds.
const EACH = new RegExp(String.raw`\b(?:each|every|all)\b[^.;:]{0,50}?\b${HAVE}\s+${FILL}(${LIST})`, 'i');
// "Queue summary with `id`, `name`", "An object holding `x`": a sentence that opens on its object (at
// most six words, no comma or colon) and lists the keys it holds.
const OBJECT_WITH = new RegExp(String.raw`^(?:[\w'/-]+\s+){0,6}(?:with|holding|containing|including|carrying|listing)\s+${FILL}(${LIST})`, 'i');
// "Entries carry `x`", "The items have `id` and `name`": entries named in the plural hold the keys.
const PLURAL = new RegExp(String.raw`\b(?:entries|items|objects|elements|records|rows|values|errors|warnings|clusters|templates|configs)\s+(?:all\s+|each\s+|always\s+)?(?:have|hold|carry|contain|include|list|share|get)\s+${FILL}(${LIST})`, 'i');
// "Contains `record_index` and `error`": the field is the subject of a key list.
const LEAD_VERB = new RegExp(String.raw`^(?:it\s+)?(?:contains?|includes?|carries|has|lists?|holding|containing|including|carrying|listing)\s+${FILL}(${LIST})`, 'i');
// "`record_index` and `error` are set on every entry", "`id` and `name` are on every item", "`id`
// appears in each entry"; "Each entry's keys: `a`, `b`" is EACH_KEYS.
const KEYS_ON_EACH = new RegExp(String.raw`^(${LIST})\s+(?:(?:is|are)\s+(?:always\s+)?(?:(?:set|present|included|sent|there|given|filled|found|returned|listed)\s+)?|(?:always\s+)?(?:appears?|exists?|occurs?|shows?\s+up)\s+)(?:on|in|for|with)\s+(?:each|every|all)\b`, 'i');
const EACH_KEYS = new RegExp(String.raw`\b(?:each|every)\b[^.;]{0,40}?\bkeys?\b\s*(?::|are|include|includes)\s*${FILL}(${LIST})`, 'i');
// "Map of column ID → `{name, type}`": an object's keys written as a brace list in a code span (fix round 2
// after ruling 138, the value-shape sweep over free-form fields).
const BRACE = /\x60\{\s*([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)+)\s*\}\x60/;
// "Keys follow the pattern `avg_{eval_name}`", "field names use the form ...": the form of every key.
const KEY_FORM = /\b(?:keys?|(?:key|field)\s+names?|fields?)\s+(?:all\s+)?(?:follow|use|match|take|have|are\s+in|are\s+of)\s+the\s+(?:pattern|form|format|shape|scheme)\b/i;

const RESPONSE_SLOT = /#(?:tryit\.)?response\./;
const PROSE_SLOT = /#(?:prose|note|description|title)$/;
const spans = (s) => [...String(s).matchAll(/\x60([^\x60]+)\x60/g)].map((m) => m[1]);

/** Why `text` lists the keys of a field's entries or object at `loc` (page.mdx#slot), or null: { why, keys }. */
export function keyListClaim(text, loc) {
  const t = String(text).trim();
  const response = RESPONSE_SLOT.test(loc);
  if (!response && !PROSE_SLOT.test(loc)) return null;
  if (KEY_FORM.test(t)) return { why: 'gives the form of every key', keys: spans(t) };
  const each = EACH.exec(t) || EACH_KEYS.exec(t) || KEYS_ON_EACH.exec(t) || PLURAL.exec(t);
  if (each) return { why: 'lists the keys every entry holds', keys: spans(each[1]) };
  if (!response) return null;
  const obj = OBJECT_WITH.exec(t) || LEAD_VERB.exec(t);
  if (obj) return { why: 'lists the keys the object holds', keys: spans(obj[1]) };
  const brace = BRACE.exec(t);
  return brace ? { why: 'lists an object\'s keys in braces', keys: brace[1].split(',').map((x) => x.trim()) } : null;
}

const COUNT_LEAD = /^(?:the\s+)?(?:total\s+)?(?:number|count)\s+of\b|^how\s+many\b/i;
// The counted noun phrase ends at the first comma, semicolon, colon, parenthesis or full stop, or at a
// word that links it to something else ("records with errors", "items that failed", "rows in `x`").
const PHRASE_END = /[,;:().]|\b(?:with|without|that|which|who|whose|where|when|because|whether|if|in|on|for|from|by|of|across|per|to|after|before|during|under|over|as|than|since|at|is|are|was|were|has|have|had|can|may|might|will|would|could|should|e\.g|i\.e)\b/i;
/**
 * What a count sentence names as its unit: the counted noun phrase (code spans in it kept), and a code
 * span right after it that it is "in", "of" or "from" ("Count of the entries in `errors`"). A span after
 * any other linking word qualifies the phrase and names no unit ("failed records with `errors`").
 */
export function countedPhrase(text) {
  const t = String(text).trim();
  const lead = COUNT_LEAD.exec(t);
  if (!lead) return '';
  const rest = t.slice(lead.index + lead[0].length);
  // Find the end with every code span masked, so a word inside a span ends nothing.
  const masked = rest.replace(/\x60[^\x60]*\x60/g, (m) => 'x'.repeat(m.length));
  const end = PHRASE_END.exec(masked);
  if (!end) return rest.trim();
  const of = /^(?:in|of|from)\s+(?:the\s+)?(\x60[^\x60]+\x60)/i.exec(rest.slice(end.index));
  return `${rest.slice(0, end.index).trim()}${of ? ` ${of[1]}` : ''}`;
}
// What the cited code counts: `len(errors)`, `int(len(group))`, `source_rows.count()`.
const COUNTED = /\blen\(\s*(?:int\(\s*)?([A-Za-z_][\w.]*)|([A-Za-z_]\w*)\.count\(\s*\)/g;
const STOP = new Set(['to', 'of', 'in', 'list', 'data', 'id', 'ids', 'obj', 'objs', 'objects', 'count', 'counts', 'total', 'num', 'number', 'qs', 'queryset', 'all', 'the', 'len', 'self', 'result', 'results', 'value', 'values']);
const stem = (w) => w.toLowerCase().replace(/ies$/, 'y').replace(/s$/, '').slice(0, 5);
const words = (s) => String(s).split(/[^A-Za-z]+/).filter((w) => w && !STOP.has(w.toLowerCase())).map(stem).filter((w) => w.length >= 3);

/**
 * Why a count sentence at `loc` does not name what its citations count, or null: the words of each
 * `len(x)` / `x.count()` in the cited tokens and of the field's name, against the words of the noun
 * phrase it counts (countedPhrase). Only a response slot, and only when a citation counts.
 */
export function countUnitClaim(text, loc, cite = []) {
  if (!RESPONSE_SLOT.test(loc) || !COUNT_LEAD.test(String(text).trim())) return null;
  const counted = cite.flatMap((c) => [...String(c?.token || '').matchAll(COUNTED)].map((m) => (m[1] || m[2]).split('.').pop()));
  if (!counted.length) return null;
  const field = String(loc).split('.').pop();
  const want = new Set([...words(field.replace(/_/g, ' ')), ...counted.flatMap((a) => words(a.replace(/_/g, ' ')))]);
  if (!want.size) return null;
  // The counted noun phrase names it ("Number of error entries", "Count of the entries in `errors`"); a
  // word elsewhere in the sentence does not ("Number of failed records with errors").
  const said = words(countedPhrase(text).replace(/\x60/g, ' ').replace(/_/g, ' '));
  if ([...want].some((w) => said.some((s) => s.startsWith(w) || w.startsWith(s)))) return null;
  return `counts ${counted.map((a) => `\`len(${a})\``).join(', ')} and names none of it (or of \`${field}\`)`;
}

/** Problems: every ledger sentence that lists a field's keys by hand, or names another unit than its count's. */
export function checkEntryKeys(ledger, where = 'docs-truth/sentences.json') {
  const out = [];
  for (const [key, e] of Object.entries(ledger?.sentences || {})) {
    if (typeof e?.text !== 'string') continue;
    for (const loc of e.at || []) {
      const k = keyListClaim(e.text, loc);
      if (k) out.push(`${where}: ${key.slice(0, 12)} "${e.text.slice(0, 90)}" at ${loc} ${k.why}${k.keys.length ? ` (${k.keys.map((x) => `\`${x}\``).join(', ')})` : ''}: a field's keys come from the generator over a declared shape (a serializer, or a code-cited shape in src/data/api/backend-evidence.json with "maybe" for the keys the code may leave out), never from a hand sentence; remove the list, or declare the shape`);
      const c = countUnitClaim(e.text, loc, (e.cite || []).filter((x) => !x?.at || x.at.includes(loc)));
      if (c) out.push(`${where}: ${key.slice(0, 12)} "${e.text.slice(0, 90)}" at ${loc} ${c}: say what the code counts`);
    }
  }
  return out;
}
