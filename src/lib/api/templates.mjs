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
 *
 * A sentence with a template's lead (TEMPLATE_LEAD) that the generator does not render for that
 * field fails, so a list, a default or an ignore claim cannot be written by hand.
 */
import { normaliseSentence } from './page-text.mjs';

// Defaults a field left out has anyway: an empty string, list or object, the same as JSON text in a
// query string ("[]"), and an object whose every key is null (a nested serializer with no setting).
const EMPTY = new Set(['""', '[]', '{}', '"[]"', '"{}"']);
const isEmptyDefault = (v) => EMPTY.has(JSON.stringify(v)) || (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => x === null));
export const IGNORED = 'Accepted but ignored';
export const NOT_CHECKED = 'This endpoint does not check the values';
export const TEMPLATE_LEAD = /^(?:(?:Values|Suggested values|Recognised values|Accepted values|Allowed values|Possible values)\s*:|(?:Recognised\s+)?`[^`]+`\s+values\s*:|Defaults?\s+to\b|Max(?:imum)?\s+\d+\s+characters\b|Accepted but ignored\b|This endpoint does not check the values\b)/i;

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
  return out;
}

/** Whether a (normalised) sentence has a template's lead. */
export const isTemplateShaped = (sentence) => TEMPLATE_LEAD.test(String(sentence).trim());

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
export function rewriteDescription(text, generated, ignored = false) {
  const gen = generated.map((g) => `${g}.`);
  if (ignored) return gen.join(' ');
  const out = [];
  let placed = false;
  for (const s of rawSentences(text)) {
    if (!isTemplateShaped(normaliseSentence(s))) { out.push(/[.;:!?]$/.test(s) ? s : `${s}.`); continue; }
    if (!placed) out.push(...gen);
    placed = true;
  }
  if (!placed) out.push(...gen);
  return out.join(' ');
}

const FIELD_OPEN = /<ParamField\b([^>]*?)(\/?)>/g;
const attrOf = (attrs, name) => {
  const m = new RegExp(`(?<![\\w-])${name}="([^"]*)"`).exec(attrs);
  return m ? m[1] : null;
};
const indentAt = (source, index) => /(?:^|\n)([ \t]*)[^\n]*$/.exec(source.slice(0, index))?.[1] ?? '';

/**
 * Rewrite every request field of a page source with the generated sentences of its slot.
 * `generatedFor(kind, name, index)` returns { sentences, ignored } for the index-th body or query
 * ParamField in source order, or null to leave it. Only the field's leading text (up to its first
 * nested tag) is rewritten. Returns { source, skipped: [line] }: a leading text with a blank line,
 * a list or a code block is left to the author and reported.
 */
export function rewritePage(source, generatedFor) {
  let out = '';
  let cursor = 0;
  const skipped = [];
  const counters = { body: 0, query: 0 };
  for (const m of source.matchAll(FIELD_OPEN)) {
    const kind = attrOf(m[1], 'body') !== null ? 'body' : attrOf(m[1], 'query') !== null ? 'query' : null;
    if (!kind) continue;
    const index = counters[kind]++;
    if (m[2]) continue;
    const g = generatedFor(kind, attrOf(m[1], kind), index);
    if (!g) continue;
    const start = m.index + m[0].length;
    const next = source.slice(start).search(/<\/?[A-Z]/);
    const end = next < 0 ? source.length : start + next;
    const segment = source.slice(start, end);
    const text = segment.trim();
    if (/\n\s*\n|```|\n\s*[-*|]\s/.test(text)) {
      const kept = rawSentences(text.replace(/\s+/g, ' ')).map(normaliseSentence);
      if (kept.some(isTemplateShaped) || g.sentences.some((t) => !kept.includes(t))) skipped.push(source.slice(0, m.index).split('\n').length);
      continue;
    }
    const rewritten = rewriteDescription(text.replace(/\s*\n\s*/g, ' '), g.sentences, g.ignored);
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

/** The collapsible titles fixed to "Show N properties" (`fixes`: page-sentences' [{ line, want }]). */
export function fixCollapsibleTitles(source, fixes = []) {
  const lines = source.split('\n');
  for (const { line, want } of fixes) lines[line - 1] = lines[line - 1].replace(/(<(?:ApiCollapsible|Expandable)\b[^>]*?\btitle=")[^"]*(")/, `$1${want}$2`);
  return lines.join('\n');
}
