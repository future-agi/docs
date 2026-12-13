/**
 * Text an API page shows that is not a sentence, so the truth gate (truth-gate.mjs, which reads
 * sentences) never sees it: the values components print from attributes, a code block's language
 * and tab title, and a card's title. Each must come from a fixed set or from the page's own facts:
 *
 *   an Errors row's type          <ParamField name="404" type="Not Found">: the reason phrase of its code,
 *                                 and no code twice (in the Errors section or a status table)
 *   a status table row            | 404 | Not Found — ... |: the reason phrase of its code
 *   a response status text        <ApiSection status={200} statusText="OK">, <ApiPlayground
 *                                 responseStatus={201} responseStatusText="Created">: its code's phrase
 *   an Authentication header      X-Api-Key is "API Key", X-Secret-Key is "Secret Key"
 *   any other field's type        a type word (TYPE below): string, integer, array of string, UUID or null, ...
 *   ParamField enum={...}         refused: it prints an "Allowed values" list, and value lists come
 *                                 only from the generator (templates.mjs)
 *   a code block                  json, bash, python, javascript or typescript (page-sentences.mjs reads
 *                                 any other block as prose); a tab title only the language's own
 *                                 (python Python, typescript TypeScript, javascript JavaScript, bash cURL)
 *   a card linking to an API page its title is the rendered API navigation group (src/lib/navigation.ts)
 *                                 that holds the link
 *
 * Launch review (DOCS-API-SWEEP fix-round verify, 2026-10-23, finding 2 a, e and f): `type="Not
 * Found in the dashboard"`, `responseStatusText="Saved in the dashboard"`, `type="array of string,
 * at most 10"`, a duplicated 429 row as "418 | Too Many Requests" and a card titled "Personas (edit
 * them in the dashboard)" all passed: those values were identifier props, and a card that links to
 * an API page was skipped.
 */

export const REASON_PHRASES = Object.freeze({
  200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized',
  402: 'Payment Required', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict',
  410: 'Gone', 413: 'Payload Too Large', 415: 'Unsupported Media Type', 422: 'Unprocessable Entity',
  429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable',
  504: 'Gateway Timeout',
});
export const HEADER_TYPES = Object.freeze({ 'X-Api-Key': 'API Key', 'X-Secret-Key': 'Secret Key' });
export const CODE_LANGS = Object.freeze({ json: null, bash: 'cURL', python: 'Python', javascript: 'JavaScript', typescript: 'TypeScript' });

const BASE = String.raw`(?:string|integer|number|boolean|object|array|UUID|datetime|ISO-8601 datetime|file|null|any)`;
const ITEM = String.raw`(?:(?:string|integer|number|boolean|object|UUID|datetime)s?)`;
const ONE = String.raw`(?:array of ${ITEM}|${BASE})`;
/** A field's type as the page prints it: type words, "array of" one, joined by " or " or " | ". */
export const TYPE = new RegExp(String.raw`^${ONE}(?:(?: or | \| )${ONE})*$`);

const TAG = /<([A-Z][A-Za-z]*)\b((?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^{}]*\})*?)\/?>|<\/(ApiSection)>/g;
const attr = (attrs, name) => {
  const m = new RegExp(`(?<![\\w-])${name}=(?:"([^"]*)"|\\{([^{}]*)\\})`).exec(attrs);
  return m ? (m[1] ?? m[2]).trim() : null;
};
const lineAt = (src, i) => src.slice(0, i).split('\n').length;
const blankFences = (src) => src.replace(/```[\s\S]*?(?:```|$)/g, (m) => m.replace(/[^\n]/g, ' '));

/**
 * href -> the title of the API tab group that holds it, from src/lib/navigation.ts: the groups are
 * `{ title: '...', items: [ { title, href }, ... ] }` under `tab: 'API'`.
 */
