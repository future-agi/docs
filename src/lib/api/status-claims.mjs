/**
 * The conditions an Errors row states about a request field's value: "Future AGI Cloud only:
 * `required` is `true` and your organization's plan does not include Required Labels". The status
 * scan proves the handler can send the code; it cannot prove the condition. Each sentence of a
 * status row in which a documented request field (in a code span) is followed by is / are / equals
 * must be listed word for word in the page's evidence `statusConditions.<code>.sentences`, whose
 * proof cites the gate (re-read under --git). A listed sentence the page no longer states is a
 * problem too.
 *
 * Scope (decided in fix round 1 of r4 docs r3 verify3): 19 Errors rows on 145 pages name a request
 * field; the 4 that state a condition on its value (the 402 rows of add-label,
 * fetchassistantfromprovider, add-dataset-eval and edit-and-run-eval) are cited. The other 15 list
 * causes of a 400 ("empty `agent_ids`") and are not checked by this rule.
 *
 * Launch-review finding (r4 docs r3 verify3, P3): add-label's 402 row with `required` is `false`
 * passed.
 */
import { normaliseSentence } from './ui-claims.mjs';

/** The Errors rows of a page source: [{ code, line, text }]. */
export function statusRows(source) {
  const out = [];
  const lineAt = (i) => source.slice(0, i).split('\n').length;
  for (const m of String(source || '').matchAll(/<ParamField\s+name="(\d{3})"[^>]*>([\s\S]*?)<\/ParamField>/g)) {
    out.push({ code: m[1], line: lineAt(m.index), text: m[2].replace(/```[\s\S]*?```/g, ' ').replace(/\s+/g, ' ').trim() });
  }
  return out;
}

/** The sentences of a row that state a condition on a documented request field's value. */
export function conditionSentences(text, fields) {
  const spans = [];
  const masked = String(text || '').replace(/`[^`]*`/g, (m) => `\u0000${spans.push(m) - 1}\u0000`);
  return masked.split(/(?<=[.;!?])\s+/).map((s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => spans[Number(i)])).filter((s) => {
    for (const m of s.matchAll(/`([^`]+)`\s+(?:is|are|equals|is\s+not|isn't)\b/g)) if (fields.has(m[1]) || fields.has(m[1].split('.')[0])) return true;
    return false;
  }).map(normaliseSentence);
}

/** Problems on one page: `fields` the request field paths it documents, `cited` its evidence statusConditions. */
export function checkStatusConditions(rel, source, fields, cited = {}) {
  const out = [];
  const stated = new Map();
  for (const row of statusRows(source)) {
    const listed = new Set((cited[row.code]?.sentences || []).map(normaliseSentence));
    for (const s of conditionSentences(row.text, fields)) {
      if (!stated.has(row.code)) stated.set(row.code, new Set());
      stated.get(row.code).add(s);
      if (!listed.has(s)) out.push(`${rel}:${row.line}: the ${row.code} row says "${s.slice(0, 110)}"; list it in statusConditions.${row.code}.sentences with the gate code that decides it, or remove it`);
    }
  }
  for (const [code, c] of Object.entries(cited)) {
    for (const s of c?.sentences || []) if (!stated.get(code)?.has(normaliseSentence(s))) out.push(`${rel}: statusConditions.${code} lists "${String(s).slice(0, 80)}", which the ${code} row no longer states`);
  }
  return out;
}

/** Shape problems of a page's statusConditions (checkEvidence re-reads each proof). */
export function checkConditionEntries(where, cited = {}) {
  const out = [];
  for (const [code, c] of Object.entries(cited)) {
    if (!/^\d{3}$/.test(code)) out.push(`${where} statusConditions ${code}: not a status code`);
    if (!Array.isArray(c?.sentences) || !c.sentences.length) out.push(`${where} statusConditions ${code}: sentences must be a non-empty array`);
    if (!c?.why) out.push(`${where} statusConditions ${code}: no why`);
  }
  return out;
}
