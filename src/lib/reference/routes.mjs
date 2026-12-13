/**
 * URL rules of the reference (spec section 1.3).
 *
 *   v2  '<lang>:<pkg>/<module...>/<slug>'  ->  '/reference/<lang>/<pkg>/<module...>/<slug>',
 *       with the root module's segment ('index': TypeScript's '.' export, a
 *       Python package root) removed. A root module has no page of its own.
 *   v1  the same with the 'index' segment kept (legacyRouteOf); every v1 route
 *       that moved gets a redirect stub (legacyRoutes).
 *
 * '-' is a reserved segment for pages that are not symbols: '-/all', '-/modules',
 * '-/readme', '-/<topic>', and '-/<group>' under an interface.
 */
import { isExcludedRoute } from '../excluded-routes.mjs';

export const BASE = '/reference';
export const ROOT_SLUG = 'index';
const V1_BIG_MODULE = 400; // v1: modules over this size were split into category listings
const V1_PAGE_SIZE = 500;

/** Path of an id below '/reference', with ':' turned into '/'. */
const pathOf = (id) => id.replace(':', '/');

/** v2 route of a package, module or symbol id (pure: no model needed). */
export function routeOf(id) {
  const [lang, rest] = id.split(':');
  const segs = rest.split('/');
  if (segs[1] === ROOT_SLUG) segs.splice(1, 1);
  return `${BASE}/${lang}/${segs.join('/')}`;
}
/** v1 route: the id as a path, 'index' segment included. */
export const legacyRouteOf = (id) => `${BASE}/${pathOf(id)}`;
export const isRootModuleId = (id) => id.split(':')[1]?.split('/')[1] === ROOT_SLUG && id.split('/').length === 2;

// v1 category listing of a big module, kept only to redirect its old URLs.
const v1Slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9._]+/g, '-').replace(/^-+|-+$/g, '') || 'other';
function v1CategoryOf(sym) {
  if (sym.category) return sym.category;
  const p = sym.source?.path || '';
  const m = p.match(/(?:^|\/)src\/((?:[^/]+\/)+)[^/]+$/);
  if (m) return m[1].replace(/\/$/, '').split('/').slice(0, 2).join('/');
  const parts = p.split('/');
  return parts.length > 2 ? parts[parts.length - 2] : 'Other';
}
const byName = (a, b) => { const x = a.name.toLowerCase(); const y = b.name.toLowerCase(); return x < y ? -1 : x > y ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0; };

/**
 * The README page of a package: its own, else, for a CLI, the README of the TypeScript package it installs
 * from (cli:omega -> @omega/cli; recheck r2 R2-P1-5), else null. `model.routes` decides what exists.
 */
export function readmeRouteOf(model, e) {
  const own = `${e.route}/-/readme`;
  if (model.routes.has(own)) return own;
  if (e.pkg.language !== 'cli') return null;
  const npm = e.pkg.registry?.name || e.pkg.name;
  for (const o of model.packages.values()) {
    if (o.pkg.language === 'typescript' && o.pkg.name === npm && model.routes.has(`${o.route}/-/readme`)) return `${o.route}/-/readme`;
  }
  return null;
}

/**
 * Every v1 URL that no longer exists, mapped to its v2 page: root-module
 * symbols, root module pages and the v1 category listings of big modules,
 * and a CLI's README that is now its TypeScript package's.
 * Returns Map(oldRoute -> newRoute). `model.routes` decides what exists.
 */
export function legacyRoutes(model) {
  const out = new Map();
  const add = (from, to) => { if (!isExcludedRoute(from) && !isExcludedRoute(to) && from !== to && !model.routes.has(from) && model.routes.has(to.split('#')[0].split('?')[0])) out.set(from, to); };
  for (const m of model.modules.values()) {
    if (m.mod.slug !== ROOT_SLUG) continue;
    const pkgRoute = model.packages.get(m.pkgId).route;
    add(legacyRouteOf(m.mod.id), pkgRoute);
    for (const s of m.symbols) {
      if (s.id.startsWith('cli:')) continue;
      add(legacyRouteOf(s.id), routeOf(s.id));
    }
  }
  // v1 listings: '<module>/-/<category>[/<n>]' for modules over 400 symbols.
  for (const m of model.modules.values()) {
    if (m.symbols.length <= V1_BIG_MODULE || m.pkgId.startsWith('cli:')) continue;
    const e = model.packages.get(m.pkgId);
    const cats = new Map();
    for (const s of [...m.symbols].sort(byName)) { const c = v1CategoryOf(s); (cats.get(c) || cats.set(c, []).get(c)).push(s); }
    const seen = new Set();
    for (const [name, list] of [...cats.entries()].sort((a, b) => (a[0].toLowerCase() < b[0].toLowerCase() ? -1 : 1))) {
      let slug = v1Slugify(name);
      while (seen.has(slug)) slug += '-x';
      seen.add(slug);
      const pages = Math.max(1, Math.ceil(list.length / V1_PAGE_SIZE));
      for (let n = 1; n <= pages; n++) {
        const slice = list.slice((n - 1) * V1_PAGE_SIZE, n * V1_PAGE_SIZE);
        const from = `${legacyRouteOf(m.mod.id)}/-/${slug}${n > 1 ? `/${n}` : ''}`;
        const topics = new Set(slice.map((s) => model.symTopic.get(s.id)?.slug).filter(Boolean));
        const topic = topics.size === 1 ? e.topics.find((t) => t.slug === [...topics][0]) : null;
        let to;
        if (topic) to = `${e.route}/-/${topic.slug}`;
        else if (m.mod.slug === ROOT_SLUG && model.routes.has(`${e.route}/-/all`)) {
          const at = e.allOrder ? e.allOrder.indexOf(slice[0].id) : -1;
          const page = at < 0 ? 1 : Math.floor(at / V1_PAGE_SIZE) + 1;
          to = page > 1 ? `${e.route}/-/all/${page}` : `${e.route}/-/all`;
        } else to = m.route;
        add(from, to);
      }
    }
  }
  // A CLI README that moved to its TypeScript package (cli:omega's stub, dropped at Omega fe97ffe83).
  for (const e of model.packages.values()) {
    if (e.pkg.language !== 'cli') continue;
    const to = readmeRouteOf(model, e);
    if (to) add(`${e.route}/-/readme`, to);
  }
  return out;
}
