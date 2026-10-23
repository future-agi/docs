/**
 * The view behind every API endpoint page, and the authentication it requires, resolved from the
 * backend's Django URLconf (src/lib/api/django-urls.mjs) and committed as src/data/api/
 * backend-views.json so the check runs offline in CI. The file is resolved at the backend commit
 * the REST Reference data is (reference.lock.json), so the two offline sources describe one backend;
 * the check fails when their commits differ. `api-contract-check --git <repo> --ref <that commit>
 * --write-views` rewrites it. Under --git or --platform at any other commit, pages are compared with
 * a fresh resolution, and how it differs from the committed file is printed as notes.
 *
 * Authentication: APIKeyAuthentication (accounts/authentication.py) reads X-Api-Key and
 * X-Secret-Key on every request, but only refuses a request without them when the view's permission
 * classes require a user. REST_FRAMEWORK in tfc/settings/settings.py sets no
 * DEFAULT_PERMISSION_CLASSES, so a view that names none gets DRF's default, AllowAny. Launch-review
 * finding (r4 docs truth sweep): the Health Check page marked both keys required; HealthCheckView
 * names no permission class, so it answers without them.
 */
import { findClass, resolveView, urlRoutes } from './django-urls.mjs';
import { classBases, classMethods, pythonSymbolSource } from './python-source.mjs';
import { scanHandler } from './status-scan.mjs';
import { classResolver, functionResolver } from './python-calls.mjs';
import { bodyReadContract } from './body-reads.mjs';
import { unvalidatedBodyContract } from './serializer-reads.mjs';

export const VIEWS_FILE = 'src/data/api/backend-views.json';
export const SETTINGS_FILE = 'futureagi/tfc/settings/settings.py';

/** Permission classes the check knows the meaning of: true = the request needs an authenticated user. */
export const KNOWN_PERMISSIONS = Object.freeze({
  IsAuthenticated: true,
  AllowAny: false,
});

