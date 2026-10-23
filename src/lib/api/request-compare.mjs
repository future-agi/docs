/**
 * Compare one API endpoint page's request-side claims (src/lib/api/page-request.mjs) with the
 * backend: the request body the view accepts and the status codes it can answer with
 * (src/lib/api/request-contract.mjs), the authentication the view requires (src/data/api/
 * backend-views.json, resolved from the Django URLconf), and the evidence file's code-cited
 * corrections (src/data/api/backend-evidence.json). Pure: no file or network access.
 *
 * Framework status codes. A page may name these without the view declaring them, because a layer
 * every API view runs through sends them (origin/dev, futureagi/):
 *   401  accounts/authentication.py APIKeyAuthentication.authenticate_header returns "ApiKey", so
 *        DRF answers a wrong key pair (AuthenticationFailed) and, on a view whose permission_classes
 *        require a user, a missing one (NotAuthenticated) with 401. Allowed only where the view
 *        requires authentication.
 *   403  APIKeyAuthentication._set_workspace_context raises PermissionDenied when the key's user
 *        cannot reach the workspace, or may not write to it (POST, PUT, PATCH, DELETE).
 *   500  an exception no handler catches; custom_exception_handler leaves non-DRF exceptions to
 *        Django, which answers 500.
 *   400  where the handler is decorated with @validated_request(request_serializer=... or
 *        query_serializer=...) (tfc/utils/api_contracts.py prepare_request answers a failed
 *        validation with gm.bad_request), or is DRF's own create/update/partial_update
 *        (serializer.is_valid(raise_exception=True)).
 *   404  where the handler is DRF's own retrieve/update/partial_update/destroy (get_object() raises
 *        Http404).
 * Every other code (409, 429, a 404 from a handler the view wrote, ...) must be declared by the view
 * or cited in the evidence. backend-views.json says which handler serves the page and where it is
 * defined; a PATCH served by DRF's partial_update, or validated with partial_request_validation=True,
 * requires no field.
 */
import { TYPE_WORDS, parseCompactShape } from './contract-compare.mjs';
import { IGNORED_SAYS, compareBodyClaimText, compareClaimRanges, compareEnumTokens, compareRanges, compareSampleRules, enumOf } from './prose-claims.mjs';
import { compareValueLists } from './value-lists.mjs';
import { compareRequirements } from './requirement-claims.mjs';
import { compareIgnoredReads } from './ignored-claims.mjs';
import { compareQueryFields, compareQueryRanges, queryShapes } from './query-compare.mjs';

export { compareQueryFields, compareQueryRanges, queryShapes };

const DRF = 'rest_framework';

/** The status codes a page may name for this view without a declaration or a citation. */
export function frameworkStatuses(view) {
  const codes = new Set([403, 500]);
  if (!view || view.auth?.required !== false) codes.add(401);
  const v = view?.validates;
  if (v?.strict && (v.request || v.query)) codes.add(400);
  if (view?.handlerFrom === DRF) {
    if (['create', 'update', 'partial_update'].includes(view.handler)) codes.add(400);
    if (['retrieve', 'update', 'partial_update', 'destroy'].includes(view.handler)) codes.add(404);
  }
  return codes;
}

/** Whether the view validates its body with partial=True, so no field is required. */
export const isPartial = (view) => (view?.handlerFrom === DRF && view.handler === 'partial_update')
  || view?.validates?.partial === true || view?.scan?.partial === true;
export const AUTH_HEADERS = Object.freeze(['X-Api-Key', 'X-Secret-Key']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const kindOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v);

/** The field at a dotted path in a request shape: { shape, parent, key } or { missing: segment }. */
export function fieldAt(shape, path) {
  let cur = shape;
  let parent = null;
  let key = null;
  for (const seg of path.split('.')) {
    while (cur?.kind === 'array') cur = cur.items;
    if (!cur || cur.kind === 'any') return { shape: { kind: 'any' }, parent: null, key: seg };
    if (cur.kind === 'map') { parent = null; key = seg; cur = cur.values; continue; }
    if (cur.kind !== 'object' || !cur.props) return { missing: seg };
    if (!(seg in cur.props)) return { missing: seg };
    parent = cur;
    key = seg;
    cur = cur.props[seg];
  }
  return { shape: cur || { kind: 'any' }, parent, key };
}

