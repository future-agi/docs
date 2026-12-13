/**
 * Text helpers for the API page checks: a page's visible text with its markup removed, the sentences
 * of a line, the one normalised form of a sentence the truth ledger hashes, and that hash.
 *
 * What is visible: the frontmatter title and description, prose, headings, table rows, the text
 * inside components (ParamField, ResponseField, Note, ...), the Try it parameter descriptions, and
 * every string prop a reader sees (title="..."). Identifier props (body, name, type, method, href,
 * ...) are not prose. Not visible: fenced code blocks, import lines and the request and response
 * example props (requestBody, responseExample, ...), which are sample data.
 */
import { createHash } from 'node:crypto';

// Props whose values are identifiers, URLs or numbers, not prose.
export const IDENTIFIER_PROPS = new Set(['body', 'query', 'path', 'name', 'type', 'method', 'endpoint', 'header', 'default', 'href', 'src', 'id', 'class', 'className', 'baseUrl', 'status', 'statusText', 'responseStatus', 'responseStatusText', 'lang', 'language', 'icon', 'kind', 'contentType', 'slug', 'cols', 'size', 'color', 'variant']);
const STRING_PROP = /(?<![\w-])([A-Za-z][\w-]*)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')/g;

/** The string props of a tag's attribute text that a reader sees: [{ prop, value }]. */
export function proseProps(attrs) {
  return [...String(attrs).matchAll(STRING_PROP)]
    .filter((m) => !IDENTIFIER_PROPS.has(m[1]))
    .map((m) => ({ prop: m[1], value: (m[2] ?? m[3]).trim() }))
    .filter((p) => p.value);
}

/** The prose a reader sees in a tag's attribute text: each non-identifier string prop, as a sentence. */
export function propProse(attrs) {
  return proseProps(attrs).map(({ value }) => (/[.!?]$/.test(value) ? value : `${value}.`)).join(' ');
}

export const EXAMPLE_PROPS = ['requestBody', 'responseExample', 'responseExamples', 'requestExample', 'example', 'hiddenFields'];

/** The end index (exclusive) of the balanced {...} or [...] that opens at `start`, skipping strings. */
export function balancedEnd(text, start) {
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let quote = null;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === open) depth++;
    else if (ch === close && --depth === 0) return i + 1;
  }
  return text.length;
}

/** Every character but newlines replaced by a space, so offsets and line numbers stay the source's. */
export const blank = (s) => String(s).replace(/[^\n]/g, ' ');

/** `text` with the example props (`requestBody={{...}}`), whose values are sample data, blanked. */
export function withoutExampleProps(text) {
  let out = text;
  for (const prop of EXAMPLE_PROPS) {
    const re = new RegExp(String.raw`\b${prop}\s*=\s*\{`, 'g');
    let m;
    while ((m = re.exec(out))) {
      const end = balancedEnd(out, m.index + m[0].length - 1);
      out = out.slice(0, m.index) + blank(out.slice(m.index, end)) + out.slice(end);
      re.lastIndex = end;
    }
  }
  return out;
}

/** Markdown as it reads: links written `text (url)`, no emphasis markers, whitespace collapsed. */
export const visibleText = (s) => String(s || '')
  .replace(/\[([^\]]*)\]\(([^)\s]*)\)/g, '$1 ($2)')
  .replace(/\*\*|__/g, '')
  .replace(/\s+/g, ' ')
  .trim();

/** A sentence for comparison and hashing: as it reads, without a trailing full stop. */
export const normaliseSentence = (s) => visibleText(s).replace(/[.;:]$/, '');

/** The sha256 (hex) of a sentence's normalised form: its key in the truth ledger. */
export const sentenceHash = (s) => createHash('sha256').update(normaliseSentence(s), 'utf8').digest('hex');

/**
 * Where a sentence ends: after . ; ! or ? and a space before a capital, a code span, a bracket or a
 * quote, but not after an abbreviation ("e.g. `en`" stays one sentence); or at a spaced dash.
 */
