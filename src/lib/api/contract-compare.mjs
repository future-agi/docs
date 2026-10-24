/**
 * Compare one API endpoint page's claims (src/lib/api/page-contract.mjs) with the backend's
 * contract for that operation (src/lib/api/backend-contract.mjs), plus the evidence file's
 * code-cited exceptions (src/data/api/backend-evidence.json). Pure: no file or network access.
 *
 * Launch-review findings this enforces (r4):
 *   - list-scores, list-items and list-labels documented page_size, which the views refuse with 400;
 *   - 66 pages showed {"data": ..., "status": "success"} or a bare object where the view returns
 *     {"status": true, "result": ...}, and their Response sections listed the same wrong fields.
 */

const PRIMS = new Set(['none', 'any', 'boolean', 'string', 'integer', 'number', 'object', 'file']);

/**
 * An evidence shape in its compact written form as a backend-contract shape:
 * "none" | "any" | "boolean" | "string" | "integer" | "number" | "object" (free-form) | "file" |
 * { "object": { key: compact }, "required": [keys] } | { "array": compact } |
 * { "map": compact } (an object keyed by ids, every value of that shape) |
 * { "schema": "Name", "extra": { key: compact } } (a named backend schema, from `lookup`, with
 * fields the view adds to it).
 * An object or an extra may carry "maybe": [keys] (the keys the code may leave out, evidence-presence.mjs)
 * and "builder": { file, symbol } (the function that builds it); `maybe` becomes the shape's `optional`,
 * which the generator flags "May be absent or null." (ruling 138).
 */
export function parseCompactShape(c, lookup = null) {
  if (typeof c === 'string') {
    if (!PRIMS.has(c)) throw new Error(`unknown shape ${JSON.stringify(c)}`);
    return c === 'object' ? { kind: 'object', props: null, required: [] } : { kind: c };
  }
  if (c && typeof c === 'object' && 'array' in c) return { kind: 'array', items: parseCompactShape(c.array, lookup) };
  if (c && typeof c === 'object' && 'map' in c) return { kind: 'map', values: parseCompactShape(c.map, lookup) };
  if (c && typeof c === 'object' && typeof c.schema === 'string') {
    if (!lookup) throw new Error(`shape ${c.schema}: no backend schemas to look it up in`);
    const base = lookup(c.schema);
    if (!c.extra) return base;
    const extra = Object.fromEntries(Object.entries(c.extra).map(([k, v]) => [k, parseCompactShape(v, lookup)]));
    // The named schema's definition name and the keys it sends only sometimes (response-serializers.mjs)
    // stay; the extra's `maybe` joins them.
    const optional = [...(base.optional || []), ...maybeOf(c, extra)];
    return { ...base, kind: 'object', props: { ...(base.props || {}), ...extra }, required: base.required || [], ...(optional.length ? { optional } : {}) };
  }
  if (c && typeof c === 'object' && c.object && typeof c.object === 'object') {
    const props = Object.fromEntries(Object.entries(c.object).map(([k, v]) => [k, parseCompactShape(v, lookup)]));
    const optional = maybeOf(c, props);
    return { kind: 'object', props, required: Array.isArray(c.required) ? c.required : Object.keys(props), ...(optional.length ? { optional } : {}) };
  }
  throw new Error(`unknown shape ${JSON.stringify(c)}`);
}

/** The keys of `props` a compact object lists in `maybe` (evidence-presence.mjs checks the list). */
const maybeOf = (c, props) => (Array.isArray(c.maybe) ? c.maybe.filter((k) => typeof k === 'string' && k in props) : []);

const kindOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v);

