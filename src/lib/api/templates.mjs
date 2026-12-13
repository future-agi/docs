/**
 * The reference generator's fixed sentences for request fields, rendered from code facts
 * (field-facts.mjs), and the rewrite that puts them into a page (scripts/tools/docs-truth.mjs --write).
 * A request field's description holds these generated sentences plus ledger sentences
 * (docs-truth/sentences.json); the gate (truth-gate.mjs) compares the generated part byte for byte.
 *
 *   ignored    "Accepted but ignored." and, with a `use` fact, "Set `x` on each item of `y` instead."
 *              (or "Use `x` instead."). An ignored field carries nothing else.
 *   values     "Values: `a`, `b`."                      a code enum or validator
 *   suggested  "Suggested values: `a`, `b`." "This endpoint does not check the values."
 *   handled    "Recognised values: `a`, `b`."           values the handler branches on; for a map of
 *              keys to values (one JSON parameter, several keys): "Recognised `key` values: `a`, `b`."
 *              per key
 *   default    "Defaults to `x`."                       (not when the ParamField has default="x", and
 *              not for an empty default: "", [], {}, "[]" in a query string, or an object of nulls,
 *              which a field left out has anyway)
 *   maxLength  "Max N characters."
 *   holds      "Holds: `a`, `b`." (or "Each item holds: ...", "Each value holds: ...") for a Response
 *              field whose value is an object with declared children (response-holds.mjs), every
 *              child listed, then "`b` may be absent or null." for the children the code does not
 *              provably always send (ruling 138)
 *   presence   "May be absent or null." for a Response field whose key the code does not provably
 *              always send, and "Always included; may be null." for one the fill rule proves
 *              (response-keys.mjs); a hand sentence may not say when the key is there
 *              (presence-claims.mjs)
 *   pathId     "The ID of the annotation queue." for a path parameter the handler looks up by
 *              (path-ids.mjs), the model's name in words; a path slot's sentence with this lead is
 *              reserved for the generator
 *
 * A sentence with a template's lead (TEMPLATE_LEAD) that the generator does not render for that
 * field fails, so a list, a default or an ignore claim cannot be written by hand.
 */
import { normaliseSentence } from './page-text.mjs';
import { ALWAYS_NULLABLE, MAYBE_ABSENT, holdsSentence, maybeSentence } from './response-holds.mjs';

// Defaults a field left out has anyway: an empty string, list or object, the same as JSON text in a
// query string ("[]"), and an object whose every key is null (a nested serializer with no setting).
const EMPTY = new Set(['""', '[]', '{}', '"[]"', '"{}"']);
const isEmptyDefault = (v) => EMPTY.has(JSON.stringify(v)) || (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => x === null));
export const IGNORED = 'Accepted but ignored';
export const NOT_CHECKED = 'This endpoint does not check the values';
export const PATH_LEAD = /^(?:The\s+)?(?:ID|UUID|identifier)\s+of\s+(?:the|an?)\b/i;
export const TEMPLATE_LEAD = /^(?:(?:Each\s+(?:item|value)\s+)?[Hh]olds\s*:|(?:Values|Suggested values|Recognised values|Accepted values|Allowed values|Possible values)\s*:|(?:Recognised\s+)?`[^`]+`\s+values\s*:|Defaults?\s+to\b|Max(?:imum)?\s+\d+\s+characters\b|Accepted but ignored\b|This endpoint does not check the values\b|May\s+be\s+(?:absent|omitted|missing|left\s+out)\b|Always\s+(?:included|present|sent)\b|(?:`[^`]+`(?:\s*,\s*`[^`]+`)*(?:,?\s+and\s+`[^`]+`)?|Each\s+of\s+them|Every\s+key\s+but\s+[^.]*?)\s+may\s+be\s+(?:absent|omitted|missing|left\s+out)\b)/i;

/** A value as the templates write it: a code span (`x`, `null`, `""`, `[]`). */
export function codeValue(v) {
  if (v === null) return '`null`';
  if (typeof v === 'string') return v === '' ? '`""`' : `\`${v}\``;
  if (typeof v === 'object') return `\`${JSON.stringify(v)}\``;
  return `\`${String(v)}\``;
}

