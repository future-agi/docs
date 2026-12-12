/**
 * The evidence rule for a `handled` claim (src/data/api/backend-evidence.json): the values a handler
 * branches on (`if eval_type == "user"`) while refusing nothing else. Each value must be quoted in a
 * proof needle, so --git re-reads it. The truth gate's generator renders the list ("Recognised
 * values: ...", templates.mjs); this module only checks the claim.
 *
 * Ruling 77 (2026-10-22) replaced the value-list vocabulary that lived here (list words, "does not
 * check" wordings and a literal "dashboard" check, which "The persona creation flow offers" and "When
 * you edit a persona by hand you choose from" passed) with the allowlist gate (truth-gate.mjs): a
 * value list comes only from code, rendered by the generator, or from a ledger sentence whose
 * citations quote every value.
 */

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