/** { required, why } for a committed or freshly resolved entry; throws on an unknown permission class. */
export function authOf(entry) {
  if (entry.noAuth) return { required: false, why: `${entry.symbol} empties authentication_classes, so no key is read` };
  const perms = entry.permission;
  if (!perms || !perms.length) {
    return { required: false, why: `${entry.symbol} names no permission class, so DRF's default AllowAny applies (REST_FRAMEWORK sets no DEFAULT_PERMISSION_CLASSES)` };
  }
  const unknown = perms.filter((p) => !(p in KNOWN_PERMISSIONS));
  if (unknown.length) throw new Error(`${entry.symbol}: unknown permission class ${unknown.join(', ')} (add it to KNOWN_PERMISSIONS in src/lib/api/backend-views.mjs)`);
  const required = perms.some((p) => KNOWN_PERMISSIONS[p]);
  return { required, why: `${entry.symbol} has permission_classes ${perms.join(', ')}${entry.permissionFrom ? ` (from ${entry.permissionFrom.replace(/^futureagi\//, '')})` : ''}` };
}

/** Read query serializer fields and the validator metadata needed by a docs page. */
function queryFieldMetadata(raw) {
  const text = String(raw);
  const helper = /(?:^|\b)([A-Za-z_]\w*Field)\s*\(/.exec(text)?.[1] || '';
  const lower = helper.toLowerCase();
  let kind = 'any';
  if (lower.includes('boolean')) kind = 'boolean';
  else if (lower.includes('integer')) kind = 'integer';
  else if (lower.includes('float') || lower.includes('decimal') || lower.includes('number')) kind = 'number';
  else if (lower.includes('uuid') || lower.includes('char') || lower.includes('choice') || lower.includes('date') || lower.includes('url')) kind = 'string';
  else if (lower.includes('list') || lower.includes('repeated') || lower.includes('array')) kind = 'array';
  else if (lower.includes('dict') || lower.includes('json') || lower.includes('object')) kind = 'object';
  const out = { kind, required: !/\brequired\s*=\s*False\b/.test(text) };
  const number = (name) => {
    const m = new RegExp(`\\b${name}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`).exec(text);
    return m ? Number(m[1]) : undefined;
  };
  for (const [key, name] of [['minimum', 'min_value'], ['maximum', 'max_value'], ['minLength', 'min_length'], ['maxLength', 'max_length']]) {
    const value = number(name);
    if (value !== undefined) out[key] = value;
  }
  const choices = /\bchoices\s*=\s*\[([^\]]*)\]/.exec(text);
  if (choices) {
    const values = [...choices[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
    if (values.length) out.enum = values;
  }
  return out;
}

function classFieldAssignments(source) {
  const lines = source.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const first = /^ {4}([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(lines[i]);
    if (!first || first[1] === 'Meta') continue;
    let raw = first[2];
    let depth = (raw.match(/[([{]/g) || []).length - (raw.match(/[)\]}]/g) || []).length;
    for (let j = i + 1; depth > 0 && j < lines.length; j++) {
      raw += ` ${lines[j].trim()}`;
      depth += (lines[j].match(/[([{]/g) || []).length - (lines[j].match(/[)\]}]/g) || []).length;
      i = j;
    }
    out.push([first[1], raw]);
  }
  return out;
}

function querySerializerShape(readFile, file, name, seen = new Set()) {
  if (!file || !name || seen.has(`${file}:${name}`)) return { fields: [], parameters: {}, strict: false };
  seen.add(`${file}:${name}`);
  const found = findClass(readFile, file, name);
  if (!found) return { fields: [], parameters: {}, strict: false, missing: `${name} in ${file}` };
  const fields = new Set();
  const parameters = {};
  let strict = false;
  for (const base of classBases(found.source)) {
    const inherited = querySerializerShape(readFile, found.file, base, seen);
    for (const field of inherited.fields) fields.add(field);
    Object.assign(parameters, inherited.parameters);
    strict ||= inherited.strict;
  }
  strict ||= classBases(found.source).some((base) => base === 'StrictInputSerializer');
  for (const [field, raw] of classFieldAssignments(found.source)) {
    // Query serializers use DRF fields or one of the project's query-field helpers. Keep this
    // conservative so class constants do not become documented query parameters.
    if (!/\b(?:serializers\.)?\w*Field\s*\(|\b(?:filter|repeated|sort|page|query)_[A-Za-z_]*\s*\(/.test(raw)) continue;
    fields.add(field);
    parameters[field] = queryFieldMetadata(raw);
  }
  return { fields: [...fields].sort(), parameters, strict };
}

function queryContract(readFile, view) {
  if (!readFile || !view?.file) return null;
  let classSource = '';
  try { classSource = findClass(readFile, view.file, view.cls)?.source || ''; } catch { /* checked below */ }
  let serializer = view.validates?.querySerializer || null;
  if (!serializer) {
    // A few older list views validate request.query_params manually inside get_queryset instead of
    // naming the serializer in @validated_request (AnnotationsLabelsViewSet is one example).
    // Do not scan the whole viewset for every route: a shared get_queryset helper must not make
    // create/update/delete pages claim the list endpoint's filters.
    const own = classMethods(classSource).find((m) => m.name === view.handler)?.source || '';
    const searchSource = ['list', 'get'].includes(view.handler) ? classSource : own;
    const match = /\b([A-Za-z_]\w*)\s*\(\s*data\s*=\s*(?:self\.)?request\.query_params\b/g.exec(searchSource);
    serializer = match?.[1] || null;
  }
  const shape = serializer ? querySerializerShape(readFile, view.file, serializer) : { fields: [], strict: false };
  const framework = view.validates?.frameworkQueryParams || [];
  if (!serializer && !framework.length) return null;
  const parameters = { ...shape.parameters };
  for (const name of framework) parameters[name] = { kind: 'integer', required: false };
  return {
    serializer,
    fields: shape.fields,
    parameters,
    framework,
    accepted: [...new Set([...shape.fields, ...framework])].sort(),
    strict: shape.strict,
    ...(shape.missing ? { missing: shape.missing } : {}),
  };
}

/** Resolve every page: { entries: { rel: entry }, problems: [string] }. */
export function resolvePageViews(pages, readFile) {
  const cache = new Map();
  const cached = (p) => {
    if (!cache.has(p)) { try { cache.set(p, readFile(p)); } catch (e) { cache.set(p, e); } }
    const v = cache.get(p);
    if (v instanceof Error) throw v;
    return v;
  };
  // The word search body-carriers.mjs uses to find the readers of a carrier class.
  if (typeof readFile.grep === 'function') {
    const found = new Map();
    cached.grep = (word) => { if (!found.has(word)) found.set(word, readFile.grep(word)); return found.get(word); };
  }
  const routes = urlRoutes(cached);
  const resolve = { resolve: functionResolver(cached), resolveClass: classResolver(cached) };
  const entries = {};
  const problems = [];
  for (const pg of pages) {
    const r = resolveView(routes, pg.method, pg.endpoint);
    if (r.error) { problems.push(`${pg.rel}: ${r.error}`); continue; }
    let scan = null;
    try { scan = scanOf(cached, r, resolve); } catch (e) { problems.push(`${pg.rel}: cannot read the handler's code (${e.message})`); continue; }
    const entry = {
      method: pg.method, endpoint: pg.endpoint, file: r.file, symbol: r.symbol, handler: r.handler,
      kind: r.kind, handlerFrom: r.handlerFrom, validates: r.validates, bodyDeclared: r.bodyDeclared,
      permission: r.permission, permissionFrom: r.permissionFrom, noAuth: r.noAuth,
      scan,
    };
    // Without a complete contract, the keys some followed code reads by name (bodySeen): a documented
    // field outside them must cite the code that reads it (request-compare.mjs compareUnseenReads).
    const seen = new Set();
    // A handler without validated_request reads request.data itself, or hands it to a serializer it
    // saves (serializer-reads.mjs); one with it, through its validated body (body-reads.mjs).
    const body = r.validates?.request ? bodyReadContract(cached, r, 5, seen) : unvalidatedBodyContract(cached, r);
    if (body) entry.bodyContract = body;
    else if (r.validates?.request && r.handlerFrom !== 'rest_framework') entry.bodySeen = [...seen].sort();
    const query = queryContract(cached, { ...r, cls: r.cls });
    if (query) entry.queryContract = query;
    entries[pg.rel] = entry;
  }
  let settings = '';
  try { settings = cached(SETTINGS_FILE); } catch { problems.push(`${SETTINGS_FILE} is not in the backend`); }
  const rf = /^REST_FRAMEWORK\s*=\s*\{[\s\S]*?^\}/m.exec(settings);
  if (settings && (!rf || /DEFAULT_PERMISSION_CLASSES/.test(rf[0]))) {
    problems.push(`${SETTINGS_FILE}: REST_FRAMEWORK ${rf ? 'now sets DEFAULT_PERMISSION_CLASSES' : 'is not found'}; the AllowAny default in backend-views.mjs no longer holds`);
  }
  return { entries, problems };
}

/**
 * The status codes the handler's code and the functions it calls send (status-scan.mjs), or null for a handler DRF
 * defines (a mixin's retrieve, destroy, ...), whose codes the framework rules cover.
 */
function scanOf(readFile, r, resolve = null) {
  if (r.handlerFrom === 'rest_framework') return null;
  const [file, cls] = r.handlerFrom.split(':');
  const text = readFile(file);
  const classSource = pythonSymbolSource(text, cls);
  if (classSource === null) throw new Error(`${file}: class ${cls} not found`);
  const handlerSource = pythonSymbolSource(text, `${cls}.${r.handler}`);
  if (handlerSource === null) throw new Error(`${file}: ${cls}.${r.handler} not found`);
  return scanHandler(handlerSource, classSource, { ...resolve, file });
}

/** Differences between the committed entries and a fresh resolution, as problems. */
export function diffViews(committed, fresh) {
  const out = [];
  const keys = ['method', 'endpoint', 'file', 'symbol', 'handler', 'kind', 'handlerFrom', 'validates', 'bodyDeclared', 'permission', 'permissionFrom', 'noAuth', 'scan', 'queryContract', 'bodyContract', 'bodySeen'];
  for (const [rel, f] of Object.entries(fresh)) {
    const c = committed[rel];
    if (!c) { out.push(`${VIEWS_FILE}: no entry for ${rel} (run with --write-views)`); continue; }
    for (const k of keys) {
      if (JSON.stringify(c[k] ?? null) !== JSON.stringify(f[k] ?? null)) {
        out.push(`${VIEWS_FILE}: ${rel} ${k} is ${JSON.stringify(c[k] ?? null)}, the backend now resolves ${JSON.stringify(f[k] ?? null)} (run with --write-views)`);
      }
    }
  }
  for (const rel of Object.keys(committed)) if (!fresh[rel]) out.push(`${VIEWS_FILE}: ${rel} no longer resolves to a view`);
  return out;
}

/** Committed entries that name no current page, or pages with no entry. */
export function checkViewsFile(views, pages) {
  const out = [];
  const rels = new Set(pages.map((p) => p.rel));
  for (const rel of Object.keys(views.pages || {})) if (!rels.has(rel)) out.push(`${VIEWS_FILE}: ${rel} is not an endpoint page`);
  for (const p of pages) {
    const e = views.pages?.[p.rel];
    if (!e) continue;
    if (e.method !== p.method || e.endpoint !== p.endpoint) out.push(`${VIEWS_FILE}: ${p.rel} records ${e.method} ${e.endpoint}, the page documents ${p.method} ${p.endpoint} (run with --git and --write-views)`);
  }
  return out;
}
