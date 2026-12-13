// Source-faithful type/signature text with link spans, and JSDoc extraction,
// for the TypeScript extractor. Text is sliced from the source (not printed by
// the checker), so it is the same as what the author wrote and it does not
// depend on dependencies being installed.
import ts from 'typescript';
import { makeDoc } from '../lib/model.mjs';

/** Strip comments from a source slice while keeping offsets stable (replace by spaces). */
function blankComments(text, languageVariant = ts.LanguageVariant.Standard) {
  const chars = text.split('');
  // skipTrivia=false makes the scanner return comment tokens.
  const sc = ts.createScanner(ts.ScriptTarget.Latest, false, languageVariant, text);
  for (let t = sc.scan(); t !== ts.SyntaxKind.EndOfFileToken; t = sc.scan()) {
    if (t === ts.SyntaxKind.SingleLineCommentTrivia || t === ts.SyntaxKind.MultiLineCommentTrivia) {
      for (let i = sc.getTokenStart(); i < sc.getTokenEnd(); i++) if (chars[i] !== '\n') chars[i] = ' ';
    }
  }
  return chars.join('');
}

/**
 * Text of source range [from,to) of `sf` as a TypeText. `idents` are the
 * identifier nodes inside the range; `resolve(identifierNode)` returns
 * {target} | {external:{package,name}} | null.
 */
export function rangeText(sf, from, to, idents, resolve) {
  let raw = blankComments(sf.text.slice(from, to));
  const refs = [];
  for (const id of idents) {
    const r = resolve(id);
    if (!r) continue;
    refs.push({ start: id.getStart(sf) - from, end: id.getEnd() - from, ...r });
  }
  // Collapse whitespace (keep a map old->new) when the text is a one-liner in spirit.
  const map = new Int32Array(raw.length + 1);
  let out = '';
  let lastSpace = false;
  const collapse = raw.length <= 400;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    map[i] = out.length;
    if (collapse && /\s/.test(c)) {
      if (!lastSpace && out.length) out += ' ';
      lastSpace = true;
    } else {
      out += c;
      lastSpace = false;
    }
  }
  map[raw.length] = out.length;
  let lead = 0;
  const trimmed = out.replace(/^\s+/, (m) => ((lead = m.length), ''));
  const text = trimmed.replace(/\s+$/, '');
  const fixed = refs
    .map((r) => ({ ...r, start: map[r.start] - lead, end: map[r.end] - lead }))
    .filter((r) => r.start >= 0 && r.end <= text.length && r.end > r.start && text.slice(r.start, r.end).trim());
  const tt = { text };
  if (fixed.length) tt.refs = fixed;
  return tt;
}

/** Collect identifiers that can be type references inside a node. */
export function typeIdents(node, acc = []) {
  const visit = (n) => {
    if (ts.isTypeReferenceNode(n)) acc.push(leftmost(n.typeName));
    else if (ts.isExpressionWithTypeArguments(n) && ts.isIdentifier(n.expression)) acc.push(n.expression);
    else if (ts.isTypeQueryNode(n)) acc.push(leftmost(n.exprName));
    ts.forEachChild(n, visit);
  };
  visit(node);
  return acc;
}
const leftmost = (n) => (ts.isQualifiedName(n) ? leftmost(n.left) : n);

// ---------- JSDoc ----------
const tagText = (t) => (typeof t.comment === 'string' ? t.comment : ts.getTextOfJSDocComment(t.comment) ?? '');

/** @returns {{doc, params: Map, returns, throws: string[], deprecated, since, category, internal, experimental}} */
export function jsdocOf(node) {
  const out = { params: new Map(), throws: [], examples: [] };
  const docs = ts.getJSDocCommentsAndTags(node).filter(ts.isJSDoc);
  if (!docs.length) return out;
  const last = docs[docs.length - 1];
  const body = typeof last.comment === 'string' ? last.comment : ts.getTextOfJSDocComment(last.comment) ?? '';
  let md = body.replace(/\{@link(?:code|plain)?\s+([^}|\s]+)(?:[\s|]+([^}]*))?\}/g, (_, t, label) => '`' + (label?.trim() || t) + '`');
  for (const tag of last.tags ?? []) {
    const name = tag.tagName.text;
    const text = tagText(tag).replace(/\{@link(?:code|plain)?\s+([^}|\s]+)(?:[\s|]+([^}]*))?\}/g, (_, t, label) => '`' + (label?.trim() || t) + '`').trim();
    if (name === 'param' || name === 'arg' || name === 'argument') out.params.set(tag.name?.getText?.() ?? '', text.replace(/^-\s*/, ''));
    else if (name === 'returns' || name === 'return') out.returns = text;
    else if (name === 'throws' || name === 'exception') out.throws.push(text);
    else if (name === 'deprecated') out.deprecated = text || '';
    else if (name === 'since') out.since = text;
    else if (name === 'category' || name === 'group') out.category = text;
    else if (name === 'internal' || name === 'hidden' || name === 'ignore') out.internal = true;
    else if (name === 'experimental' || name === 'alpha' || name === 'beta') out.experimental = true;
    else if (name === 'example') out.examples.push(text);
  }
  if (out.examples.length) md += '\n\n' + out.examples.map((e) => '**Example**\n\n' + (e.includes('```') ? e : '```ts\n' + e + '\n```')).join('\n\n');
  out.doc = makeDoc(md);
  return out;
}
