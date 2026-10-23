/**
 * When a request field is required, in prose: "Required when `run` is `true`", "Requires `api_key`
 * and `assistant_id`", "Not required for `livekit` providers", "this endpoint does not require
 * `language`". OpenAPI says only whether a field is required at all, so the serializer comparison
 * cannot check a condition. Each such sentence must be listed, word for word, in the field's
 * `requirements` in src/data/api/backend-evidence.json (`claims.body.<path>` or `claims.query.<name>`),
 * whose proof cites the validator or view code that enforces it (re-read under --git). A listed
 * requirement the page no longer states is a problem too, so the list cannot go stale.
 *
 * Launch-review finding (r4 docs r3 verify2, P3): a plant that put "Requires `language` when `true`"
 * on updatepersona's multilingual passed. PersonaSerializer.validate checks nothing; only the create
 * serializer (PersonaCreateSerializer.validate) requires language with multilingual.
 *
 * Launch-review finding (r4 docs r3 verify3, P3): 7 of 7 wordings passed on updatepersona.language:
 * "Needed when", "You must send it when", "Required together with", "Optional unless", "Cannot be
 * empty when", "Must be non-empty when", and a <Note> outside the field. The words below cover them,
 * and prose outside the fields (notes, paragraphs) is read too: a requirement sentence there belongs
 * to the request field its first code span names, or, naming none, to the page's `requirements`.
 */
import { sentences } from './prose-claims.mjs';
import { withoutFences } from './value-lists.mjs';
import { normaliseSentence, visibleLines } from './ui-claims.mjs';

// A condition (when, if, for, unless, ...) or a named field ("Requires `x`") makes a sentence a
// requirement claim; "Number of annotations required per item" describes the field and is not one.
export const CONDITION = /\b(?:when|whenever|if|unless|(?<!-)only|without|for|except|not|together\s+with|along\s+with|alongside|in\s+combination\s+with)\b/i;
export const REQUIREMENT = new RegExp([
  String.raw`\b(?:required|requires?|mandatory|needed|needs?\s+to\s+be)\b`,
  String.raw`\bmust\s+(?:also\s+)?(?:be\s+)?(?:set|provided|given|sent|included|passed|present|specified|supplied)\b`,
  String.raw`\bmust\s+(?:also\s+)?(?:send|set|provide|include|pass|give|supply|specify|add)\b`,
  String.raw`\bmust\s+(?:not\s+)?be\s+(?:non-?empty|empty|blank|null|omitted|left\s+out)\b`,
  String.raw`\b(?:cannot|can\s*not|can't|may\s+not)\s+be\s+(?:empty|blank|null|omitted|left\s+out|missing)\b`,
  String.raw`\boptional\s+(?:unless|except|only|when|if)\b`,
  // Fix round 1 probes: "Has to be sent when", "Send it whenever", "Expected when", "Only valid with".
  String.raw`\b(?:has|have)\s+to\s+be\b`,
  String.raw`\b(?:send|set|provide|include|pass|give|supply)\s+(?:it|this(?:\s+field)?|them|one)\s+(?:only\s+)?(?:when|whenever|if|unless)\b`,
  String.raw`\bexpected\s+(?:when|whenever|if|unless)\b`,
  String.raw`\b(?:only\s+(?:valid|allowed|accepted)|(?:valid|allowed|accepted)\s+only)\s+(?:when|whenever|if|with|for)\b`,
].join('|'), 'i');

/** A sentence for comparison: whitespace collapsed, no trailing full stop. */
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/[.;]$/, '');

/** The sentences of a description that say when a field is required. */
export function requirementSentences(description) {
  return sentences(withoutFences(description)).map(norm).filter((s) => {
    const bare = s.replace(/`[^`]*`/g, ' ');
    return s && REQUIREMENT.test(bare) && (CONDITION.test(bare) || /\brequires?\s+`/i.test(s));
  });
}

/** Source line ranges [start, end] (1-based) of the blocks a regular expression matches. */
function lineRanges(source, re) {
  const lineAt = (i) => source.slice(0, i).split('\n').length;
  return [...source.matchAll(re)].map((m) => [lineAt(m.index), lineAt(m.index + m[0].length)]);
}

/**
 * Requirement sentences in the page's prose outside its request fields: [{ line, sentence, block }].
 * `fieldText` is every request field description (their sentences are the fields' own). `block` is
 * 'path' (a path parameter's description), 'status' (an Errors row: status-claims.mjs reads those),
 * 'response' (a response field) or 'prose' (notes, paragraphs, table rows).
 */