/** Problems with `value` as an instance of `shape`, each prefixed with the JSON path. */
export function compareShape(value, shape, at = 'the example') {
  if (!shape || shape.kind === 'any') return [];
  if (shape.kind === 'none') return value === undefined ? [] : [`${at}: the backend sends no body here`];
  if (value === null) return [];
  const k = kindOf(value);
  if (shape.kind === 'array') {
    if (k !== 'array') return [`${at}: the backend sends an array, the page shows ${k}`];
    return value.flatMap((v, i) => compareShape(v, shape.items, `${at}[${i}]`));
  }
  if (shape.kind === 'map') {
    if (k !== 'object') return [`${at}: the backend sends an object keyed by id, the page shows ${k}`];
    return Object.entries(value).flatMap(([key, v]) => compareShape(v, shape.values, `${at}[${JSON.stringify(key)}]`));
  }
  if (shape.kind === 'object') {
    if (k !== 'object') return [`${at}: the backend sends an object, the page shows ${k}`];
    if (!shape.props) return [];
    const out = [];
    for (const key of Object.keys(value)) {
      if (!(key in shape.props)) out.push(`${at}.${key}: not a field of the backend's response (it has ${Object.keys(shape.props).join(', ')})`);
      else out.push(...compareShape(value[key], shape.props[key], `${at}.${key}`));
    }
    return out;
  }
  if (shape.kind === 'number' && (k === 'integer' || k === 'number')) return [];
  if (k !== shape.kind) return [`${at}: the backend sends ${shape.kind}, the page shows ${k} ${JSON.stringify(value).slice(0, 40)}`];
  return [];
}

/**
 * The envelope GeneralMethods.success_response sends (tfc/utils/general_methods.py): when the backend
 * declares both keys, an example must show both. Other `required` lists are not used: a model
 * serializer's write-only fields are "required" in its response schema too.
 */
export const ENVELOPE_KEYS = Object.freeze(['status', 'result']);
function missingRequired(value, shape, at) {
  if (shape?.kind !== 'object' || !shape.props || kindOf(value) !== 'object') return [];
  if (!ENVELOPE_KEYS.every((k) => k in shape.props)) return [];
  return ENVELOPE_KEYS.filter((r) => !(r in value)).map((r) => `${at}: leaves out ${r}, which the backend always sends`);
}

export const TYPE_WORDS = {
  boolean: /\bboolean\b/i, integer: /\b(integer|number|int)\b/i, number: /\b(number|float|integer)\b/i,
  string: /\b(string|uuid|date|datetime|url)\b/i, array: /(\barray\b|\[\])/i, object: /\b(object|map|dict)\b/i,
  map: /\b(object|map|dict)\b/i, file: /\b(file|binary)\b/i,
};

/**
 * Problems for one page. `page` is readPageContract's result, `op` the backend operation (or
 * undefined: the route check reports a missing route), `ev` the page's evidence entry ({ query,
 * response }) or undefined, `lookup` the backend's named schemas. Returns string[].
 */
