/**
 * The backend's declared request contract per operation, and the status codes it declares: what
 * body it accepts (the request serializer behind @validated_request, as drf-yasg writes it into the
 * platform swagger, api_contracts/openapi/swagger.json), in which content type, and which response
 * codes the view lists. Read from that swagger (Swagger 2) or from the site's REST Reference data,
 * which is the same swagger at the commit reference.lock.json pins. backend-contract.mjs reads the
 * query parameters and the 2xx response shapes from the same documents.
 *
 * A request shape is a backend-contract shape with three more facts a request needs:
 *   - a property's `readOnly: true`: a model serializer lists its read-only fields in the request
 *     schema too, but the view ignores them when they are sent (create-queue's project);
 *   - a string's `format` ('uuid', 'date-time', ...): a UUIDField refuses "row-uuid" with 400;
 *   - a string's `enum`: a ChoiceField refuses any other value with 400;
 *   - a field's `default`: the serializer's default, used to verify prose claims when it is
 *     represented in the generated contract.
 * `required` lists come from the request serializer's required=True fields, so they are facts
 * here (unlike in a response schema, where a model serializer marks write-only fields required).
 *
 * Statuses: every code the operation lists in its responses, without `default` (the generic error
 * entry ManagementAPIAutoSchema adds to every operation, which declares nothing in particular).
 * A declared code is the view's own claim; the evidence file (src/data/api/backend-evidence.json)
 * corrects it where the view's code does otherwise (a shared error-response set that lists 404 for
 * a view whose broad `except` answers a missing row with 500).
 */
import { opKey } from './backend-contract.mjs';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const PRIMITIVE = new Set(['boolean', 'string', 'integer', 'number']);

/** Map(opKey -> { body: shape | null, multipart: boolean, statuses: Set<number> }). */
export function requestsFromSwagger(doc) {
  const defs = doc?.definitions || {};
  const base = doc?.basePath && doc.basePath !== '/' ? doc.basePath : '';
  const out = new Map();
  for (const [p, ops] of Object.entries(doc?.paths || {})) {
    const common = Array.isArray(ops.parameters) ? ops.parameters : [];
    for (const m of METHODS) {
      const op = ops[m];
      if (!op) continue;
      const params = [...common, ...(op.parameters || [])];
      const bodyParam = params.find((x) => x?.in === 'body');
      const form = params.filter((x) => x?.in === 'formData');
      let body = null;
      if (bodyParam) body = swaggerRequestShape(bodyParam.schema, defs, 0);
      else if (form.length) {
        body = {
          kind: 'object',
          props: Object.fromEntries(form.map((x) => [x.name, swaggerRequestShape(x.type === 'file' ? { type: 'file' } : x, defs, 0)])),
          required: form.filter((x) => x.required).map((x) => x.name),
        };
      }
      const query = new Map(params.filter((param) => param?.in === 'query')
        .map((param) => [param.name, { ...swaggerRequestShape(param, defs, 0), required: param.required === true }]));
      out.set(opKey(m, base + p), {
        body,
        query,
        multipart: form.length > 0,
        statuses: declaredStatuses(Object.keys(op.responses || {})),
      });
    }
  }
  return out;
}

function declaredStatuses(codes) {
  return new Set(codes.filter((c) => /^\d{3}$/.test(c)).map(Number));
}

function schemaMetadata(s) {
  const metadata = {};
  if (Object.prototype.hasOwnProperty.call(s, 'default')) metadata.default = s.default;
  if (Array.isArray(s.enum) && s.enum.length) metadata.enum = s.enum;
  for (const key of ['minimum', 'maximum', 'minLength', 'maxLength', 'minItems']) {
    if (typeof s[key] === 'number') metadata[key] = s[key];
  }
  return metadata;
}

function swaggerRequestShape(s, defs, depth) {
  if (!s || typeof s !== 'object' || depth > 12) return { kind: 'any' };
  if (s.$ref) {
    const resolved = swaggerRequestShape(defs[s.$ref.split('/').pop()], defs, depth + 1);
    return s.readOnly ? { ...resolved, readOnly: true } : resolved;
  }
  const flags = { ...schemaMetadata(s), ...(s.readOnly ? { readOnly: true } : {}) };
  if (Array.isArray(s.allOf)) {
    const props = {};
    const required = [];
    for (const part of s.allOf) {
      const sub = swaggerRequestShape(part, defs, depth + 1);
      Object.assign(props, sub.props || {});
      required.push(...(sub.required || []));
    }
    return { kind: 'object', props, required, ...flags };
  }
  if (s.type === 'array') return { kind: 'array', items: s.items ? swaggerRequestShape(s.items, defs, depth + 1) : null, ...flags };
  if (s.type === 'object' || s.properties) {
    const entries = Object.entries(s.properties || {});
    if (!entries.length) {
      if (s.additionalProperties && typeof s.additionalProperties === 'object') {
        return { kind: 'map', values: swaggerRequestShape(s.additionalProperties, defs, depth + 1), ...flags };
      }
      // A bare `type: object` (a JSONField or DictField the platform's generator does not mark):
      // `declared` keeps the word, so a page cannot type it as a scalar. The generator marks the
      // fields that take more (x-json-value: any JSON value; x-string-or-object; x-one-of), and the
      // REST Reference data drops those marks, so this is read from a swagger only (--git, --platform).
      const marked = s['x-json-value'] || s['x-string-or-object'] || s['x-string-or-array'] || s['x-one-of'];
      return { kind: 'any', ...(marked ? {} : { declared: 'object' }), ...flags };
    }
    const props = Object.fromEntries(entries.map(([k, v]) => [k, swaggerRequestShape(v, defs, depth + 1)]));
    return { kind: 'object', props, required: Array.isArray(s.required) ? s.required : [], ...flags };
  }
  if (s.type === 'file') return { kind: 'file', ...flags };
  if (PRIMITIVE.has(s.type)) {
    const shape = { kind: s.type, ...flags };
    if (s.type === 'string' && s.format) shape.format = s.format;
    return shape;
  }
  return { kind: 'any', ...flags };
}

