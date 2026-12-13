/**
 * REST request bodies (spec 2.8): the body schema's fields as a tree two levels
 * deep, and the one request example with a body generated from the schema.
 *
 * REST schema symbols store their fields as `members` (scripts/reference/
 * platform/openapi.mjs): `{ name, kind: 'field', type: TypeText, optional,
 * readonly, default, doc }`. There is no JSON Schema object on them, so
 * everything here reads members and TypeText (`string<uuid>`, `X[]`,
 * `map<string, X>`, `"a" | "b"`, a linked schema name).
 *
 * The ingest's curl sample always prints a JSON body as `-d '{}'`; restExample
 * keeps the sample and replaces only its body lines.
 */
import { esc, typeHtml } from './render.mjs';
import { inlineHtml } from './docs.mjs';
import { hrefOf } from './model.mjs';

const REQ = '<span class="ref-req" title="required">*<span class="sr-only"> required</span></span>';
const targetOf = (tt) => (tt?.refs || []).find((r) => r.target)?.target || null;
const fieldsOf = (sym) => (sym?.members || []).filter((m) => m.kind === 'field');

/** The request body's schema symbol and its fields, or null (inline form bodies, no body). */
export function bodySchemaOf(model, rest) {
  const target = targetOf(rest?.requestBody?.schema);
  const sym = target ? model.symbols.get(target) : null;
  if (!sym || sym.kind !== 'schema') return null;
  return { sym, href: hrefOf(model, sym.id), fields: fieldsOf(sym) };
}

// ── Field tree ───────────────────────────────────────────────────────────────

/** The one schema a field's type points at (`X`, `X[]`, `map<string, X>`) when it has fields. */
function nestedOf(model, m, parent) {
  const refs = (m.type?.refs || []).filter((r) => r.target);
  if (refs.length !== 1 || refs[0].target === parent.id) return null;
  const sym = model.symbols.get(refs[0].target);
  return sym?.kind === 'schema' && writableOf(sym).length ? sym : null;
}

// A request body lists the fields a client sends: read-only fields (the response half of a
// shared model, 1,412 of 10,343) are counted and left to the schema page.
const writableOf = (sym) => fieldsOf(sym).filter((m) => !m.readonly);

function fieldRow(model, m, parent, ctx, depth) {
  const required = !m.optional;
  const chips = m.default !== undefined && m.default !== null && m.default !== '' ? `<span class="ref-default">Default: <code>${esc(m.default)}</code></span>` : '';
  const sum = m.doc?.summary || m.doc?.markdown?.split('\n\n')[0] || '';
  const nested = depth < 1 ? nestedOf(model, m, parent) : null;
  return `<li><span class="ref-name"><code>${esc(m.name)}</code>${required ? REQ : ''}</span> <span class="ref-type">${typeHtml(m.type, model)}</span>${chips}${sum ? `<div class="ref-prose">${inlineHtml(sum, ctx)}</div>` : ''}${nested ? fieldList(model, nested, ctx, depth + 1) : ''}</li>`;
}

function fieldList(model, sym, ctx, depth) {
  return `<ul>${writableOf(sym).map((m) => fieldRow(model, m, sym, ctx, depth)).join('')}</ul>`;
}

/** The body's writable fields as a tree: the schema's own, and one level into the schemas they name. */
export function fieldTreeHtml(model, body, ctx = {}) {
  const writable = body ? writableOf(body.sym).length : 0;
  if (!writable) return '';
  const ro = body.fields.length - writable;
  const note = ro ? `<p class="ref-note">${ro} read-only field${ro === 1 ? '' : 's'} of <a class="ref-link" href="${esc(body.href)}">${esc(body.sym.name)}</a> ${ro === 1 ? 'is' : 'are'} not sent.</p>` : '';
  return `<div class="ref-schema" data-pagefind-ignore>${fieldList(model, body.sym, ctx, 0)}${note}</div>`;
}

// ── Example body ─────────────────────────────────────────────────────────────