export function comparePage(page, op, ev = {}, lookup = null, view = null) {
  const out = [];
  if (!op) return out;
  const prose = page.proseQuery || [];
  if (prose.length || page.query.length) {
    const onlyProse = prose.filter((n) => !page.query.includes(n));
    const onlyTryIt = page.query.filter((n) => !prose.includes(n));
    if (onlyProse.length) out.push(`query parameter(s) ${onlyProse.join(', ')}: in the page text but not in Try it's parameters`);
    if (onlyTryIt.length) out.push(`query parameter(s) ${onlyTryIt.join(', ')}: in Try it's parameters but not in the page text`);
  }
  const documentedQuery = [...new Set([...page.query, ...prose])];
  const accepted = view?.queryContract?.accepted?.length ? new Set(view.queryContract.accepted) : null;
  for (const name of documentedQuery) {
    if (ev.query?.[name]) continue;
    if (accepted) {
      if (!accepted.has(name)) {
        out.push(`query parameter ${name}: the backend query serializer ${view.queryContract.serializer || 'used by the view'} does not accept it; the view answers 400 "Unknown field."`);
      }
      continue;
    }
    const q = op.query.get(name);
    if (!q) out.push(`query parameter ${name}: the backend lists no such parameter for ${op.method} ${op.path}; with a strict query serializer the view answers 400 "Unknown field."`);
    else if (q.paginator) out.push(`query parameter ${name}: only the paginator lists it; a view with a strict query serializer refuses it with 400 unless it passes it to the framework (cite that in the evidence file)`);
  }
  let codes;
  let shapeFor;
  if (ev.response) {
    const shape = parseCompactShape(ev.response.shape, lookup);
    codes = [ev.response.status];
    shapeFor = () => shape;
  } else {
    codes = [...op.responses.keys()];
    shapeFor = (c) => op.responses.get(c);
  }
  const check = (status, value, present, label) => {
    if (!codes.includes(status)) { out.push(`${label}: status ${status}; the backend answers success with ${codes.join(' or ') || 'nothing declared'}`); return; }
    const shape = shapeFor(status);
    if (!present) return;
    out.push(...compareShape(value, shape, label), ...missingRequired(value, shape, label));
  };
  if (page.example.error) out.push(`the responseExample does not evaluate (${page.example.error})`);
  else check(page.status, page.example.value, page.example.present, 'the responseExample');
  for (const b of page.bodies) {
    if (b.error) out.push(`a ${b.status} JSON block does not parse (${b.error})`);
    else check(b.status, b.value, true, `the ${b.status} JSON block`);
  }
  const shape = codes.includes(page.status) ? shapeFor(page.status) : null;
  for (const s of page.sections) {
    if (s.status !== null && s.status !== page.status) out.push(`the Response section says ${s.status}, the response card ${page.status}`);
    out.push(...compareSection(s.fields, page.example, shape));
  }
  return out;
}

export const MISSING = { kind: 'missing' };

/** The shape at a dotted section path ("results.id", "result.labels.{label_id}.name"). */
export function shapeAt(shape, path) {
  let cur = shape;
  for (const seg of path.split('.')) {
    while (cur?.kind === 'array') cur = cur.items;
    if (!cur || cur.kind === 'any') return { kind: 'any' };
    if (cur.kind === 'map') { cur = cur.values; continue; }
    if (cur.kind !== 'object') return MISSING;
    if (!cur.props) return { kind: 'any' };
    if (!(seg in cur.props)) return /^\{.*\}$/.test(seg) ? { kind: 'any' } : MISSING;
    cur = cur.props[seg];
  }
  return cur || { kind: 'any' };
}

/**
 * The Response section's fields, at every depth: each must be a field the backend sends (its
 * declared or cited shape) with a type that does not contradict it. Where that shape names no
 * top-level fields, a top-level field must be a key of the response example. A section may
 * document real fields its example leaves out; it may not document fields that do not exist.
 */
function compareSection(fields, example, shape) {
  const out = [];
  const top = fields.filter((f) => !f.path.includes('.'));
  if (shape?.kind === 'none') {
    if (top.length) out.push(`the Response section lists ${top.map((f) => f.name).join(', ')}; the backend sends no body`);
    return out;
  }
  const root = shape?.kind === 'array' ? shape.items : shape;
  const known = root?.kind === 'object' && root.props;
  const v = example.present && !example.error ? example.value : undefined;
  const ex = kindOf(v) === 'object' ? v : kindOf(v) === 'array' && kindOf(v[0]) === 'object' ? v[0] : null;
  const missing = [];
  for (const f of fields) {
    if (!known && !f.path.includes('.')) {
      if (ex && !(f.name in ex)) out.push(`the Response section lists ${f.name}, which the response example does not have`);
      continue;
    }
    const s = shapeAt(root, f.path);
    if (s.kind === 'missing') { missing.push(f.path); continue; }
    const word = TYPE_WORDS[s.kind];
    if (word && f.type && !word.test(f.type)) out.push(`the Response section types ${f.path} as ${JSON.stringify(f.type)}; the backend sends ${s.kind}`);
  }
  if (missing.length) out.push(`the Response section lists ${missing.join(', ')}, which the backend's response does not have`);
  return out;
}
