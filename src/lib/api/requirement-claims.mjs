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
 */
import { sentences } from './prose-claims.mjs';
import { withoutFences } from './value-lists.mjs';

// A condition (when, if, for, unless, ...) or a named field ("Requires `x`") makes a sentence a
// requirement claim; "Number of annotations required per item" describes the field and is not one.
export const CONDITION = /\b(?:when|if|unless|only|without|for|except|not)\b/i;
export const REQUIREMENT = /\b(?:required|requires?|mandatory|must\s+(?:also\s+)?(?:be\s+)?(?:set|provided|given|sent|included|passed|present|specified|supplied))\b/i;

/** A sentence for comparison: whitespace collapsed, no trailing full stop. */
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/[.;]$/, '');

/** The sentences of a description that say when a field is required. */
export function requirementSentences(description) {
  return sentences(withoutFences(description)).map(norm).filter((s) => {
    const bare = s.replace(/`[^`]*`/g, ' ');
    return s && REQUIREMENT.test(bare) && (CONDITION.test(bare) || /\brequires?\s+`/i.test(s));
  });
}

/**
 * Problems for a page's request fields. `fields` are ParamFields ({ kind, path, description }) and
 * Try it parameters ({ kind: 'query', path, description }); `claimOf(field)` returns the field's
 * evidence claim or null.
 */
export function compareRequirements(fields, claimOf) {
  const out = [];
  const stated = new Map();
  for (const field of fields || []) {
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

/** Problems in a claim's `requirements` (checkEvidence): a non-empty array of sentences, with a proof. */
export function checkRequirements(where, claim) {
  const r = claim.requirements;
  if (!Array.isArray(r) || !r.length || r.some((s) => typeof s !== 'string' || !s.trim())) return [`${where}: requirements must be a non-empty array of sentences`];
  return [];
}
