import routes from '../data/hidden-routes.json' with { type: 'json' };
import { hasExcludedRoutes, isExcludedRoute } from './excluded-routes.mjs';

/** Listing policy: noindex routes plus routes excluded from the build entirely. */
const hidden = new Set(routes);
const SITE = 'https://docs.futureagi.com';
export const hasHiddenRoutes = hidden.size > 0 || hasExcludedRoutes;

/** Match links as well as pathnames, but never hide a different site's URL. */
export function isHiddenRoute(href, base = '/') {
  if (isExcludedRoute(href, base)) return true;
  if (!hidden.size || !href) return false;
  try {
    const url = new URL(href, new URL(base, SITE));
    if (url.origin !== SITE) return false;
    const route = url.pathname.replace(/\/+$/, '').replace(/\.html$/, '').replace(/\/index$/, '') || '/';
    return hidden.has(route);
  } catch {
    return false;
  }
}

/** An empty policy is an identity operation, including object identity/order. */
export function filterNavigation(entries) {
  if (!hasHiddenRoutes) return entries;
  const firstHref = (entry) => entry.href || ['items', 'groups', 'tabs']
    .flatMap((key) => entry[key] || []).map(firstHref).find(Boolean);
  const visit = (entry) => {
    const next = { ...entry };
    const children = ['items', 'groups', 'tabs'].filter((key) => Array.isArray(entry[key]));
    for (const key of children) next[key] = entry[key].map(visit).filter(Boolean);
    if (isHiddenRoute(next.href)) {
      delete next.href;
      const fallback = firstHref(next);
      if (!fallback) return null;
      next.href = fallback;
    }
    if (!next.href && children.length && children.every((key) => !next[key].length)) return null;
    return next;
  };
  return entries.map(visit).filter(Boolean);
}

/** Preserve existing noindex bytes when the route policy is empty. */
export function routeIndexing(href, noindex = false) {
  const routeHidden = isHiddenRoute(href);
  return {
    noindex: noindex || routeHidden,
    robots: routeHidden ? 'noindex, follow' : noindex ? 'noindex' : undefined,
  };
}
