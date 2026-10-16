/**
 * What an API endpoint page claims about its endpoint, read from the page source: the query
 * parameters it documents, the response it shows (the <ApiPlayground> responseExample and
 * responseStatus, any "### 2xx" JSON block written in Markdown) and the fields its "Response"
 * section lists. api-contract-check compares these with the backend (src/lib/api/backend-contract.mjs).
 *
 * The response card and the Response section are two views of one response, so the section's
 * top-level <ResponseField> names (those not inside an <ApiCollapsible> or <Expandable>) are read
 * separately and compared with the example's top-level keys.
 */
import vm from 'node:vm';
import { parsePlayground } from './page-methods.mjs';

/** ApiPlayground's responseStatus default (src/components/docs/ApiPlayground.astro). */
export const DEFAULT_RESPONSE_STATUS = 200;
const NESTING = /<(\/?)(ApiCollapsible|Expandable)\b[^>]*?(\/?)>/g;

/** Evaluate a JSON or JS literal written in a page, with no globals. */
export function evaluateLiteral(text) {
  return vm.runInNewContext(`(${text})`, Object.create(null), { timeout: 1000 });
}

function attr(tag, name) {
  const m = new RegExp(`\\b${name}=(?:"([^"]*)"|\\{\\s*(\\d+)\\s*\\})`).exec(tag);
  return m ? m[1] ?? m[2] : null;
}

/** Each `<ApiSection title="Response" ...>`: { status, fields: [{ name, type }] } (top level only). */
export function responseSections(source) {
  const out = [];
  const open = /<ApiSection\b[^>]*\btitle="Response"[^>]*>/g;
  let m;
  while ((m = open.exec(source))) {
    const end = source.indexOf('</ApiSection>', m.index);
    const body = source.slice(m.index + m[0].length, end < 0 ? source.length : end);
    const status = attr(m[0], 'status');
    const fields = [];
    let depth = 0;
    let last = 0;
    const scan = (text) => {
      if (depth !== 0) return;
      for (const f of text.matchAll(/<ResponseField\b[^>]*>/g)) fields.push({ name: attr(f[0], 'name'), type: attr(f[0], 'type') });
    };
    for (const t of body.matchAll(NESTING)) {
      scan(body.slice(last, t.index));
      if (!t[3]) depth += t[1] ? -1 : 1;
      last = t.index + t[0].length;
    }
    scan(body.slice(last));
    out.push({ status: status === null ? null : Number(status), fields });
  }
  return out;
}

/** JSON code blocks under a Markdown heading that names a 2xx status ("### 200 — By `x`"). */
export function markdownBodies(source) {
  const out = [];
  const lines = source.split('\n');
  let status = null;
  for (let i = 0; i < lines.length; i++) {
    const h = /^#{2,4}\s+(\d{3})\b/.exec(lines[i]);
    if (h) { status = Number(h[1]); continue; }
    if (/^#{1,4}\s/.test(lines[i])) { status = null; continue; }
    if (status && /^```json\s*$/.test(lines[i])) {
      const start = i + 1;
      while (i + 1 < lines.length && !/^```\s*$/.test(lines[i + 1])) i++;
      const text = lines.slice(start, i + 1).join('\n');
      i++;
      if (status >= 200 && status < 300) {
        try { out.push({ status, value: JSON.parse(text) }); } catch (e) { out.push({ status, error: e.message }); }
      }
    }
  }
  return out;
}

/**
 * Query parameter names the page's prose documents: each <ParamField query="x">, plus the first
 * column of a Markdown table under a "Query Parameters" heading (| `x` | ... |).
 */
export function proseQueryNames(source) {
  const names = [...source.matchAll(/<ParamField\b[^>]*\bquery="([^"]+)"/g)].map((m) => m[1]);
  const lines = source.split('\n');
  let inTable = false;
  for (const l of lines) {
    if (/^#{2,4}\s+query parameters\s*$/i.test(l)) { inTable = true; continue; }
    if (inTable && /^#{1,4}\s/.test(l)) inTable = false;
    const m = inTable && /^\|\s*`([^`]+)`\s*\|/.exec(l);
    if (m) names.push(m[1]);
  }
  return names;
}

/**
 * The page's claims, or null when it has no <ApiPlayground>:
 * { method, endpoint, query: [names], proseQuery: [names], paramError,
 *   example: { present, value, error }, status, sections, bodies }.
 */
export function readPageContract(source, where = 'page') {
  const pg = parsePlayground(source, where);
  if (!pg) return null;
  let parameters = [];
  let paramError = null;
  if (pg.parametersSource) {
    try { parameters = evaluateLiteral(pg.parametersSource); } catch (e) { paramError = e.message; }
  }
  const example = { present: pg.responseExampleSource !== null, value: undefined, error: null };
  if (example.present) {
    try { example.value = evaluateLiteral(pg.responseExampleSource); } catch (e) { example.error = e.message; }
  }
  const status = pg.responseStatusSource === null ? DEFAULT_RESPONSE_STATUS : Number(pg.responseStatusSource);
  return {
    method: pg.method,
    endpoint: pg.endpoint,
    query: Array.isArray(parameters) ? parameters.filter((p) => p?.in === 'query').map((p) => p.name) : [],
    proseQuery: proseQueryNames(source),
    paramError,
    example,
    status,
    sections: responseSections(source),
    bodies: markdownBodies(source),
  };
}
