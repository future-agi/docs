/**
 * The code facts behind each request field of an API page: the facts the reference generator
 * (templates.mjs) renders into fixed sentences. Per slot (`body.<path>`, `query.<name>`):
 *
 *   values     the values a code enum or validator accepts: a serializer ChoiceField's enum in the
 *              swagger, or a code-cited `enum` claim (a validate_* method, a choices class)
 *   suggested  a choices class nothing validates against (`suggested` claim, re-read under --git)
 *   handled    the values a handler branches on while refusing nothing (`handled` claim: a list, or
 *              a map from the keys of one JSON parameter to their values)
 *   default    the serializer default in the swagger, or a code-cited `default` claim
 *   maxLength  the serializer's max_length, from the swagger
 *   ignored    the handler never reads the field: its body contract is complete and reads neither
 *              the field nor a key under it (backend-views.json bodyContract), or a code-cited
 *              `ignored: true` claim where the contract is incomplete
 *   use        for an ignored field, the documented field that carries the value instead (`use`)
 *
 * The facts come from the same sources the request checks use (request-contract.mjs, query-compare.mjs,
 * backend-views.json, src/data/api/backend-evidence.json); this module only gathers them.
 */
import { parseCompactShape } from './contract-compare.mjs';
import { applyRequestClaims, fieldAt, queryShapes } from './request-compare.mjs';

const DRF = 'rest_framework';
const under = (path, parts = []) => parts.some((p) => path === p || path.startsWith(`${p}.`));
const enumOf = (shape) => (Array.isArray(shape?.enum) ? shape.enum : Array.isArray(shape?.items?.enum) ? shape.items.enum : null);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);

/** The body shape the page is compared with (request-compare.mjs compareRequest uses the same rule). */
export function bodyShapeOf(req, ev = {}, view = null, lookup = null) {
  const guessed = !ev.body && view?.kind === 'action' && !view.bodyDeclared && view.handlerFrom !== DRF;
  const base = ev.body ? parseCompactShape(ev.body.shape, lookup) : guessed ? null : req?.body || null;
  return base ? applyRequestClaims(base, ev.claims?.body || {}) : null;
}

/** The documented body fields the handler never reads (its body contract is complete). */
export function unreadFields(fields, contract) {
  if (!contract?.complete) return new Set();
  const paths = (fields || []).map((f) => f.path);
  const out = new Set();
  for (const path of paths) {
    if (paths.some((p) => p.startsWith(`${path}.`))) continue;
    if (contract.reads.includes(path) || contract.reads.some((r) => r.startsWith(`${path}.`))) continue;
    if (under(path, contract.opaque)) continue;
    out.add(path);
  }
  return out;
}

function factsOf(shape, claim = {}) {
  const f = {};
  if (Array.isArray(claim.suggested)) f.suggested = claim.suggested;
  else if (Array.isArray(claim.handled) || (claim.handled && typeof claim.handled === 'object')) f.handled = claim.handled;
  else if (enumOf(shape)) f.values = enumOf(shape);
  // A code-cited enum on a field the backend shape does not reach (a key inside a JSONField list).
  else if (Array.isArray(claim.enum)) f.values = claim.enum;
  if (shape && own(shape, 'default')) f.default = shape.default;
  else if (own(claim, 'default')) f.default = claim.default;
  if (typeof shape?.maxLength === 'number') f.maxLength = shape.maxLength;
  return f;
}

/**
 * Map(slot -> facts) for one page, and the problems in the facts themselves (a `use` that points
 * nowhere, a read claim on a field the contract proves unread). `page` is readContractPages' entry.
 */
export function pageFacts(page, req, ev = {}, view = null, lookup = null) {
  const facts = new Map();
  const problems = [];
  const request = page.request;
  if (!request) return { facts, problems };
  const claims = ev.claims || {};
  const body = bodyShapeOf(req, ev, view, lookup);
  const unread = unreadFields(request.body, view?.bodyContract);
  for (const field of request.body || []) {
    const claim = claims.body?.[field.path] || {};
    const found = body ? fieldAt(body, field.path) : { missing: true };
    const f = factsOf(found.missing ? null : found.shape, claim);
    if (unread.has(field.path) || claim.ignored === true) {
      if (claim.read === true) problems.push(`claims.body.${field.path}: says read, but ${view?.symbol || 'the handler'}'s complete body contract does not read it`);
      f.ignored = true;
    }
    if (claim.use) {
      const target = (request.body || []).find((x) => x.path === claim.use);
      if (!f.ignored) problems.push(`claims.body.${field.path}: use is only for a field the handler ignores`);
      else if (!target) problems.push(`claims.body.${field.path}: use names ${claim.use}, which the page does not document`);
      else if (unread.has(claim.use)) problems.push(`claims.body.${field.path}: use names ${claim.use}, which the handler does not read either`);
      else f.use = claim.use;
    }
    facts.set(`body.${field.path}`, f);
  }
  const query = queryShapes(req?.query, view?.queryContract, claims.query);
  for (const field of request.query || []) {
    facts.set(`query.${field.path}`, factsOf(query.get(field.path) || null, claims.query?.[field.path] || {}));
  }
  return { facts, problems };
}
