/**
 * A request field the page says is ignored must be one the handler does not read. compareBodyReads
 * (request-compare.mjs) is the other direction: a documented field the handler never reads must say
 * so. Launch-review finding (r4 docs r3 verify4, P3): bulk-create-scores' `span_notes`, which
 * ScoreViewSet.bulk_create reads (backend-views.json bodyContract.reads), could be documented as
 * "Accepted but ignored." and the gate passed.
 *
 * A whole-field ignore claim is a sentence that says "ignored", "has no effect", "does not change",
 * "not used" (IGNORED_SAYS) with no condition: "ignored for `continuous`", "ignored when ...",
 * "unrecognized fields are ignored" name a case or a part, not the field as a whole, and are left to
 * the prose. Such a sentence fails when the handler's complete body contract reads the field (or a
 * key under it, or hands an enclosing part whole to other code), or, for an incomplete contract,
 * when some followed code reads it by name (bodySeen). A code-cited `rule` claim on the field (such
 * as select_all_ignored, whose proof shows what the value changes) waives it.
 */
import { IGNORED_SAYS, sentences } from './prose-claims.mjs';
import { withoutFences } from './value-lists.mjs';

const CONDITION = /\b(?:when|whenever|if|unless|while|once|(?:is|are)?\s*ignored\s+(?:for|on|in|with)|unrecogni[sz]ed|unknown|extra|other\s+(?:keys|fields|values|properties)|except)\b/i;
const under = (path, parts = []) => parts.some((p) => path === p || path.startsWith(`${p}.`));

/** The sentences of a description that say the whole field is ignored. */
export function wholeIgnoreSentences(description) {
  return sentences(withoutFences(description)).filter((s) => IGNORED_SAYS.test(s) && !CONDITION.test(s.replace(/`[^`]*`/g, ' ')));
}

/** Problems: body fields said to be ignored that the handler reads. `view` is the backend-views.json entry. */
export function compareIgnoredReads(fields, view, claims = {}) {
  const contract = view?.bodyContract;
  const complete = contract?.complete === true;
  const seen = Array.isArray(view?.bodySeen) ? view.bodySeen : null;
  if (!complete && !seen) return [];
  const out = [];
  for (const field of fields || []) {
    const said = wholeIgnoreSentences(field.description);
    if (!said.length || claims[field.path]?.rule) continue;
    const reads = complete ? contract.reads : seen;
    const read = reads.includes(field.path) || reads.some((r) => r.startsWith(`${field.path}.`)) || (complete && under(field.path, contract.opaque));
    if (!read) continue;
    const how = complete ? 'its body contract reads it (backend-views.json bodyContract.reads)' : 'code it calls reads it by name (backend-views.json bodySeen)';
    out.push(`body field ${field.path}: "${said[0].trim().slice(0, 70)}" says it is ignored, but ${view.symbol || 'the handler'} uses it: ${how}; say what it does, or cite the code that ignores it (claims.body.${field.path}.rule with proof)`);
  }
  return out;
}