function cloneShape(shape) {
  if (!shape || typeof shape !== 'object') return shape;
  const out = { ...shape };
  if (shape.props) out.props = Object.fromEntries(Object.entries(shape.props).map(([k, v]) => [k, cloneShape(v)]));
  if (shape.items) out.items = cloneShape(shape.items);
  if (shape.values) out.values = cloneShape(shape.values);
  return out;
}

/** Apply code-cited runtime request facts that swagger cannot express (for example validation in validate()). */
export function applyRequestClaims(shape, claims = {}) {
  let out = cloneShape(shape);
  for (const [path, claim] of Object.entries(claims || {})) {
    const segments = path.split('.');
    const apply = (node, index) => {
      if (!node || node.kind === 'any') return node;
      if (node.kind === 'array') return { ...node, items: apply(node.items, index) };
      if (node.kind === 'map') return { ...node, values: apply(node.values, index) };
      if (node.kind !== 'object' || !node.props) return node;
      const key = segments[index];
      if (!(key in node.props)) return node;
      const props = { ...node.props };
      if (index === segments.length - 1) {
        const field = { ...props[key] };
        if (Object.prototype.hasOwnProperty.call(claim, 'default')) field.default = claim.default;
        if (Array.isArray(claim.enum)) {
          if (field.kind === 'array') field.items = { ...(field.items || { kind: 'string' }), enum: claim.enum };
          else field.enum = claim.enum;
        }
        for (const bound of ['minimum', 'maximum']) if (typeof claim[bound] === 'number') field[bound] = claim[bound];
        // A ListField(allow_empty=False) or a validate_* that refuses [] (the swagger has no minItems).
        if (Number.isInteger(claim.minItems)) field.minItems = claim.minItems;
        props[key] = field;
        let required = [...(node.required || [])];
        if (claim.required === true && !required.includes(key)) required.push(key);
        if (claim.required === false) required = required.filter((value) => value !== key);
        return { ...node, props, required };
      }
      props[key] = apply(props[key], index + 1);
      return { ...node, props };
    };
    out = apply(out, 0);
  }
  return out;
}

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const claimMap = (page, kind) => new Map((page.claims || [])
  .filter((field) => field.kind === kind && field.claim)
  .map((field) => [field.path, field]));

/** Compare documented request defaults and enum prose with serializer metadata. */
export function compareRequestClaims(page, shape, fallback = null, kind = 'body') {
  const out = [];
  for (const field of claimMap(page, kind).values()) {
    const r = kind === 'body' ? fieldAt(shape, field.path) : { shape: shape?.get(field.path) };
    const fallbackField = fallback
      ? kind === 'body' ? fieldAt(fallback, field.path) : { shape: fallback?.get(field.path) }
      : null;
    if (r.missing || !r.shape) continue;
    const claim = field.claim;
    const backendDefault = Object.prototype.hasOwnProperty.call(r.shape, 'default')
      ? r.shape.default
      : fallbackField?.shape?.default;
    const backendEnum = enumOf(r.shape) || enumOf(fallbackField?.shape);
    if (claim.defaults) out.push(`${kind} field ${field.path}: states two defaults, ${claim.defaults.map((v) => JSON.stringify(v)).join(' and ')}`);
    if (claim.defaultTwice === 'prose') out.push(`${kind} field ${field.path}: states its default twice in its description; keep one`);
    else if (claim.defaultTwice) out.push(`${kind} field ${field.path}: states its default twice (the default= attribute already renders "Defaults to ${claim.default}"); keep one`);
    if (Object.prototype.hasOwnProperty.call(claim, 'default') && backendDefault !== undefined && !sameValue(claim.default, backendDefault)) {
      out.push(`${kind} field ${field.path}: documents default ${JSON.stringify(claim.default)}, but the backend default is ${JSON.stringify(backendDefault)}`);
    }
    if (Array.isArray(claim.enum) && Array.isArray(backendEnum) && !sameValue([...claim.enum].sort(), [...backendEnum].sort())) {
      out.push(`${kind} field ${field.path}: documents values ${claim.enum.join(', ')}, but the backend accepts ${backendEnum.join(', ')}`);
    }
  }
  return out;
}

