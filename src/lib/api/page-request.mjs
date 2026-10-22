/**
 * What an API endpoint page claims about the request side of its endpoint and its error codes,
 * read from the page source: the body fields it documents (with their nesting and required flags),
 * request-field defaults and enum values in prose, the body Try it sends (the <ApiPlayground>
 * requestBody and hiddenFields), the content type, the authentication headers it asks for, and
 * every HTTP status code it names. page-contract.mjs reads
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

const cleanDescription = (text) => text
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

/**
 * Request ParamFields in source order. The description is the text owned by the field, excluding
 * nested ParamFields, so a parent object does not inherit a child's default or enum claim.
 */
export function requestFields(source) {
  const fields = [];
  const stack = [];
  let lastClosed = null;
  const tags = /<ParamField\b[^>]*>|<\/ParamField>|<(\/?)\s*(ApiCollapsible|Expandable)\b[^>]*?(\/?)>/g;
  for (const match of source.matchAll(tags)) {
    const tag = match[0];
    if (tag === '</ParamField>') {
      const field = stack.pop();
      if (!field) continue;
      field.end = match.index;
      if (field.kind) {
        let cursor = field.start;
        let description = '';
        for (const range of field.children.sort((a, b) => a.start - b.start)) {
          if (range.start > cursor) description += source.slice(cursor, range.start);
          cursor = Math.max(cursor, range.end);
        }
        description += source.slice(cursor, field.end);
        field.description = cleanDescription(description);
        fields.push({
          kind: field.kind,
          path: field.path,
          name: field.name,
          type: field.type,
          required: field.required,
          default: field.default,
          description: field.description,
          order: field.order,
        });
      }
      const range = { start: field.open, end: match.index + tag.length };
      for (const parent of stack) if (parent.kind) parent.children.push(range);
      lastClosed = field.kind === 'body' ? field.path : null;
      continue;
    }
    if (/^<\/?(?:ApiCollapsible|Expandable)/.test(tag)) {
      if (/^<\//.test(tag)) {
        stack.pop();
        lastClosed = null;
      } else if (!/\/\s*>$/.test(tag)) {
        const parent = lastClosed ?? [...stack].reverse().find((field) => field.path)?.path;
        stack.push({ group: true, path: parent, children: [] });
        lastClosed = null;
      }
      continue;
    }

    const body = attr(tag, 'body');
    const query = attr(tag, 'query');
    const kind = body !== null ? 'body' : query !== null ? 'query' : null;
    const name = body ?? query;
    const parent = kind === 'body' ? [...stack].reverse().find((f) => f.path)?.path : null;
    const field = {
      kind,
      name,
      path: body !== null && parent ? `${parent}.${body}` : name,
      type: attr(tag, 'type'),
      required: hasFlag(tag, 'required'),
      // ParamField renders default="x" as a "Defaults to x" badge: a default claim like the prose's.
      default: attr(tag, 'default'),
      start: match.index + tag.length,
      open: match.index,
      children: [],
      order: match.index,
    };
    if (/\/\s*>$/.test(tag)) {
      field.end = field.start;
      field.description = '';
      if (field.kind) fields.push(field);
      lastClosed = field.kind === 'body' ? field.path : null;
    } else {
      lastClosed = null;
      stack.push(field);
    }
  }
  return fields.sort((a, b) => a.order - b.order).map(({ order, ...field }) => field);
}

/**
 * Every <ParamField body="..."> in the page, wherever it stands, with its dotted path: a field
 * written inside another body field, or inside the <ApiCollapsible>/<Expandable> written inside it
 * or right after it (as the Response section's fields are read), is that field's child.
 * [{ path, name, type, required, description }]; `required` is false unless the tag says `required`
 * (ParamField renders "Optional" otherwise).
 */
export function bodyFields(source) {
  return requestFields(source).filter((field) => field.kind === 'body');
}

/** Query ParamFields with their descriptions, for default and enum claim checks. */
export function queryFields(source) {
  return requestFields(source).filter((field) => field.kind === 'query');
}

function scalarClaim(text) {
  let token = text.trim().replace(/[.,;]$/, '');
  if (token.startsWith('`') && token.endsWith('`')) token = token.slice(1, -1);
  if ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'"))) token = token.slice(1, -1);
  if (/^(true|false)$/i.test(token)) return token.toLowerCase() === 'true';
  if (/^null$/i.test(token)) return null;
  if (/^-?\d+(?:\.\d+)?$/.test(token)) return Number(token);
  return token || null;
}

