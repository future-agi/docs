/**
 * Value lists in request-field prose that no backend enum stands behind. compareEnumTokens
 * (prose-claims.mjs) checks a list against the values the backend accepts; this module covers the
 * fields where the backend accepts anything, so a list there is a claim about something else and
 * must say where it comes from.
 *
 *   - A sentence that lists two or more values with a list word ("Values:", "One of", "offers",
 *     "Suggested values", ...) on a field whose backend shape has no enum, and no code-cited `enum`
 *     claim in src/data/api/backend-evidence.json, needs a code-cited `suggested` claim: the values a
 *     backend choices class suggests (re-read value by value under --git). The listed values must
 *     equal it, and the field must say that the endpoint does not check them.
 *   - A list of the values a handler branches on (`if eval_type == "user"`), where nothing refuses
 *     others, needs a code-cited `handled` claim: the values, each quoted in a proof needle (so
 *     --git re-reads it). The listed values must be among them. For prose that lists several keys'
 *     values in one field ("`filter_op` values: ..."), `handled` is a map from the key that leads the
 *     sentence to its values.
 *   - A sentence that names values and the dashboard fails: the checks read no frontend code, so a
 *     claim about what the dashboard shows cannot be verified.
 *   - "Does not check", "not validated", "free-form", "any string" (NOT_CHECKED) on a field the
 *     backend restricts (a swagger enum, or a cited `enum` or `pattern`) fails. A validator no claim
 *     cites is not seen offline; the swagger shows a ChoiceField's enum.
 * Fenced code blocks in a description are examples, not lists, and are not read.
 *
 * Launch-review finding (r4 docs r3 verify2, P2): updatepersona and createpersona said "The dashboard
 * offers `American`, `Australian`, `Indian`, `Canadian` and `Neutral`". The lists were the backend's
 * Persona.*Choices, which the model calls "Reference choices (not enforced, just for guidance)"; the
 * dashboard offers 51 lower-case accents, 44 lower-case languages and no `13-17` age group. A plant
 * that restored "Values: ..." on accent (a field nothing validates) passed.
 */
import { enumOf, sentences } from './prose-claims.mjs';