/** Problems with a value Try it sends, as an instance of a request shape (`partial`: no field is required). */
export function compareRequestValue(value, shape, at, partial = false) {
  if (!shape || shape.kind === 'any' || value === undefined) return [];
  const k = kindOf(value);
  const out = [];
  if (shape.readOnly) return [`${at}: read-only in the backend's serializer, so the view ignores it`];
  if (value === null) return [];
  if (shape.kind === 'file') return k === 'string' ? [] : [`${at}: the backend takes a file here`];
  if (shape.kind === 'array') {
    if (k !== 'array') return [`${at}: the backend takes an array, Try it sends ${k}`];
    // A ListField(allow_empty=False) is minItems 1 in the swagger (the Reference data drops it).
    if (typeof shape.minItems === 'number' && value.length < shape.minItems) return [`${at}: sends ${value.length} item(s); the backend requires at least ${shape.minItems} (Send gets 400)`];
    return value.flatMap((v, i) => compareRequestValue(v, shape.items, `${at}[${i}]`, partial));
  }
  if (shape.kind === 'map') {
    if (k !== 'object') return [`${at}: the backend takes an object, Try it sends ${k}`];
    return Object.entries(value).flatMap(([key, v]) => compareRequestValue(v, shape.values, `${at}.${key}`, partial));
  }
  if (shape.kind === 'object') {
    if (k !== 'object') return [`${at}: the backend takes an object, Try it sends ${k}`];
    if (!shape.props) return [];
    for (const key of Object.keys(value)) {
      if (!(key in shape.props)) out.push(`${at}.${key}: not a field of the backend's request serializer (it reads ${Object.keys(shape.props).filter((p) => !shape.props[p].readOnly).join(', ')})`);
      else out.push(...compareRequestValue(value[key], shape.props[key], `${at}.${key}`, partial));
    }
    if (!partial) for (const r of shape.required || []) if (!(r in value) && !shape.props[r]?.readOnly) out.push(`${at}: leaves out ${r}, which the backend requires (Send gets 400)`);
    return out;
  }
  if (shape.kind === 'number' && (k === 'integer' || k === 'number')) {
    if (typeof shape.minimum === 'number' && value < shape.minimum) return [`${at}: ${JSON.stringify(value)} is below the backend minimum ${shape.minimum}`];
    if (typeof shape.maximum === 'number' && value > shape.maximum) return [`${at}: ${JSON.stringify(value)} is above the backend maximum ${shape.maximum}`];
    return [];
  }
  if (k !== shape.kind) return [`${at}: the backend takes ${shape.kind}, Try it sends ${k} ${JSON.stringify(value).slice(0, 40)}`];
  if ((shape.kind === 'integer' || shape.kind === 'number') && typeof shape.minimum === 'number' && value < shape.minimum) return [`${at}: ${JSON.stringify(value)} is below the backend minimum ${shape.minimum}`];
  if ((shape.kind === 'integer' || shape.kind === 'number') && typeof shape.maximum === 'number' && value > shape.maximum) return [`${at}: ${JSON.stringify(value)} is above the backend maximum ${shape.maximum}`];
  if (shape.format === 'uuid' && !UUID.test(value)) return [`${at}: ${JSON.stringify(value)} is not a UUID; the backend's UUIDField answers it with 400`];
  if (shape.enum && !shape.enum.includes(value)) return [`${at}: ${JSON.stringify(value)} is not one of ${shape.enum.join(', ')}`];
  return [];
}