const LITERAL = /^("(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?|true|false|null)(?:\s*\||$)/;

/** A typed placeholder for one TypeText: literals and enums print their first value. */
function sampleOf(model, tt, depth, seen) {
  const text = (tt?.text || '').trim();
  if (text.endsWith('[]')) return [sampleOf(model, { text: text.slice(0, -2), refs: tt.refs }, depth, seen)];
  const lit = text.match(LITERAL);
  if (lit) return JSON.parse(lit[1]);
  const map = text.match(/^map<string, (.*)>$/);
  if (map) {
    const shift = 'map<string, '.length;
    return { '<key>': sampleOf(model, { text: map[1], refs: (tt.refs || []).map((r) => ({ ...r, start: r.start - shift, end: r.end - shift })) }, depth, seen) };
  }
  const target = targetOf(tt);
  if (target) {
    const sym = model.symbols.get(target);
    return sym && !seen.has(target) && depth < 2 ? objectOf(model, sym, depth + 1, new Set([...seen, target])) : {};
  }
  const fmt = text.match(/^string<([^>]+)>$/);
  if (fmt) return `<${fmt[1]}>`;
  if (text === 'integer' || text === 'number') return 0;
  if (text === 'boolean') return false;
  if (text === 'object') return {};
  return `<${text || 'value'}>`;
}

/** The required, writable fields of a schema (all optional: the first three), with placeholders. */
function objectOf(model, sym, depth, seen) {
  const writable = fieldsOf(sym).filter((m) => !m.readonly);
  const required = writable.filter((m) => !m.optional);
  const out = {};
  for (const m of required.length ? required : writable.slice(0, 3)) out[m.name] = sampleOf(model, m.type, depth, seen);
  return out;
}

/** The example body for an endpoint: a value, or null when the body has no field to send (none, or all read-only). */
export function exampleBody(model, rest) {
  const body = bodySchemaOf(model, rest);
  if (body) return body.fields.some((m) => !m.readonly) ? objectOf(model, body.sym, 0, new Set([body.sym.id])) : null;
  const text = rest?.requestBody?.schema?.text || '';
  if (text === 'object') return { '<key>': '<value>' };
  return null;
}

// ── The one example ──────────────────────────────────────────────────────────

const sq = (s) => s.replace(/'/g, `'\\''`);
const SEP = ' \\\n';

/** Body lines of a curl command for an endpoint, or [] when there is nothing to send. */
function bodyLines(model, rest) {
  const rb = rest.requestBody;
  if (!rb) return [];
  const type = rb.schema?.text || '';
  if (/^string<binary>$/.test(type)) return ['  -H "Content-Type: application/octet-stream"', '  --data-binary @file'];
  const value = exampleBody(model, rest);
  if (value === null) return [];
  const json = JSON.stringify(value, null, 2).split('\n').join('\n  ');
  return [`  -H "Content-Type: ${rb.contentType || 'application/json'}"`, `  -d '${sq(json)}'`];
}

function generatedCurl(model, s) {
  const r = s.rest;
  const base = (model.config?.apiBaseUrl || 'https://api.futureagi.com').replace(/\/$/, '');
  const env = (h) => (h === 'X-Api-Key' ? 'FI_API_KEY' : h === 'X-Secret-Key' ? 'FI_SECRET_KEY' : h.toUpperCase().replace(/[^A-Z]/g, '_'));
  const q = (r.parameters || []).filter((p) => p.in === 'query' && p.required).map((p) => `${p.name}=<${p.name}>`);
  const lines = [`curl -X ${r.method.toUpperCase()} "${base}${r.path}${q.length ? '?' + q.join('&') : ''}"`, ...(r.security || []).map((h) => `  -H "${h}: $${env(h)}"`)];
  if (r.requestBody?.contentType === 'multipart/form-data') return lines.join(SEP);
  return [...lines, ...bodyLines(model, r)].join(SEP);
}

/**
 * The endpoint's one request example: the shard's sample when there is one, else
 * a generated curl. A JSON body printed as `-d '{}'` is replaced by one built
 * from the schema; a body with no fields drops the body and Content-Type lines.
 */
export function restExample(model, s) {
  const sample = (s.rest?.samples || [])[0];
  if (!sample) return { lang: 'bash', code: generatedCurl(model, s) };
  const lang = sample.lang === 'curl' ? 'bash' : sample.lang;
  const lines = String(sample.code).split(SEP);
  const at = lines.findIndex((l) => l.trim() === "-d '{}'");
  if (at < 0) return { lang, code: sample.code };
  const rest = lines.filter((l, i) => i !== at && !/^\s*-H "Content-Type: /.test(l));
  return { lang, code: [...rest, ...bodyLines(model, s.rest)].join(SEP) };
}