/** The generated sentences for one field (normalised: no trailing full stop), in order. */
export function renderTemplates(facts = {}, field = {}) {
  if (facts.ignored) {
    const out = [IGNORED];
    if (facts.use) {
      const dot = facts.use.lastIndexOf('.');
      out.push(dot > 0 ? `Set \`${facts.use.slice(dot + 1)}\` on each item of \`${facts.use.slice(0, dot)}\` instead` : `Use \`${facts.use}\` instead`);
    }
    return out;
  }
  const out = [];
  const list = (vs) => vs.map(codeValue).join(', ');
  if (facts.values?.length) out.push(`Values: ${list(facts.values)}`);
  if (facts.suggested?.length) out.push(`Suggested values: ${list(facts.suggested)}`, NOT_CHECKED);
  if (Array.isArray(facts.handled) && facts.handled.length) out.push(`Recognised values: ${list(facts.handled)}`);
  else if (facts.handled && typeof facts.handled === 'object') {
    for (const [key, vs] of Object.entries(facts.handled)) out.push(`Recognised \`${key}\` values: ${list(vs)}`);
  }
  if ('default' in facts && !isEmptyDefault(facts.default) && (field.default === null || field.default === undefined)) out.push(`Defaults to ${codeValue(facts.default)}`);
  if (typeof facts.maxLength === 'number') out.push(`Max ${facts.maxLength} characters`);
  if (facts.holds) {
    out.push(holdsSentence(facts.holds));
    const m = maybeSentence(facts.holds);
    if (m) out.push(m);
  }
  if (facts.pathId) out.push(pathIdSentence(facts.pathId));
  if (facts.presence === 'maybe') out.push(MAYBE_ABSENT);
  else if (facts.presence === 'filled') out.push(ALWAYS_NULLABLE);
  return out;
}

/**
 * A model class name in words: `AnnotationQueue` "annotation queue", `TTSVoice` "TTS voice" (a run of
 * capitals stays as written).
 */
export function modelWords(name) {
  return String(name).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/\s+/)
    .map((w) => (/^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase())).join(' ');
}

/** The generated sentence of a path parameter the handler looks up as `model` (no trailing full stop). */
export const pathIdSentence = (model) => `The ID of the ${modelWords(model)}`;

/**
 * Whether a (normalised) sentence has a template's lead. In a path slot (`path.x`, `tryit.path.x`) the
 * path parameter's lead ("The ID of the ...", "UUID of a ...") is reserved too.
 */
export const isTemplateShaped = (sentence, slot = '') => TEMPLATE_LEAD.test(String(sentence).trim())
  || (/^(?:tryit\.)?path\./.test(slot) && PATH_LEAD.test(String(sentence).trim()));

