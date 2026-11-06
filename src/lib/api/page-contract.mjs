/**
 * What an API endpoint page claims about its endpoint, read from the page source: the query
 * parameters it documents, the response it shows (the <ApiPlayground> responseExample and
 * responseStatus, any "### 2xx" JSON block written in Markdown) and the fields its "Response"
 * section lists. api-contract-check compares these with the backend (src/lib/api/backend-contract.mjs).
 *
 * The response card and the Response section are two views of one response, so the section's
 * fields are read with their nesting and checked against the same backend shape as the example.
 */
import vm from 'node:vm';
import { parsePlayground } from './page-methods.mjs';

/** ApiPlayground's responseStatus default (src/components/docs/ApiPlayground.astro). */
export const DEFAULT_RESPONSE_STATUS = 200;

/** Evaluate a JSON or JS literal written in a page, with no globals. */
export function evaluateLiteral(text) {
  return vm.runInNewContext(`(${text})`, Object.create(null), { timeout: 1000 });
}

function attr(tag, name) {
  const m = new RegExp(`\\b${name}=(?:"([^"]*)"|\\{\\s*(\\d+)\\s*\\})`).exec(tag);
  return m ? m[1] ?? m[2] : null;
}

/**
 * Each `<ApiSection title="Response" ...>`: { status, fields: [{ name, type, path }] }, every field
 * with its dotted path. A field's children are the fields of the <ApiCollapsible> or <Expandable>
 * that follows it (inside its body or after it); `fields.filter((f) => !f.path.includes('.'))` are
 * the top-level ones.
 */
export function responseSections(source) {
  const out = [];
  const open = /<ApiSection\b[^>]*\btitle="Response"[^>]*>/g;
  let m;
  while ((m = open.exec(source))) {
    const end = source.indexOf('</ApiSection>', m.index);
    const body = source.slice(m.index + m[0].length, end < 0 ? source.length : end);
    const status = attr(m[0], 'status');
    const fields = [];
    const stack = [];
    let last = null;
    for (const t of body.matchAll(/<ResponseField\b[^>]*>|<(\/?)(ApiCollapsible|Expandable)\b[^>]*?(\/?)>/g)) {
      if (t[0].startsWith('<ResponseField')) {
        const name = attr(t[0], 'name');
        const parent = stack.length ? stack[stack.length - 1] : null;
        last = parent ? `${parent}.${name}` : name;
        fields.push({ name, type: attr(t[0], 'type'), path: last });
      } else if (t[3]) {
        continue;
      } else if (t[1]) {
        stack.pop();
      } else {
        stack.push(last);
      }
    }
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
// A name in backticks, or a bare camelCase or snake_case identifier (so plain words never match).
const IDENT = String.raw`(?:\x60([A-Za-z_][\w-]*)\x60|\b([a-z][a-z0-9]*(?:[A-Z][A-Za-z0-9]*|_[a-z0-9_]+))\b)`;
const ALIAS_PROSE = [
  // Case-sensitive on purpose: with the i flag, IDENT's camelCase test would match any word.
  new RegExp(String.raw`\b(?:[Aa]lso|[Aa]lternatively|[Ii]nstead)\b[^.\n]{0,40}?\b(?:accepts?|accepted|pass(?:es)?|send|sends|use|takes?|reads?|supports?)\s+(?:the\s+)?${IDENT}`, 'g'),
  new RegExp(String.raw`\b[Aa]li(?:as|ases)\b[^.\n]{0,20}?${IDENT}`, 'g'),
  new RegExp(String.raw`\x60([A-Za-z_][\w-]*)\x60()\s+(?:is\s+|works\s+)?also\s+(?:accepted|works|read)`, 'g'),
  // "`projectId` works too", "The camelCase form projectId is read as well", "projectId is accepted too".
  new RegExp(String.raw`${IDENT}\s+(?:(?:is|are)\s+)?(?:also\s+)?(?:accepted|works?|read|supported|honou?red|recogni[sz]ed)\s+(?:too|as\s+well)\b`, 'g'),
  new RegExp(String.raw`\b(?:form|spelling|variant|version|name|key)\s+${IDENT}\s+(?:(?:is|are)\s+)?(?:also\s+)?(?:accepted|works?|read|supported)\b`, 'g'),
];

/** The other spellings of a parameter name: project_id -> projectId, project-id; projectId -> project_id. */
export function spellings(name) {
  const words = String(name).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[_-]+/).filter(Boolean);
  if (words.length < 2) return [];
  return [words.join('_'), words[0] + words.slice(1).map((w) => w[0].toUpperCase() + w.slice(1)).join(''), words.join('-')];
}

export function proseQueryNames(source) {
  const names = [...source.matchAll(/<ParamField\b[^>]*\bquery="([^"]+)"/g)].map((m) => m[1]);
  // Keep prose aliases in the same contract check: "Also accepts `projectId`", "also accepts
  // projectId", "You can also pass `projectId`", "`projectId` is also accepted", "alias `projectId`"
  // are acceptance claims even though they stand outside a ParamField and Try it does not send them.
  const aliases = new Set();
  for (const re of ALIAS_PROSE) for (const m of source.matchAll(re)) aliases.add(m[1] ?? m[2]);
  // By shape, whatever the wording ("Sending `projectId` is fine too"): the camelCase or snake_case
  // spelling of a query parameter, in a code span, that the page does not document as a field of
  // its own, is an alias claim (r4 docs r3 verify3 P3).
  const documented = new Set([...source.matchAll(/<(?:ParamField|ResponseField)\b[^>]*?\b(?:name|body|query|path)="([^"]+)"/g)].map((m) => m[1].split('.').pop()));
  for (const name of [...names]) {
    for (const variant of spellings(name)) {
      if (variant !== name && !documented.has(variant) && source.includes(`\`${variant}\``)) aliases.add(variant);
    }
  }
  names.push(...aliases);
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
