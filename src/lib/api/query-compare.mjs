/**
 * The query side of an endpoint page against the backend (request-compare.mjs calls these): the
 * query parameters the backend reads, with their bounds and code-cited claims, and the required
 * flags, type words and stated ranges the page gives them.
 *
 * Launch-review finding (r4 docs r3 verify2, P3): a "1 to 1000" range in list-labels' Try it `limit`
 * description passed although AnnotationLabelsListQuerySerializer caps it at 500; ranges were read
 * on body fields only, and the Reference data drops a query serializer's max_value.
 */
import { TYPE_WORDS } from './contract-compare.mjs';
import { compareBounds } from './prose-claims.mjs';

/**
 * The query parameters the backend reads: the swagger's, with the view's source-derived query
 * serializer (backend-views.json queryContract) filling the ones the swagger does not list, and the
 * evidence file's code-cited query claims (`enum`, `minimum`, `maximum`) applied, as for the body.
 */
export function queryShapes(swaggerQuery, contract, claims = {}) {
  const out = new Map(swaggerQuery || []);
  for (const [name, p] of Object.entries(contract?.parameters || {})) {
    const cur = out.get(name);
    if (!cur) { out.set(name, p); continue; }
    // The Reference data drops a query serializer's min_value/max_value; the source-derived one has them.
    const merged = { ...cur };
    for (const bound of ['minimum', 'maximum']) if (typeof merged[bound] !== 'number' && typeof p[bound] === 'number') merged[bound] = p[bound];
    out.set(name, merged);
  }
  for (const [name, claim] of Object.entries(claims || {})) {
    // A parameter the view reads itself and only a claim names takes its kind from the claimed default
    // (a paginator's page_size 10 is an integer), else a string.
    const d = claim?.default;
    const kind = typeof d === 'number' ? (Number.isInteger(d) ? 'integer' : 'number') : typeof d === 'boolean' ? 'boolean' : 'string';
    const shape = { ...(out.get(name) || { kind, required: false }) };
    if (Array.isArray(claim.enum)) shape.enum = claim.enum;
    for (const bound of ['minimum', 'maximum']) if (typeof claim[bound] === 'number') shape[bound] = claim[bound];
    out.set(name, shape);
  }
  return out;
}

/**
 * Ranges the prose of a numeric query parameter states, in its ParamField or in its Try it
 * `parameters` description ("Results per page, 1 to 500"), against the backend's bounds.
 */
export function compareQueryRanges(page, query) {
  const out = [];
  const described = [
    ...(page.query || []).map((f) => ['query field', f.path, f.description]),
    ...(page.params || []).filter((p) => p?.in === 'query').map((p) => ['Try it parameter', p.name, p.description]),
  ];
  for (const [where, name, text] of described) {
    const shape = query?.get(name);
    if (!shape || !['integer', 'number'].includes(shape.kind)) continue;
    out.push(...compareBounds(`${where} ${name}`, text, shape));
  }
  return out;
}

/**
 * Compare query field requiredness and type words with the backend serializer: each <ParamField
 * query>, and each Try it `parameters` entry with `in: "query"` (its `required` and its `type`).
 * Launch review (DOCS-API-SWEEP fix-round verify, 2026-10-23, finding 2e): a Try it eval_name turned
 * required and a page typed string both passed; only ParamFields were compared.
 */
export function compareQueryFields(fields, query, params = []) {
  const out = [];
  for (const p of params || []) {
    if (p?.in !== 'query' || !p.name) continue;
    const shape = query?.get(p.name);
    if (!shape) continue;
    if (Boolean(p.required) !== Boolean(shape.required)) out.push(`Try it parameter ${p.name}: marked ${p.required ? 'required' : 'optional'}; the backend marks it ${shape.required ? 'required' : 'optional'}`);
    // The panel builds its input from the type (a number box, a true/false menu, else text).
    const word = TYPE_WORDS[shape.kind];
    if (word && p.type && !word.test(p.type)) out.push(`Try it parameter ${p.name}: typed ${JSON.stringify(p.type)}; the backend takes ${shape.kind}`);
  }
  for (const field of fields || []) {
    const shape = query?.get(field.path);
    if (!shape) continue;
    if (!!field.required !== !!shape.required) {
      out.push(`query field ${field.path}: the page marks it ${field.required ? 'required' : 'optional'}; the backend marks it ${shape.required ? 'required' : 'optional'}`);
    }
    const word = TYPE_WORDS[shape.kind];
    if (word && field.type && !word.test(field.type)) {
      out.push(`query field ${field.path}: typed ${JSON.stringify(field.type)}; the backend takes ${shape.kind}`);
    }
  }
  return out;
}