/** The raw sentence pieces of a text, split where splitSentences splits (code spans and URLs kept whole). */
export function rawSentences(text) {
  const spans = [];
  const masked = String(text || '').replace(/`[^`]*`|\(https?:[^)]*\)/g, (m) => `\u0000${spans.push(m) - 1}\u0000`);
  return masked.split(/(?<!\b(?:e\.g|i\.e|etc|vs|approx|incl)\.)(?<=[.;!?])\s+(?=[A-Z`(\u0000"])/)
    .map((s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => spans[Number(i)]).trim()).filter(Boolean);
}

/**
 * A request field's own leading description rewritten: the generated sentences (each ending in a
 * full stop) stand where its first template-shaped sentence stood, or at the end; every other
 * template-shaped sentence is dropped. An ignored field keeps only its generated sentences.
 */
export function rewriteDescription(text, generated, ignored = false, slot = '', drop = null) {
  const gen = generated.map((g) => `${g}.`);
  if (ignored) return gen.join(' ');
  const out = [];
  let placed = false;
  for (const s of rawSentences(text)) {
    if (drop?.has(normaliseSentence(s))) continue;
    if (!isTemplateShaped(normaliseSentence(s), slot)) { out.push(/[.;:!?]$/.test(s) ? s : `${s}.`); continue; }
    if (!placed) out.push(...gen);
    placed = true;
  }
  if (!placed) out.push(...gen);
  return out.join(' ');
}

const FIELD_OPEN = /<(ParamField|ResponseField)\b([^>]*?)(\/?)>/g;
const attrOf = (attrs, name) => {
  const m = new RegExp(`(?<![\\w-])${name}="([^"]*)"`).exec(attrs);
  return m ? m[1] : null;
};
const indentAt = (source, index) => /(?:^|\n)([ \t]*)[^\n]*$/.exec(source.slice(0, index))?.[1] ?? '';

/**
 * Rewrite every field of a page source with the generated sentences of its slot.
 * `generatedFor(kind, name, index)` returns { sentences, ignored, slot } for the index-th body, query,
 * path ParamField or ResponseField (kind "response") in source order, or null to leave it. Only the
 * field's leading text (up to its first nested tag) is rewritten; a self-closing field is opened.
 * Returns { source, skipped: [line] }: a leading text with a blank line, a list or a code block is left
 * to the author and reported.
 */
export function rewritePage(source, generatedFor) {
  let out = '';
  let cursor = 0;
  const skipped = [];
  const counters = {};
  for (const m of source.matchAll(FIELD_OPEN)) {
    const attrs = m[2];
    const kind = m[1] === 'ResponseField' ? 'response' : ['body', 'query', 'path'].find((k) => attrOf(attrs, k) !== null)
      || (/^X-/.test(attrOf(attrs, 'name') || '') ? 'header' : null);
    if (!kind) continue;
    const index = (counters[kind] = (counters[kind] || 0) + 1) - 1;
    const g = generatedFor(kind, attrOf(attrs, kind === 'response' || kind === 'header' ? 'name' : kind), index);
    if (!g) continue;
    if (m[3]) {
      if (!g.sentences.length) continue;
      out += source.slice(cursor, m.index) + `<${m[1]}${attrs.replace(/\s+$/, '')}>${g.sentences.map((x) => `${x}.`).join(' ')}</${m[1]}>`;
      cursor = m.index + m[0].length;
      continue;
    }
    const start = m.index + m[0].length;
    const next = source.slice(start).search(/<\/?[A-Z]/);
    const end = next < 0 ? source.length : start + next;
    const segment = source.slice(start, end);
    const text = segment.trim();
    if (/\n\s*\n|```|\n\s*[-*|]\s/.test(text)) {
      const kept = rawSentences(text.replace(/\s+/g, ' ')).map(normaliseSentence);
      if (kept.some((k) => isTemplateShaped(k, g.slot)) || g.sentences.some((t) => !kept.includes(t))) skipped.push(source.slice(0, m.index).split('\n').length);
      continue;
    }
    const rewritten = rewriteDescription(text.replace(/\s*\n\s*/g, ' '), g.sentences, g.ignored, g.slot, g.drop);
    if (rewritten === text) continue;
    const indent = indentAt(source, m.index);
    let replacement;
    if (text) replacement = /^\s*/.exec(segment)[0] + rewritten + /\s*$/.exec(segment)[0];
    else if (segment.includes('\n')) replacement = `\n${indent}  ${rewritten}\n${indent}`;
    else replacement = rewritten;
    out += source.slice(cursor, start) + replacement;
    cursor = end;
  }
  return { source: out + source.slice(cursor), skipped };
}

/**
 * The Try it path parameters' descriptions rewritten (the <ApiPlayground> parameters literal, JSON or
 * JS object form): `generatedFor(name)` returns the generated sentences for path parameter `name`, or
 * null to leave it. Each description keeps its other sentences (rewriteDescription, slot tryit.path.x).
 */
export function rewriteTryitPaths(source, generatedFor) {
  return rewriteTryit(source, (where, name) => (where === 'path' ? (generatedFor(name) ? { sentences: generatedFor(name) } : null) : null));
}

/**
 * Every Try it parameter's description rewritten: `generatedFor(in, name)` returns { sentences, drop }
 * (the generated sentences, and normalised sentences to take out) or null to leave it.
 */
export function rewriteTryit(source, generatedFor) {
  return source.replace(/\{[^{}\n]*?(?:"in"|\bin)\s*:\s*"(\w+)"[^{}\n]*\}/g, (obj, where) => {
    const name = /(?:"name"|\bname)\s*:\s*"([^"]+)"/.exec(obj)?.[1];
    const g = name ? generatedFor(where, name) : null;
    if (!g) return obj;
    const d = /((?:"description"|\bdescription)\s*:\s*")((?:[^"\\]|\\.)*)(")/.exec(obj);
    const text = rewriteDescription(d ? d[2] : '', g.sentences || [], false, `tryit.${where}.${name}`, g.drop).replace(/"/g, '\\"');
    if (d) return obj.replace(d[0], `${d[1]}${text}${d[3]}`);
    return text ? obj.replace(/\s*\}$/, `, "description": "${text}" }`) : obj;
  });
}

/** The collapsible titles fixed to "Show N properties" (`fixes`: page-sentences' [{ line, want }]). */
export function fixCollapsibleTitles(source, fixes = []) {
  const lines = source.split('\n');
  for (const { line, want } of fixes) lines[line - 1] = lines[line - 1].replace(/(<(?:ApiCollapsible|Expandable)\b[^>]*?\btitle=")[^"]*(")/, `$1${want}$2`);
  return lines.join('\n');
}
