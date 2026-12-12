/**
 * The HTTP method of each API reference page, read from the page itself.
 *
 * Every endpoint page under src/pages/docs/api renders one <ApiPlayground method="..."> and that
 * prop drives the page's badge, its code samples and Send. Anything else that shows a method for a
 * page (the docs left nav, the Try it explorer's endpoint list) takes it from here, so it cannot
 * disagree with the page. There is no guessing from titles and no default: a page without a
 * playground has no method, and a playground without a valid method fails the build.
 *
 * Launch-review finding (r2): the left nav guessed the verb from the title ("Update" -> PATCH on PUT
 * pages, "Export" -> GET on a POST page) and the explorer list fell back to GET, so 29 of 145 badges
 * were false while the pages themselves were right.
 */
import fs from 'node:fs';
import path from 'node:path';

export const HTTP_METHODS = Object.freeze(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
export const API_PAGES_DIR = 'src/pages/docs/api';
/** The one base URL every API page's Try it uses (api-route-check.mjs requires it). */
export const API_BASE = 'https://api.futureagi.com';

/** Throws unless `method` is one of HTTP_METHODS, exactly (upper case). */
export function assertHttpMethod(method, where = 'ApiPlayground') {
  if (!HTTP_METHODS.includes(method)) {
    throw new Error(`${where}: method must be one of ${HTTP_METHODS.join(', ')}, got ${JSON.stringify(method)}`);
  }
  return method;
}

/** The text of each top-level attribute of the JSX tag whose attributes start at `start`. */
function tagAttributes(source, start) {
  const attrs = new Map();
  let i = start;
  let depth = 0;
  let quote = '';
  let name = '';
  let valueStart = -1;
  const close = (end) => {
    if (name && valueStart >= 0) attrs.set(name, source.slice(valueStart, end).trim());
    name = '';
    valueStart = -1;
  };
  for (; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) { quote = ''; if (depth === 0) close(i + 1); }
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{') { depth++; continue; }
    if (c === '}') { depth--; if (depth === 0) close(i + 1); continue; }
    if (depth > 0) continue;
    if (c === '>' || (c === '/' && source[i + 1] === '>')) return attrs;
    const m = /^([A-Za-z_][\w-]*)\s*=\s*/.exec(source.slice(i, i + 80));
    if (m && !/[\w-]/.test(source[i - 1] || '')) {
      name = m[1];
      i += m[0].length - 1;
      valueStart = i + 1;
    }
  }
  throw new Error('unterminated tag');
}

/**
 * The method of the one <ApiPlayground> in an MDX page's source, or null when the page has none.
 * Accepts method="X", method='X', method={"X"} and method={'X'}. Throws when the playground has no
 * method, an unknown one, or the page has more than one playground.
 */
export function parsePlaygroundMethod(source, where = 'page') {
  return parsePlayground(source, where)?.method ?? null;
}

/** A string attribute's value (`"x"`, `'x'`, `{"x"}` or `{'x'}`), or null for anything else. */
function stringValue(raw) {
  const m = /^(?:"([^"]*)"|'([^']*)'|\{\s*(?:"([^"]*)"|'([^']*)')\s*\})$/.exec(raw ?? '');
  return m ? m[1] ?? m[2] ?? m[3] ?? m[4] : null;
}

/**
 * The endpoint an MDX page documents: { method, endpoint, baseUrl, contentType, parametersSource,
 * requestBodySource, hiddenFieldsSource, responseExampleSource, responseStatusSource } from its one
 * <ApiPlayground>, or null when the page
 * has none. `endpoint` is the path template as written ("/model-hub/develops/{id}/update_cell_value/"),
 * the *Source fields the raw text inside the prop's braces (or null when the prop is absent).
 * Throws on the cases parsePlaygroundMethod documents.
 */
export function parsePlayground(source, where = 'page') {
  const starts = [...source.matchAll(/<ApiPlayground(?=[\s/>])/g)].map((m) => m.index);
  if (starts.length === 0) return null;
  if (starts.length > 1) throw new Error(`${where}: ${starts.length} <ApiPlayground> elements; a page documents one endpoint`);
  let attrs;
  try { attrs = tagAttributes(source, starts[0] + '<ApiPlayground'.length); } catch (e) { throw new Error(`${where}: <ApiPlayground> ${e.message}`); }
  const raw = attrs.get('method');
  if (raw === undefined) throw new Error(`${where}: <ApiPlayground> has no method`);
  const method = assertHttpMethod(stringValue(raw) ?? raw, `${where}: <ApiPlayground> method`);
  const inner = (name) => {
    const raw = attrs.get(name);
    return raw === undefined ? null : raw.replace(/^\{([\s\S]*)\}$/, '$1').trim();
  };
  return {
    method,
    endpoint: stringValue(attrs.get('endpoint')),
    baseUrl: stringValue(attrs.get('baseUrl')),
    contentType: stringValue(attrs.get('contentType')),
    parametersSource: inner('parameters'),
    requestBodySource: inner('requestBody'),
    hiddenFieldsSource: inner('hiddenFields'),
    responseExampleSource: inner('responseExample'),
    responseStatusSource: inner('responseStatus'),
  };
}

/** A site href in the one form used as a key here: no hash, query, trailing slash or /index. */
export function normalizeApiHref(href) {
  return String(href).split('#')[0].split('?')[0].replace(/\/index(?:\.html)?$/, '').replace(/\/+$/, '') || '/';
}

const cache = new Map();

/**
 * Map of href (normalized) -> method for every page under src/pages/docs/api that has a playground,
 * read from `root` (the repo root; Astro builds from it, and bundles this file, so the default is
 * process.cwd()). Read once per root.
 */
export function loadApiPageMethods(root = process.cwd()) {
  const key = path.resolve(root);
  if (cache.has(key)) return cache.get(key);
  const pagesDir = path.join(key, 'src/pages');
  const out = new Map();
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) { walk(full); continue; }
      if (!/\.mdx?$/.test(ent.name)) continue;
      const rel = path.relative(key, full);
      const method = parsePlaygroundMethod(fs.readFileSync(full, 'utf8'), rel);
      if (!method) continue;
      const href = normalizeApiHref('/' + path.relative(pagesDir, full).split(path.sep).join('/').replace(/\.mdx?$/, ''));
      out.set(href, method);
    }
  };
  walk(path.join(key, API_PAGES_DIR));
  cache.set(key, out);
  return out;
}

/** The method of the API page at `href`, or null when that page has no playground (or no page). */
export function apiPageMethod(href, root = process.cwd()) {
  if (!href) return null;
  return loadApiPageMethods(root).get(normalizeApiHref(href)) ?? null;
}
