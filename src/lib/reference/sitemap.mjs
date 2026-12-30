/**
 * The sitemap lists only the main reference pages: the reference home, one page per
 * interface and each package's main page. Module, listing and symbol pages stay on the
 * site, reached from those pages and from search, but are not listed one by one.
 * Retired packages (`publish.deprecatedPackages`) are not listed at all.
 */
export function referenceSitemapRoutes(model) {
  const retired = model.config?.publish?.deprecatedPackages || {};
  const out = new Set();
  for (const r of model.routes.values()) {
    if (r.type === 'home' || r.type === 'language') out.add(r.route);
    else if (r.type === 'package' && !retired[r.id]) out.add(r.route);
  }
  return out;
}

/** Every reference route the sitemap leaves out: all of the model's routes but the main ones. */
export function referenceRoutesNotInSitemap(model) {
  const keep = referenceSitemapRoutes(model);
  return [...model.routes.keys()].filter((route) => !keep.has(route));
}