export function pageRequirementSentences(source, fieldText = []) {
  // Compared as they read (visibleLines drops ** and rewrites links), so a field's own sentence on
  // its line is not counted again.
  const own = new Set(fieldText.flatMap((d) => requirementSentences(d)).map(normaliseSentence));
  const blocks = [
    ['path', lineRanges(source, /<ParamField\s+path="[^"]*"[^>]*>[\s\S]*?<\/ParamField>/g)],
    ['status', lineRanges(source, /<ParamField\s+name="\d{3}"[^>]*>[\s\S]*?<\/ParamField>/g)],
    ['response', lineRanges(source, /<ResponseField\b[^>]*?(?:\/>|>[\s\S]*?<\/ResponseField>)/g)],
  ];
  const blockOf = (line) => blocks.find(([, ranges]) => ranges.some(([a, b]) => line >= a && line <= b))?.[0] || 'prose';
  const out = [];
  for (const { line, text } of visibleLines(source)) {
    for (const s of requirementSentences(text)) if (!own.has(normaliseSentence(s))) out.push({ line, sentence: s, block: blockOf(line) });
  }
  return out;
}

/**
 * Problems for a page's request fields. `fields` are ParamFields ({ kind, path, description }) and
 * Try it parameters ({ kind: 'query', path, description }); `claimOf(field)` returns the field's
 * evidence claim or null. `page` ({ source, requirements }) adds the prose outside the fields: a
 * requirement sentence there is the requirement of the field its first code span names (it must be
 * in that field's list), or, naming no field, must be in the page's `requirements` list.
 */
export function compareRequirements(fields, claimOf, page = null) {
  const out = [];
  const stated = new Map();
  const fieldList = [...(fields || [])];
  if (page?.source) {
    const byPath = new Map(fieldList.map((f) => [f.path, f]));
    const pageListed = new Set((page.requirements?.sentences || []).map(norm));
    for (const { line, sentence, block } of pageRequirementSentences(page.source, fieldList.map((f) => f.description))) {
      if (block === 'status') continue;
      const named = block === 'path' ? null : [...sentence.matchAll(/`([^`]+)`/g)].map((m) => m[1]).find((t) => byPath.has(t));
      if (named) { fieldList.push({ ...byPath.get(named), description: sentence, line }); continue; }
      if (block === 'response') continue; // a response field that names no request field describes the response
      if (!pageListed.has(norm(sentence))) out.push(`line ${line}: "${sentence.slice(0, 100)}" says when something is required; list it in the page's requirements with the validator or view code that enforces it, or remove it`);
    }
  }
  for (const field of fieldList) {
    const claim = claimOf(field) || {};
    const listed = new Set((Array.isArray(claim.requirements) ? claim.requirements : []).map(norm));
    const key = `${field.kind}:${field.path}`;
    if (!stated.has(key)) stated.set(key, { field, listed, seen: new Set() });
    for (const s of requirementSentences(field.description)) {
      stated.get(key).seen.add(s);
      if (listed.has(s)) continue;
      out.push(`${field.kind} field ${field.path}: "${s.slice(0, 100)}" says when it is required; list it in claims.${field.kind}.${field.path}.requirements with the validator or view code that enforces it, or remove it`);
    }
  }
  for (const { field, listed, seen } of stated.values()) {
    for (const r of listed) if (!seen.has(r)) out.push(`${field.kind} field ${field.path}: the evidence lists the requirement "${r.slice(0, 80)}", which the page no longer states`);
  }
  return out;
}

/** Problems in a page's `requirements` (checkEvidence): { sentences, why, proof }; the proof is re-read by the caller. */
export function checkPageRequirements(where, r) {
  if (!r || typeof r !== 'object' || !Array.isArray(r.sentences) || !r.sentences.length || r.sentences.some((s) => typeof s !== 'string' || !s.trim())) return [`${where}: requirements must be { sentences: [...], why, proof }`];
  return r.why ? [] : [`${where}: requirements: no why`];
}

/** Problems in a claim's `requirements` (checkEvidence): a non-empty array of sentences, with a proof. */
export function checkRequirements(where, claim) {
  const r = claim.requirements;
  if (!Array.isArray(r) || !r.length || r.some((s) => typeof s !== 'string' || !s.trim())) return [`${where}: requirements must be a non-empty array of sentences`];
  return [];
}