/** Problems with the body fields the page documents, against the backend's request shape. */
export function compareBodyFields(fields, shape, partial = false) {
  const out = [];
  const documented = new Set(fields.map((f) => f.path));
  for (const f of fields) {
    const r = fieldAt(shape, f.path);
    if (r.missing) { out.push(`body field ${f.path}: the backend's request serializer has no field ${r.missing}`); continue; }
    if (r.shape.readOnly) { out.push(`body field ${f.path}: read-only in the backend's serializer, so the view ignores it`); continue; }
    if (r.parent?.required) {
      const req = r.parent.required.includes(r.key);
      if (req && !f.required && !partial) out.push(`body field ${f.path}: the backend requires it; the page marks it optional`);
      if (!req && f.required) out.push(`body field ${f.path}: the page marks it required; the backend has it optional`);
    }
    const word = TYPE_WORDS[r.shape.kind];
    if (word && f.type && !word.test(f.type)) out.push(`body field ${f.path}: typed ${JSON.stringify(f.type)}; the backend takes ${r.shape.kind}`);
    // A JSON object field (JSONField, DictField) typed as a scalar: the serializer's schema says object.
    if (r.shape.kind === 'any' && r.shape.declared === 'object' && f.type && !JSON_WORDS.test(f.type) && SCALAR_WORDS.test(f.type)) {
      out.push(`body field ${f.path}: typed ${JSON.stringify(f.type)}; the backend's serializer declares a JSON object (JSONField or DictField)`);
    }
  }
  const root = shape?.kind === 'object' && !partial ? shape : null;
  for (const req of root?.required || []) {
    if (!documented.has(req) && !root.props[req]?.readOnly) out.push(`body field ${req}: the backend requires it and the page does not document it`);
  }
  return out;
}

const JSON_WORDS = /\b(?:object|json|map|dict|array|any)\b|\[\]/i;
const SCALAR_WORDS = /\b(?:string|integer|number|float|boolean|uuid|date|datetime|url)\b/i;

const under = (path, prefixes = []) => prefixes.some((p) => path === p || path.startsWith(`${p}.`));

/**
 * Compare the fields a custom handler reads after serializer validation with page documentation. A
 * field under an `opaque` part (handed whole to other code) counts as read. A field the handler does
 * not read may stand on the page only when its description says so (IGNORED_SAYS: "ignored", "does
 * not change ...").
 */
export function compareBodyReads(fields, contract) {
  if (!contract?.complete) return [];
  const documented = new Set((fields || []).map((field) => field.path));
  const structural = new Set((fields || []).filter((field) => [...documented].some((p) => p.startsWith(`${field.path}.`))).map((field) => field.path));
  const leaves = contract.reads.filter((path) => !contract.reads.some((other) => other !== path && other.startsWith(`${path}.`)));
  const out = [];
  for (const field of fields || []) {
    if (structural.has(field.path) || contract.reads.includes(field.path) || contract.reads.some((read) => read.startsWith(`${field.path}.`))) continue;
    if (under(field.path, contract.opaque) || leaves.includes(field.path) || IGNORED_SAYS.test(field.description || '')) continue;
    out.push(`body field ${field.path}: the serializer accepts it, but the handler does not read it (say so on the page, or remove it)`);
  }
  return out;
}

/**
 * A custom handler whose body contract is incomplete (the reader lost the body somewhere) still has
 * the keys some followed code reads by name (backend-views.json `bodySeen`). A documented field
 * outside them, and outside any seen part, must cite the code that reads it: `claims.body.<path>`
 * with `read: true` and a proof (re-read under --git). Launch review (r4 docs r3 verify3, P2):
 * createscenario's add_persona_automatically passed because the page had no contract at all.
 */
export function compareUnseenReads(fields, view, claims = {}) {
  if (view?.bodyContract?.complete || !Array.isArray(view?.bodySeen)) return [];
  const seen = view.bodySeen;
  const documented = (fields || []).map((field) => field.path);
  const out = [];
  for (const field of fields || []) {
    if (documented.some((p) => p.startsWith(`${field.path}.`))) continue;
    const covered = seen.some((r) => r === field.path || r.startsWith(`${field.path}.`) || field.path.startsWith(`${r}.`));
    if (covered || claims[field.path]?.read === true) continue;
    out.push(`body field ${field.path}: no code the reader follows reads it by name (${view.symbol}'s body contract is incomplete); cite the code that reads it in claims.body.${field.path} (read: true, with proof), or remove it`);
  }
  return out;
}