export function apiNavGroups(navSource) {
  const src = String(navSource || '');
  const start = src.search(/\btab:\s*'API'/);
  if (start < 0) return new Map();
  const rest = src.slice(start + 1);
  const next = rest.search(/\btab:\s*'/);
  const region = next < 0 ? rest : rest.slice(0, next);
  const out = new Map();
  for (const g of region.matchAll(/\{\s*title:\s*'([^']+)',\s*items:\s*\[([^\]]*)\]/g)) {
    for (const h of g[2].matchAll(/href:\s*'([^']+)'/g)) out.set(h[1], g[1]);
  }
  return out;
}

/** Problems with the shown text of one page (`rel` for messages), against `nav` (apiNavGroups). */
export function shownTextProblems(rel, source, nav = null) {
  const src = String(source || '');
  const out = [];
  const at = (i) => `${rel}:${lineAt(src, i)}`;
  const text = blankFences(src);
  let section = null;
  const statusRows = new Map();
  const seenStatus = (code, i) => {
    if (statusRows.has(code)) out.push(`${at(i)}: status ${code} is listed twice (also at line ${statusRows.get(code)}); a code has one row`);
    else statusRows.set(code, lineAt(src, i));
  };
  for (const m of text.matchAll(TAG)) {
    if (m[3]) { section = null; continue; }
    const [, tag, attrs] = m;
    if (tag === 'ApiPlayground') continue;
    if (tag === 'ApiSection') {
      section = attr(attrs, 'title');
      const status = attr(attrs, 'status');
      const statusText = attr(attrs, 'statusText');
      if (statusText !== null && statusText !== REASON_PHRASES[status]) out.push(`${at(m.index)}: statusText="${statusText}" on status ${status}; it prints the reason phrase "${REASON_PHRASES[status] ?? 'of a known code'}"`);
      continue;
    }
    if (tag === 'Card') {
      const href = attr(attrs, 'href') || '';
      if (nav && /^\/docs\/api\//.test(href)) {
        const want = nav.get(href.replace(/\/$/, ''));
        const title = attr(attrs, 'title');
        if (!want) out.push(`${at(m.index)}: the card links to ${href}, which no API navigation group holds`);
        else if (title !== want) out.push(`${at(m.index)}: the card titled "${title}" links to ${href}; its title is the navigation group's, "${want}"`);
      }
      continue;
    }
    if (tag !== 'ParamField' && tag !== 'ResponseField') continue;
    if (/(?<![\w-])enum=/.test(attrs)) out.push(`${at(m.index)}: a ParamField enum={...} prints an "Allowed values" list; a value list comes only from the generator (docs-truth.mjs --write)`);
    const type = attr(attrs, 'type');
    const name = attr(attrs, 'name');
    const kind = ['body', 'query', 'path', 'header'].find((k) => attr(attrs, k) !== null);
    if (tag === 'ParamField' && !kind && name && /^\d{3}$/.test(name)) {
      seenStatus(name, m.index);
      if (type !== REASON_PHRASES[name]) out.push(`${at(m.index)}: the ${name} row's type is "${type}"; it prints the reason phrase "${REASON_PHRASES[name] ?? 'of a known code'}"`);
      continue;
    }
    if (tag === 'ParamField' && !kind && name && section === 'Authentication') {
      if (HEADER_TYPES[name] && type !== HEADER_TYPES[name]) out.push(`${at(m.index)}: the ${name} header's type is "${type}"; it is "${HEADER_TYPES[name]}"`);
      continue;
    }
    if (type !== null && !TYPE.test(type)) out.push(`${at(m.index)}: ${name || attr(attrs, kind) || tag} is typed "${type}"; a type is type words only (string, integer, number, boolean, object, array, array of string, UUID, datetime, file, null, joined by " or "); say anything more in a sentence`);
  }
  // Status tables: a row | 404 | Not Found — ... | names its code's reason phrase.
  src.split('\n').forEach((l, i) => {
    const row = /^\|\s*(\d{3})\s*\|\s*([^|]*?)\s*\|/.exec(l);
    if (!row) return;
    const offset = src.split('\n').slice(0, i).join('\n').length + (i ? 1 : 0);
    seenStatus(row[1], offset);
    const phrase = row[2].split(/\s+—\s+/)[0].trim();
    if (phrase !== REASON_PHRASES[row[1]]) out.push(`${rel}:${i + 1}: the ${row[1]} row says "${phrase}"; it starts with the reason phrase "${REASON_PHRASES[row[1]] ?? 'of a known code'}"`);
  });
  // The response status text the Try it panel prints.
  for (const m of src.matchAll(/<ApiPlayground\b[\s\S]*?\/>/g)) {
    const status = /\bresponseStatus=\{(\d{3})\}/.exec(m[0])?.[1] ?? '200';
    const statusText = /\bresponseStatusText="([^"]*)"/.exec(m[0])?.[1] ?? null;
    if (statusText !== null && statusText !== REASON_PHRASES[status]) out.push(`${at(m.index)}: responseStatusText="${statusText}" on status ${status}; it prints the reason phrase "${REASON_PHRASES[status] ?? 'of a known code'}"`);
  }
  // Code blocks: the language, and a tab title only the language's own.
  for (const m of src.matchAll(/^[ \t]*```([^\n`]*)$/gm)) {
    const info = m[1].trim();
    if (!info) continue;
    const [lang, ...rest] = info.split(/\s+/);
    if (!(lang in CODE_LANGS)) continue;
    const title = rest.join(' ');
    if (title && title !== CODE_LANGS[lang]) out.push(`${at(m.index)}: a ${lang} block titled "${title}"; its tab title is ${CODE_LANGS[lang] ? `"${CODE_LANGS[lang]}"` : 'none'}`);
  }
  return out;
}
