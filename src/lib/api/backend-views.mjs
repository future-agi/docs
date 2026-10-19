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
import { resolveView, urlRoutes } from './django-urls.mjs';
import { pythonSymbolSource } from './python-source.mjs';
import { scanHandler } from './status-scan.mjs';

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

/** Resolve every page: { entries: { rel: entry }, problems: [string] }. */
export function resolvePageViews(pages, readFile) {
  const cache = new Map();
  const cached = (p) => {
    if (!cache.has(p)) { try { cache.set(p, readFile(p)); } catch (e) { cache.set(p, e); } }
    const v = cache.get(p);
    if (v instanceof Error) throw v;
    return v;
  };
  const routes = urlRoutes(cached);
  const entries = {};
  const problems = [];
  for (const pg of pages) {
    const r = resolveView(routes, pg.method, pg.endpoint);
    if (r.error) { problems.push(`${pg.rel}: ${r.error}`); continue; }
    let scan = null;
    try { scan = scanOf(cached, r); } catch (e) { problems.push(`${pg.rel}: cannot read the handler's code (${e.message})`); continue; }
    entries[pg.rel] = {
      method: pg.method, endpoint: pg.endpoint, file: r.file, symbol: r.symbol, handler: r.handler,
      kind: r.kind, handlerFrom: r.handlerFrom, validates: r.validates, bodyDeclared: r.bodyDeclared,
      permission: r.permission, permissionFrom: r.permissionFrom, noAuth: r.noAuth,
      scan,
    };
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
 * The status codes the handler's own code sends (status-scan.mjs), or null for a handler DRF
 * defines (a mixin's retrieve, destroy, ...), whose codes the framework rules cover.
 */
function scanOf(readFile, r) {
  if (r.handlerFrom === 'rest_framework') return null;
  const [file, cls] = r.handlerFrom.split(':');
  const text = readFile(file);
  const classSource = pythonSymbolSource(text, cls);
  if (classSource === null) throw new Error(`${file}: class ${cls} not found`);
  const handlerSource = pythonSymbolSource(text, `${cls}.${r.handler}`);
  if (handlerSource === null) throw new Error(`${file}: ${cls}.${r.handler} not found`);
  return scanHandler(handlerSource, classSource);
}

/** Differences between the committed entries and a fresh resolution, as problems. */
export function diffViews(committed, fresh) {
  const out = [];
  const keys = ['method', 'endpoint', 'file', 'symbol', 'handler', 'kind', 'handlerFrom', 'validates', 'bodyDeclared', 'permission', 'permissionFrom', 'noAuth', 'scan'];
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
