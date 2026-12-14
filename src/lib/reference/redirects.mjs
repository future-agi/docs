/**
 * Redirects the reference owns: every v1 URL that moved in Reference v2 (the
 * root module's 'index' segment, v1 category listings; routes.mjs),
 * '/reference/javascript' (a LangChain habit) to '/reference/typescript', and
 * each old '/docs/api/<tag>/<page>' to its REST
 * operation, matched by HTTP method and path (the old pages carry
 * <ApiPlayground method= endpoint=>). Only active with real data: with the
 * built-in sample data the old API pages stay.
 */
import fs from 'node:fs';
import path from 'node:path';
import { getModel, resolveDataDir } from './load.mjs';
import { routeOf } from './model.mjs';
import { legacyRoutes } from './routes.mjs';

/**
 * Symbol pages that were published from a non-public Omega commit for symbols Omega withdrew
 * (OME-2569). Each id's old route redirects to its package page, so a cached or bookmarked link
 * lands on the package instead of a 404, and the stub (noindex) leaves the sitemap.
 */
export const WITHDRAWN_SYMBOL_IDS = [
  'typescript:omega-core/index/ANTHROPIC_OAUTH_BETA_HEADER',
  'typescript:omega-core/index/ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK',
];

/** { oldRoute: packageRoute } for each withdrawn id whose package is in the model and that the model no longer has. */
export function withdrawnSymbolRedirects(model) {
  const map = {};
  for (const id of WITHDRAWN_SYMBOL_IDS) {
    if (model.symbols.has(id)) continue;
    const pkg = [...model.packages.values()].find((e) => id.startsWith(`${e.pkg.id}/`));
    if (pkg) map[routeOf(id)] = pkg.route;
  }
  return map;
}

/** '/a/{id}/' and '/a/:id' and '/a/<id>' compare equal; trailing slash ignored. */
export const normPath = (p) => String(p).replace(/\{[^}]*\}|:[A-Za-z_]+|<[^>]*>/g, '{}').replace(/\/+$/, '').toLowerCase();

export function oldApiPages(root = 'src/pages/docs/api') {
  const out = [];
  const walk = (dir) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!e.name.endsWith('.mdx') || e.name === 'index.mdx') continue;
      const text = fs.readFileSync(full, 'utf8').slice(0, 4000);
      const method = text.match(/method="([A-Za-z]+)"/)?.[1];
      const endpoint = text.match(/endpoint="([^"]+)"/)?.[1];
      if (!method || !endpoint) continue;
      const rel = path.relative(root, full).replace(/\.mdx$/, '').split(path.sep).join('/');
      out.push({ route: `/docs/api/${rel}`, method: method.toLowerCase(), endpoint });
    }
  };
  walk(root);
  return out;
}

export function matchOperations(model, pages) {
  const byKey = new Map();
  for (const s of model.symbols.values()) {
    if (s.kind !== 'operation' || !s.rest) continue;
    const k = `${s.rest.method} ${normPath(s.rest.path)}`;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(s);
  }
  const map = {};
  const unmatched = [];
  for (const p of pages) {
    const hits = byKey.get(`${p.method} ${normPath(p.endpoint)}`);
    if (hits?.length) map[p.route] = routeOf(hits[0].id); else unmatched.push(p.route);
  }
  return { map, unmatched };
}

export function referenceRedirects(opts = {}) {
  const { fixtures } = opts.dir ? { fixtures: false } : resolveDataDir();
  if (fixtures) return {};
  const model = getModel(opts);
  const map = { '/reference/javascript': '/reference/typescript' };
  for (const e of model.packages.values()) if (e.pkg.language === 'typescript') map[`/reference/javascript/${e.pkg.slug}`] = e.route;
  for (const e of model.packages.values()) for (const f of e.pkg.formerSlugs || []) map[`/reference/${e.pkg.language}/${f}`] = e.route;
  for (const [from, to] of legacyRoutes(model)) map[from] = to;
  Object.assign(map, withdrawnSymbolRedirects(model));
  Object.assign(map, matchOperations(model, oldApiPages()).map);
  return map;
}