const UNQUOTE = (t) => t.replace(/^(["'])(.*)\1$/, '$2');
const LITERALS = new Set(['true', 'false', 'null']);
export const LIST_WORD = /\b(?:(?:accepted|supported|allowed|common|valid|possible|suggested)\s+)?values?\s*(?::|\bare\b|\binclude\b)|\bone\s+of\b|\boptions?\s*:|\boffers?\b|\bsuggest(?:s|ed|ions?)?\b|\bchoose\s+from\b/i;
const EXAMPLE = /\b(?:e\.g|for\s+example|such\s+as|for\s+instance)\b/i;
export const NOT_CHECKED = /\b(?:does\s+not\s+(?:check|validate|restrict|enforce)|not\s+(?:checked|validated|enforced|restricted)|free[- ]form|any\s+(?:string|value))\b/i;

/** The value tokens of a sentence: `code` spans that are not field names or JSON literals. */
export function valueTokens(sentence, names = new Set()) {
  return [...String(sentence).matchAll(/`([^`]+)`/g)].map((m) => UNQUOTE(m[1].trim()))
    .filter((t) => t && !LITERALS.has(t) && !names.has(t) && !names.has(t.split('.')[0]));
}

const same = (a, b) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]);

/** A description without its fenced code blocks (```json ... ```). */
export const withoutFences = (text) => String(text || '').replace(/```[\s\S]*?(?:```|$)/g, ' ');

/** The values a `handled` claim allows for a sentence: its own list, or the list of the key leading it. */
function handledFor(handled, tokens) {
  if (Array.isArray(handled)) return { values: handled.map(String), tokens };
  if (handled && typeof handled === 'object' && tokens.length && Array.isArray(handled[tokens[0]])) {
    return { values: handled[tokens[0]].map(String), tokens: tokens.slice(1), key: tokens[0] };
  }
  return null;
}

/**
 * Problems with value lists on request fields. `shapeOf(field)` is the backend shape or null;
 * `claimOf(field)` the field's evidence claim or null; `names` the identifiers the page documents.
 */
export function compareValueLists(fields, shapeOf, claimOf, names = new Set()) {
  const out = [];
  for (const field of fields || []) {
    const claim = claimOf(field) || {};
    const restricted = enumOf(shapeOf(field)) || (Array.isArray(claim.enum) ? claim.enum : null);
    const at = `${field.kind} field ${field.path}`;
    // The mirror (r4 docs r3 verify4, P3): "does not check the values" on a field the backend does
    // check (a swagger enum, or a cited enum or pattern: createpersona gender, validate_gender).
    const unchecked = withoutFences(field.description).match(NOT_CHECKED);
    if (unchecked && (restricted || claim.pattern)) {
      out.push(`${at}: says "${unchecked[0]}", but the backend checks it (${restricted ? `only ${restricted.map((v) => JSON.stringify(v)).join(', ')} are accepted` : `the cited pattern ${claim.pattern}`}); say which values it accepts`);
    }
    for (const s of sentences(withoutFences(field.description))) {
      const tokens = valueTokens(s, names);
      if (!tokens.length) continue;
      if (/\bdashboard\b/i.test(s)) {
        out.push(`${at}: "${s.trim().slice(0, 70)}" describes the dashboard; the checks read no frontend code, so say what the API accepts (cite a backend source)`);
        continue;
      }
      if (restricted || tokens.length < 2 || !LIST_WORD.test(s) || EXAMPLE.test(s)) continue;
      if (Array.isArray(claim.suggested)) {
        if (!same(tokens, claim.suggested.map(String))) out.push(`${at}: lists ${tokens.join(', ')}; the cited suggestions are ${claim.suggested.join(', ')}`);
        if (!NOT_CHECKED.test(field.description || '')) out.push(`${at}: the endpoint does not check these values; the field must say so (for example "This endpoint does not check the values")`);
        continue;
      }
      const handled = handledFor(claim.handled, tokens);
      if (handled) {
        const extra = handled.tokens.filter((t) => !handled.values.includes(t));
        if (extra.length) out.push(`${at}: lists ${extra.map((t) => `\`${t}\``).join(', ')}${handled.key ? ` for ${handled.key}` : ''}, which the handler does not handle (it handles ${handled.values.join(', ')})`);
        continue;
      }
      out.push(`${at}: lists ${tokens.map((t) => `\`${t}\``).join(', ')} as values, but nothing in the backend restricts this field; cite where they come from in backend-evidence.json (\`enum\` with the validator, \`suggested\` with the choices class, or \`handled\` with the code that branches on them) or reword`);
    }
  }
  return out;
}

/**
 * Problems in a `handled` claim (checkEvidence): a non-empty list, or a map of non-empty lists, of
 * values each written quoted ("value" or 'value') in one of the claim's proof needles.
 */
export function checkHandled(where, claim) {
  const h = claim.handled;
  const lists = Array.isArray(h) ? [['', h]] : h && typeof h === 'object' ? Object.entries(h) : null;
  if (!lists || !lists.length || lists.some(([, v]) => !Array.isArray(v) || !v.length)) return [`${where}: handled must be a non-empty array, or a map of non-empty arrays`];
  const needles = (claim.proof || []).map((p) => String(p?.needle || ''));
  const out = [];
  for (const [key, values] of lists) {
    for (const v of values) {
      if (!needles.some((n) => n.includes(`"${v}"`) || n.includes(`'${v}'`))) out.push(`${where}: handled value ${key ? `${key} ` : ''}${JSON.stringify(v)} is not quoted in any proof needle`);
    }
  }
  return out;
}
