/**
 * No tautologies (ruling 105, item 2). A field description adds something to the field's name, or it
 * goes: the gate refuses a sentence in a field slot (body, query, path, header, response, param, Try
 * it) whose content words all come from the field path or a class name. "Bulk annotation result." on
 * `result` of BulkAnnotationResult..., "Message." on `message`, "The queue ID." on `queue_id`,
 * "UUID of the label." on a label's `id` restate the name and the type badge.
 *
 *   content words   the sentence's words outside code spans and URLs (gloss-words.mjs glossWords),
 *                   less function words and the words of the field's own type attribute (the badge
 *                   shows it), and its code spans that are not a part of the field's own path (a
 *                   value such as `true`, another field's name)
 *   grounded        a word that shares a root (gloss-words.mjs roots) with a part of the field path,
 *                   or with a class name: a CamelCase identifier in the sentence's cited tokens at that
 *                   location, or the class of the page's handler (backend-views.json symbol)
 *
 * A sentence with no content word, or with every content word grounded, is a tautology. Whether the
 * remaining words are true is the review's question (ledger-review.mjs), not this module's.
 *
 * Launch review (DOCS-API-SWEEP verify3 round 2, 2026-10-23, finding 7): the round before rewrote
 * accurate descriptions as "Bulk annotation result.", "Annotate detail result.", "Update result.",
 * "Message." (nine times), "Provider.", "API key." and "Results.".
 */
import { FUNCTION_WORDS, codeRoots, glossWords, roots } from './gloss-words.mjs';

export const FIELD_SLOT = /^(?:body|query|path|header|response|param|tryit)\./;

/** The field path of a field slot: `response.result.queue_id` -> `result.queue_id`; `tryit.path.id` -> `id`. */
export function fieldPathOf(slot) {
  const s = String(slot);
  if (!FIELD_SLOT.test(s)) return null;
  const rest = s.slice(s.indexOf('.') + 1);
  return s.startsWith('tryit.') ? rest.slice(rest.indexOf('.') + 1) : rest;
}

/** The class names a set of cited tokens carries: CamelCase identifiers outside string literals. */
export function tokenClassNames(tokens) {
  const out = [];
  for (const t of tokens || []) {
    const code = String(t || '').replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, ' ');
    for (const m of code.matchAll(/\b[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*\b/g)) out.push(m[0]);
  }
  return out;
}

/**
 * Whether `text` (a normalised sentence) in field slot `slot` is a tautology. `type`: the field's type
 * attribute; `classNames`: the class names that apply (tokenClassNames of its cites, the handler class).
 */
export function isTautology(text, slot, type = '', classNames = []) {
  const fpath = fieldPathOf(slot);
  if (fpath === null) return false;
  const parts = fpath.split('.').filter((p) => !/^\{.*\}$/.test(p));
  const grounding = new Set([...codeRoots(parts.join(' ')), ...codeRoots(classNames.join(' '))]);
  const typeWords = new Set(String(type || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const spans = [...String(text).matchAll(/`([^`]*)`/g)].map((m) => m[1].trim());
  if (spans.some((s) => s && !parts.includes(s) && s !== fpath)) return false;
  const words = glossWords(text).map((w) => w.toLowerCase().replace(/'s$|'$/, ''))
    .filter((w) => !FUNCTION_WORDS.has(w) && !typeWords.has(w));
  return words.every((w) => [...roots(w)].some((r) => grounding.has(r)));
}