/** Defaults and enum values explicitly claimed in request-field prose. */
export function requestClaims(source) {
  return [...bodyFields(source), ...queryFields(source)].flatMap((field) => {
    const text = field.description || '';
    // Every default the prose states: "Defaults to `x`", "Default: `x`", "default is x". Two of them
    // (r4 docs r3 verify3 P3: "Defaults to `human`. Defaults to `human`." passed) fail as a pair.
    const VALUE = String.raw`(\x60[^\x60]+\x60|"[^"]+"|'[^']+'|true|false|null|-?\d+(?:\.\d+)?)`;
    // A bulleted list in the description describes sub-fields (addevalconfigs' evaluations_config
    // items each have their own default), so only the text before it is the field's own. The
    // description arrives with its whitespace collapsed, so a bullet is " - **`name`**".
    const own = text.split(/(?:^|\s)[-*]\s+(?=\*\*|`)/)[0];
    const stated = [...own.matchAll(new RegExp(String.raw`\bdefaults?\s*(?:to|is)\s+${VALUE}|\bdefault\s*:\s*${VALUE}`, 'gi'))].map((m) => m[1] ?? m[2]);
    const defaults = stated.length ? [null, stated[0]] : null;
    const marker = /\b(?:accepted\s+values?|values?|one\s+of|options|supported\s+values?)\s*(?::|\bare\b)/i.exec(text);
    const claim = {};
    if (defaults) {
      const value = scalarClaim(defaults[1]);
      if (value !== null || /^null$/i.test(defaults[1])) claim.default = value;
    }
    if (stated.length > 1) {
      const values = stated.map(scalarClaim);
      if (values.some((v) => JSON.stringify(v) !== JSON.stringify(values[0]))) claim.defaults = [...new Set(values.map((v) => JSON.stringify(v)))].map((v) => JSON.parse(v));
      else claim.defaultTwice = 'prose';
    }
    if (field.default !== null && field.default !== undefined) {
      const value = scalarClaim(field.default);
      if ('default' in claim && JSON.stringify(claim.default) !== JSON.stringify(value)) claim.defaults = [value, claim.default];
      // ParamField renders the attribute as a "Defaults to x" badge, so the same sentence in the
      // description shows it twice (r4 docs r3 verify2 P3: create-score "Defaults to human" twice).
      else if ('default' in claim) claim.defaultTwice = 'attribute';
      claim.default = value;
    }
    if (marker) {
      const beforeDefault = text.slice(marker.index + marker[0].length).split(/\bdefaults?\b/i)[0];
      const sentence = beforeDefault.split(/[.!?](?:\s|$)/, 1)[0];
      const values = [...sentence.matchAll(/`([^`]*)`|"([^"]*)"|'([^']*)'/g)].map((m) => {
        let value = m[1] ?? m[2] ?? m[3];
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
        if (value === 'null') value = null;
        return value;
      });
      if (/\bempty string\b|\bblank\b/i.test(sentence)) values.push('');
      if (values.length) claim.enum = [...new Set(values)];
    }
    return Object.keys(claim).length ? [{ ...field, claim }] : [];
  });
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
 *   multipart, auth: [headers], statuses: [codes], unchecked: [notes], identifiers: [names] }.
 */
export function readPageRequest(source, where = 'page') {
  const pg = parsePlayground(source, where);
  if (!pg) return null;
  const literal = (text) => {
    const r = { present: text !== null && text !== undefined, value: undefined, error: null };
    if (r.present) { try { r.value = evaluateLiteral(text); } catch (e) { r.error = e.message; } }
    return r;
  };
  let params = [];
  if (pg.parametersSource) {
    try {
      const value = evaluateLiteral(pg.parametersSource);
      if (Array.isArray(value)) params = value.filter((p) => p && typeof p === 'object').map((p) => ({ name: p.name, in: p.in, description: p.description || '' }));
    } catch { /* page-contract.mjs reports a parameters prop that does not evaluate */ }
  }
  return {
    body: bodyFields(source),
    query: queryFields(source),
    // The Try it `parameters` prop: [{ name, in, description }].
    params,
    claims: requestClaims(source),
    sample: literal(pg.requestBodySource),
    hidden: literal(pg.hiddenFieldsSource),
    multipart: /^multipart/.test(pg.contentType || ''),
    auth: authHeaders(source),
    statuses: documentedStatuses(source),
    unchecked: uncheckedResponseContent(source),
    // Every field name the page documents (request, path, response), so prose that names one of
    // them next to a list of values is not read as listing it as a value.
    identifiers: [...new Set([...source.matchAll(/<(?:ParamField|ResponseField)\b[^>]*?\b(?:name|body|query|path)="([^"]+)"/g)].map((m) => m[1]))],
    // The page source, for prose outside the fields (a <Note> that says when a field is required).
    source,
  };
}
