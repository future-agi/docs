/**
 * What an API endpoint page claims about the request side of its endpoint and its error codes,
 * read from the page source: the body fields it documents (with their nesting and required flags),
 * the body Try it sends (the <ApiPlayground> requestBody and hiddenFields), the content type, the
 * authentication headers it asks for, and every HTTP status code it names. page-contract.mjs reads
 * the query parameters and the response; request-compare.mjs compares both with the backend.
 *
 * Launch-review findings this reads for (r4 verify2): createpersona and updatepersona documented
 * camelCase body fields the serializer ignores; create-queue documented project_id, dataset_id and
 * agent_definition_id, which the serializer drops; assign-items documented a user_id the strict
 * serializer refuses; nine dataset pages claimed a 404 the view answers with 500 or 400.
 */
import { evaluateLiteral } from './page-contract.mjs';
import { parsePlayground } from './page-methods.mjs';

const hasFlag = (tag, flag) => new RegExp(`\\s${flag}(?=[\\s/>])`).test(tag);
const attr = (tag, name) => {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : null;
};

/**
 * Every <ParamField body="..."> in the page, wherever it stands, with its dotted path: a field
 * written inside another body field, or inside the <ApiCollapsible>/<Expandable> written inside it
 * or right after it (as the Response section's fields are read), is that field's child.
 * [{ path, name, type, required }]; `required` is false unless the tag says `required` (ParamField
 * renders "Optional" otherwise).
 */
export function bodyFields(source) {
  const out = [];
  const stack = [];
  let lastClosed = null;
  const parentPath = () => [...stack].reverse().find((f) => f.path !== null)?.path ?? null;
  const tags = /<ParamField\b[^>]*?(\/?)>|<\/ParamField>|<(\/?)(ApiCollapsible|Expandable)\b[^>]*?(\/?)>/g;
  for (const t of source.matchAll(tags)) {
    if (t[0] === '</ParamField>') { const f = stack.pop(); lastClosed = f?.body ? f.path : null; continue; }
    if (t[3]) {
      if (t[4]) continue;
      if (t[2]) { stack.pop(); lastClosed = null; continue; }
      const top = stack[stack.length - 1];
      stack.push({ path: top?.field ? top.path : lastClosed ?? parentPath(), group: true });
      lastClosed = null;
      continue;
    }
    const name = attr(t[0], 'body');
    const parent = parentPath();
    const path = name === null ? null : parent ? `${parent}.${name}` : name;
    if (name !== null) out.push({ path, name, type: attr(t[0], 'type'), required: hasFlag(t[0], 'required') });
    if (t[1]) { lastClosed = name !== null ? path : null; continue; }
    stack.push({ path, field: true, body: name !== null });
  }
  return out;
}

/**
 * The authentication headers the page asks for: each <ParamField name="X-..."> in the
 * "Authentication" section, or, on a page written in Markdown, each `Header-Name: value` line in
 * the code block under a "## Authentication" heading. [{ name, required }].
 */
export function authHeaders(source) {
  const out = [];
  const section = /<ApiSection\b[^>]*\btitle="Authentication"[^>]*>([\s\S]*?)<\/ApiSection>/.exec(source);
  if (section) {
    for (const t of section[1].matchAll(/<ParamField\b[^>]*>/g)) {
      const name = attr(t[0], 'name') ?? attr(t[0], 'header');
      if (name) out.push({ name, required: hasFlag(t[0], 'required') });
    }
    return out;
  }
  const lines = source.split('\n');
  const h = lines.findIndex((l) => /^#{2,3}\s+Authentication\s*$/i.test(l));
  if (h < 0) return out;
  let fence = false;
  for (const l of lines.slice(h + 1)) {
    if (!fence && /^#{1,3}\s/.test(l)) break;
    if (/^```/.test(l)) { fence = !fence; continue; }
    const m = fence && /^\s*(X-[A-Za-z-]+|Authorization)\s*:/.exec(l);
    if (m) out.push({ name: m[1], required: true });
  }
  return out;
}

/** Every status code the page names outside its 2xx response: Errors-section fields and ### headings. */
export function documentedStatuses(source) {
  const codes = new Set();
  for (const m of source.matchAll(/<ParamField\b[^>]*\bname="(\d{3})"/g)) codes.add(Number(m[1]));
  for (const m of source.matchAll(/^#{2,4}\s+(\d{3})\b/gm)) codes.add(Number(m[1]));
  return [...codes].filter((c) => c >= 300).sort((a, b) => a - b);
}

/**
 * Response content the contract check cannot read, so it may not stand on a page: a
 * <ResponseField> outside an <ApiSection title="Response">, and a JSON block under a heading that
 * names no status ("### Example Response").
 */
export function uncheckedResponseContent(source) {
  const out = [];
  const outside = source.replace(/<ApiSection\b[^>]*\btitle="Response"[^>]*>[\s\S]*?<\/ApiSection>/g, '');
  const n = (outside.match(/<ResponseField\b/g) || []).length;
  if (n) out.push(`${n} <ResponseField> outside the Response section (the check reads only that section)`);
  let heading = null;
  let fence = false;
  for (const l of source.split('\n')) {
    if (/^```/.test(l)) {
      if (!fence && /^```json\b/.test(l) && heading && /response/i.test(heading) && !/^#{2,4}\s+\d{3}\b/.test(heading)) {
        out.push(`a JSON block under "${heading.replace(/^#+\s*/, '')}", which names no status (write it as the responseExample)`);
      }
      fence = !fence;
      continue;
    }
    if (!fence && /^#{1,4}\s/.test(l)) heading = l;
  }
  return out;
}

/**
 * The page's request-side claims, or null when it has no <ApiPlayground>:
 * { body: [fields], sample: { present, value, error }, hidden: { present, value, error },
 *   multipart, auth: [headers], statuses: [codes], unchecked: [notes] }.
 */
export function readPageRequest(source, where = 'page') {
  const pg = parsePlayground(source, where);
  if (!pg) return null;
  const literal = (text) => {
    const r = { present: text !== null && text !== undefined, value: undefined, error: null };
    if (r.present) { try { r.value = evaluateLiteral(text); } catch (e) { r.error = e.message; } }
    return r;
  };
  return {
    body: bodyFields(source),
    sample: literal(pg.requestBodySource),
    hidden: literal(pg.hiddenFieldsSource),
    multipart: /^multipart/.test(pg.contentType || ''),
    auth: authHeaders(source),
    statuses: documentedStatuses(source),
    unchecked: uncheckedResponseContent(source),
  };
}