export const SENTENCE_BREAK = /(?<!\b(?:e\.g|i\.e|etc|vs|approx|incl)\.)(?<=[.;!?])\s+(?=[A-Z`(\u0000"])|\s+[—]\s+/;

/**
 * The sentences of a line of visible text, split outside code spans, outside URLs and outside
 * parentheses ("One page of voices (10 by default; `limit` and `page` change it)" is one sentence:
 * DOCS-API-SWEEP verify after ruling 105, P3, where it became two ledger entries); normalised.
 */
export function splitSentences(line) {
  const spans = [];
  const masked = String(line || '').replace(/`[^`]*`|\(https?:[^)]*\)/g, (m) => `\u0000${spans.push(m) - 1}\u0000`);
  const parts = [];
  let from = 0;
  let depth = 0;
  let scanned = 0;
  for (const m of masked.matchAll(new RegExp(SENTENCE_BREAK.source, 'g'))) {
    for (; scanned < m.index; scanned++) {
      if (masked[scanned] === '(') depth++;
      else if (masked[scanned] === ')' && depth > 0) depth--;
    }
    if (depth > 0) continue;
    parts.push(masked.slice(from, m.index));
    from = m.index + m[0].length;
  }
  parts.push(masked.slice(from));
  return parts
    .map((s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => spans[Number(i)]))
    .map(normaliseSentence).filter(Boolean);
}

/**
 * The visible text blocks of an MDX page: [{ line, text }], one per source line, with markdown
 * links written `text (url)` and JSX tags removed (endpoint-refs.mjs reads code spans from these).
 */
export function visibleLines(source) {
  let text = String(source || '');
  const fm = /^---\n[\s\S]*?\n---(?:\n|$)/.exec(text);
  if (fm) {
    const head = fm[0].split('\n').map((l) => (/^(?:title|description)\s*:/.test(l)
      ? l.replace(/^\w+\s*:\s*/, '').replace(/^(["'])(.*)\1$/, '$2') : '')).join('\n');
    text = head + text.slice(fm[0].length);
  }
  text = text.replace(/```[\s\S]*?(?:```|$)/g, blank);
  text = text.replace(/^\s*(?:import|export)\s.*$/gm, '');
  text = withoutExampleProps(text);
  const out = [];
  text.split('\n').forEach((raw, i) => {
    let l = raw;
    if (/^\s*(?:parameters=\{\[)?\s*\{\s*"?name"?\s*:/.test(l)) {
      l = [...l.matchAll(/"?description"?\s*:\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join(' ');
    }
    if (/^\s*(?:[A-Za-z][\w-]*\s*=\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\{[^}]*\})\s*)+\/?>?\s*$/.test(l)) l = propProse(l);
    l = visibleText(l.replace(/<\/?([A-Za-z][\w.]*)([^>]*)>/g, (_, tag, attrs) => ` ${propProse(attrs)} `).replace(/^\s*#+\s*/, ''));
    if (l) out.push({ line: i + 1, text: l });
  });
  return out;
}

const LITERAL = new Set(['true', 'false', 'null', 'True', 'False', 'None']);

/**
 * Every name the page gives a field, parameter or response field (each dotted path's parts too), and
 * every key of the JSON it shows (code blocks and the request and response example props).
 */
export function pageIdentifiers(source) {
  const src = String(source);
  const out = new Set();
  for (const m of src.matchAll(/<(?:ParamField|ResponseField)\b[^>]*?\b(?:body|query|path|name|header)="([^"]+)"/g)) for (const part of m[1].split('.')) out.add(part);
  for (const m of src.matchAll(/\{\s*"?name"?\s*:\s*"([^"]+)"/g)) out.add(m[1]);
  const json = [...src.matchAll(/```[\s\S]*?(?:```|$)/g)].map((m) => m[0]);
  for (const prop of EXAMPLE_PROPS) {
    for (const m of src.matchAll(new RegExp(String.raw`\b${prop}\s*=\s*\{`, 'g'))) json.push(src.slice(m.index, balancedEnd(src, m.index + m[0].length - 1)));
  }
  for (const block of json) for (const m of block.matchAll(/(?:"([A-Za-z_][\w-]*)"|\b([A-Za-z_]\w*))\s*:/g)) out.add(m[1] || m[2]);
  return out;
}

/** The values a sentence names in code spans: not identifiers, endpoints, JSON, numbers or literals. */
export function namedValues(sentence, identifiers = new Set()) {
  const out = new Set();
  for (const m of String(sentence).matchAll(/`([^`]+)`/g)) {
    const t = m[1].trim().replace(/^(["'])(.*)\1$/, '$2');
    if (!t || !/[A-Za-z0-9]/.test(t) || LITERAL.has(t) || /^-?\d+(?:\.\d+)?$/.test(t) || /^[{[]/.test(t) || /^(?:(?:GET|POST|PUT|PATCH|DELETE)\s+)?\//.test(t)) continue;
    if (t.split('.').every((part) => identifiers.has(part) || identifiers.has(part.replace(/\[\]$/, '')))) continue;
    out.add(t);
  }
  return [...out];
}