/** Compare the actual Try it payload with the keys a custom handler reads. */
export function compareBodyReadValue(value, contract, at = "Try it's request body") {
  if (!contract?.complete || !value || typeof value !== 'object' || Array.isArray(value)) return [];
  const out = [];
  const walk = (node, prefix) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    for (const [key, child] of Object.entries(node)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (under(path, contract.opaque)) continue;
      const exact = contract.reads.includes(path);
      const nested = contract.reads.some((read) => read.startsWith(`${path}.`));
      if (!exact && !nested) out.push(`${at}.${path}: the handler does not read this value`);
      else if (nested && child && typeof child === 'object' && !Array.isArray(child)) walk(child, path);
    }
  };
  walk(value, '');
  return out;
}

/**
 * Problems for one page. `page` is readPageRequest's result; `req` the backend's request contract
 * for the operation (undefined: the route check reports the missing route); `ev` the page's evidence
 * entry; `view` the page's backend-views.json entry with `auth` ({ required, why }) added, or null
 * when the page has no entry there; `lookup` the backend's named schemas (for an evidence body shape).
 */
export function compareRequest(page, req, ev = {}, view = null, lookup = null) {
  const auth = view?.auth ?? null;
  const partial = isPartial(view);
  const out = [];
  if (!req) return out;
  for (const note of page.unchecked) out.push(note);

  // Body. A router @action whose decorator names no request body is documented by drf-yasg with
  // the viewset's serializer_class, which is not what the action reads (check-config-exists: the
  // swagger lists CustomEvalConfig's fields; the view reads project_name and eval_tags), so its body
  // is compared only with a cited shape.
  const guessed = !ev.body && view?.kind === 'action' && !view.bodyDeclared && view.handlerFrom !== DRF;
  const baseBody = ev.body ? parseCompactShape(ev.body.shape, lookup) : guessed ? null : req.body;
  const body = baseBody ? applyRequestClaims(baseBody, ev.claims?.body || {}) : baseBody;
  const multipart = ev.body ? ev.body.multipart === true : req.multipart;
  const sent = page.sample.present || page.hidden.present;
  if (page.sample.error) out.push(`the requestBody does not evaluate (${page.sample.error})`);
  if (page.hidden.error) out.push(`the hiddenFields do not evaluate (${page.hidden.error})`);
  if (!body && (page.body.length || sent)) {
    out.push(guessed
      ? `the page documents a request body; ${view.symbol} is a router action whose decorator names none (swagger shows the viewset's serializer_class), so cite what it reads in the evidence file`
      : `the page documents a request body; the backend declares none for this operation (cite the view in the evidence file if it reads one)`);
  } else if (body) {
    out.push(...compareBodyFields(page.body, body, partial));
    out.push(...compareBodyReads(page.body, view?.bodyContract));
    out.push(...compareUnseenReads(page.body, view, ev.claims?.body || {}));
    out.push(...compareIgnoredReads(page.body, view, ev.claims?.body || {}));
    out.push(...compareBodyReadValue({ ...(page.sample.value || {}), ...(page.hidden.value || {}) }, view?.bodyContract));
    out.push(...compareRequestClaims(page, body, req.body));
    if (sent && !page.sample.error && !page.hidden.error) {
      const value = { ...(page.sample.value || {}), ...(page.hidden.value || {}) };
      out.push(...compareRequestValue(value, body, 'Try it\'s request body', partial));
      const documented = new Set(page.body.map((f) => f.path.split('.')[0]));
      const undocumented = Object.keys(page.sample.value || {}).filter((k) => !documented.has(k));
      if (undocumented.length) out.push(`Try it sends ${undocumented.join(', ')}, which the page does not document`);
    }
    if (multipart !== page.multipart && (page.body.length || sent)) {
      out.push(`content type: the backend reads ${multipart ? 'multipart/form-data' : 'JSON'}, the page sends ${page.multipart ? 'multipart/form-data' : 'JSON'}`);
    }
  }
  const query = queryShapes(req.query, view?.queryContract, ev.claims?.query);
  out.push(...compareQueryFields(page.query, query));
  out.push(...compareQueryRanges(page, query));
  out.push(...compareRequestClaims(page, query, null, 'query'));
  const fieldNames = new Set([...page.body.map((f) => f.path), ...page.body.map((f) => f.name), ...page.query.map((f) => f.path), ...(page.identifiers || [])]);
  const bodyShape = (f) => (body ? (fieldAt(body, f.path).shape ?? null) : null);
  out.push(...compareEnumTokens(page.body, bodyShape, fieldNames));
  out.push(...compareEnumTokens(page.query, (f) => query.get(f.path) || null, fieldNames));
  out.push(...compareValueLists(page.body, bodyShape, (f) => ev.claims?.body?.[f.path] || null, fieldNames));
  out.push(...compareValueLists(page.query, (f) => query.get(f.path) || null, (f) => ev.claims?.query?.[f.path] || null, fieldNames));
  out.push(...compareRanges(page, bodyShape));
  out.push(...compareClaimRanges(page, ev));
  out.push(...compareBodyClaimText(page.body, ev.claims?.body || {}));
  out.push(...compareSampleRules(page, ev));
  const tryItQuery = (page.params || []).filter((p) => p.in === 'query').map((p) => ({ kind: 'query', path: p.name, description: p.description }));
  out.push(...compareRequirements([...page.body, ...page.query, ...tryItQuery], (f) => ev.claims?.[f.kind]?.[f.path] || null, { source: page.source, requirements: ev.requirements }));

  // Every status the handler can send is part of the public contract, not only statuses the page names.
  // A code the scan reaches but the view cannot send is waived only by a cited `sent: false` (the
  // review_workflow gate: check_ee_feature returns early for a feature that needs no license).
  const scanned = new Set(view?.scan?.sends || []);
  for (const code of scanned) {
    if (code >= 400 && !page.statuses.includes(code) && !('sent' in (ev.statuses?.[code] || {}))) {
      out.push(`status ${code}: the handler can send it, but the page does not document it`);
    }
  }

  // Authentication.
  const names = page.auth.map((h) => h.name);
  const missing = AUTH_HEADERS.filter((h) => !names.includes(h));
  const extra = names.filter((h) => !AUTH_HEADERS.includes(h));
  if (missing.length) out.push(`authentication: the page does not name ${missing.join(', ')}`);
  if (extra.length) out.push(`authentication: ${extra.join(', ')} is not a header the backend reads (APIKeyAuthentication reads X-Api-Key and X-Secret-Key)`);
  if (!auth) out.push('authentication: no entry in src/data/api/backend-views.json, so what the view requires is unknown');
  else {
    for (const h of page.auth) {
      if (AUTH_HEADERS.includes(h.name) && h.required !== auth.required) {
        out.push(`authentication: the page marks ${h.name} ${h.required ? 'required' : 'optional'}; ${auth.why}`);
      }
    }
  }

  // Status codes: the handler's scanned code (backend-views.json `scan`) is the evidence where there
  // is one; a DRF-defined handler falls back to the declared responses and the framework rules.
  const cited = ev.statuses || {};
  const framework = frameworkStatuses(view);
  const scan = view?.scan ?? null;
  const at = view ? `${view.symbol}${view.symbol.includes('.') ? '' : `.${view.handler}`}` : 'the view';
  for (const code of page.statuses) {
    const c = cited[code];
    if (c?.sent === false) { out.push(`status ${code}: the view does not send it (${c.why})`); continue; }
    if (code === 401 && auth && !auth.required) { out.push(`status 401: the view requires no authentication, so a missing key is not refused (${auth.why})`); continue; }
    if (c?.sent === true || framework.has(code)) continue;
    if (scan ? scan.sends.includes(code) : req.statuses.has(code)) continue;
    if (scan?.swallowed.includes(code)) {
      out.push(`status ${code}: ${at} raises it inside a try whose broad except answers instead, so the reader never gets ${code}`);
    } else if (req.statuses.has(code)) {
      out.push(`status ${code}: only the declared responses list it; no code in ${at} sends it (cite the code that does in the evidence file)`);
    } else {
      const declared = [...req.statuses].filter((s) => s >= 300).sort((a, b) => a - b);
      out.push(`status ${code}: ${at} neither sends nor declares it (it declares ${declared.join(', ') || 'no error code'})`);
    }
  }
  return out;
}
