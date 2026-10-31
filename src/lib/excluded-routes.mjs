import routes from '../data/excluded-routes.json' with { type: 'json' };

// Unlike hidden-routes (noindex), these URLs must not exist in the static output.
// Holds remain after a producer rename: corrected output AND an owner-gated
// publication receipt must be accepted before removing a route from the policy.
export const excludedRoutes = routes;
export const hasExcludedRoutes = routes.pages.length + routes.subtrees.length > 0;
const SITE = 'https://docs.futureagi.com';
const pages = new Set(routes.pages);

/** Match both slash forms, output aliases and Markdown twins, never another site. */
export function isExcludedRoute(href, base = '/') {
  if (!hasExcludedRoutes || !href) return false;
  try {
    const url = new URL(href, new URL(base, SITE));
    if (url.origin !== SITE) return false;
    const route = decodeURIComponent(url.pathname).replace(/\/+$/, '').replace(/\.(?:html|md)$/, '').replace(/\/index$/, '') || '/';
    return pages.has(route) || routes.subtrees.some((prefix) => route === prefix || route.startsWith(`${prefix}/`));
  } catch {
    return false;
  }
}