/** The same Map from the REST Reference data (src/data/reference/rest/futureagi.json). */
export function requestsFromReference(data) {
  const schemas = new Map();
  for (const s of data?.symbols || []) if (s.kind === 'schema') schemas.set(s.id, s);
  const out = new Map();
  for (const s of data?.symbols || []) {
    if (s.kind !== 'operation' || !s.rest?.path) continue;
    const rb = s.rest.requestBody;
    let body = null;
    if (rb?.schema) body = referenceRequestShape(rb.schema, schemas, 0);
    const query = new Map((s.rest.parameters || [])
      .filter((param) => param?.in === 'query')
      .map((param) => [param.name, { ...referenceParameterShape(param, schemas), required: param.required === true }]));
    out.set(opKey(s.rest.method, s.rest.path), {
      body,
      query,
      multipart: /multipart/.test(rb?.contentType || ''),
      statuses: declaredStatuses((s.rest.responses || []).map((r) => String(r.status))),
    });
  }
  return out;
}

function referenceParameterShape(param, schemas) {
  let shape = referenceRequestShape(param.type || { text: 'any' }, schemas, 0);
  shape = applyReferenceMetadata(shape, param);
  if (Object.prototype.hasOwnProperty.call(param, 'default')) shape.default = referenceDefault(param.default);
  return shape;
}

function applyReferenceMetadata(shape, source) {
  const text = String(source?.doc?.markdown || source?.doc?.summary || '');
  const metadata = { ...shape };
  for (const [key, re] of [
    ['minimum', /\bminimum:\s*(-?\d+(?:\.\d+)?)/i],
    ['maximum', /\bmaximum:\s*(-?\d+(?:\.\d+)?)/i],
    ['minLength', /\bminLength:\s*(\d+)/i],
    ['maxLength', /\bmaxLength:\s*(\d+)/i],
  ]) {
    const match = re.exec(text);
    if (match) metadata[key] = Number(match[1]);
  }
  return metadata;
}

/** A Reference type ({ text, refs }) as a request shape. */
export function referenceRequestShape(type, schemas, depth) {
  const text = String(type?.text || '').trim();
  if (depth > 12) return { kind: 'any' };
  if (text.endsWith('[]')) {
    return { kind: 'array', items: referenceRequestShape({ text: text.slice(0, -2), refs: type.refs }, schemas, depth + 1) };
  }
  const map = /^map<string,\s*(.+)>$/.exec(text);
  if (map) return { kind: 'map', values: referenceRequestShape({ text: map[1], refs: type.refs }, schemas, depth + 1) };
  const ref = (type?.refs || []).find((r) => schemas.has(r.target) && schemas.get(r.target).name === text);
  if (ref) return membersShape(schemas.get(ref.target).members || [], schemas, depth);
  if (text.startsWith('{') && text.endsWith('}')) return inlineObjectShape(text, schemas, depth);
  if (text === 'object' || text === 'file' || text === 'binary') return { kind: text === 'object' ? 'any' : 'file' };
  const prim = /^(boolean|string|integer|number)(?:<([\w-]+)>)?$/.exec(text);
  if (prim) {
    if (prim[1] === 'string' && prim[2] === 'binary') return { kind: 'file' };
    return prim[2] && prim[1] === 'string' ? { kind: 'string', format: prim[2] } : { kind: prim[1] };
  }
  if (/^"[^"]*"( \| "[^"]*")*$/.test(text)) return { kind: 'string', enum: [...text.matchAll(/"([^"]*)"/g)].map((m) => m[1]) };
  return { kind: 'any' };
}

function referenceDefault(value) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value.replace(/^"|"$/g, ''); }
}

function membersShape(members, schemas, depth) {
  if (!members.length) return { kind: 'any' };
  const props = {};
  for (const m of members) {
    const shape = applyReferenceMetadata(referenceRequestShape(m.type, schemas, depth + 1), m);
    const withDefault = Object.prototype.hasOwnProperty.call(m, 'default')
      ? { ...shape, default: referenceDefault(m.default) }
      : shape;
    props[m.name] = m.readonly ? { ...withDefault, readOnly: true } : withDefault;
  }
  return { kind: 'object', props, required: members.filter((m) => !m.optional && !m.readonly).map((m) => m.name) };
}

/** "{ a: string; b?: string<uuid> }" (an inline multipart body in the Reference data). */
function inlineObjectShape(text, schemas, depth) {
  const props = {};
  const required = [];
  for (const part of text.slice(1, -1).split(';')) {
    const m = /^\s*([\w.-]+)(\??):\s*(.+?)\s*$/.exec(part);
    if (!m) continue;
    props[m[1]] = referenceRequestShape({ text: m[3] }, schemas, depth + 1);
    if (!m[2]) required.push(m[1]);
  }
  return { kind: 'object', props, required };
}
