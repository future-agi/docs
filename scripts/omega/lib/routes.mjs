/**
 * @module omega/lib/routes
 *
 * Where each Omega page lives on this site. A page with slug `a/b` is the file
 * `src/pages/docs/omega/a/b.mdx`, served at `/docs/omega/a/b`. An index page (`index`,
 * `a/index`) is its directory's `index.mdx`, served at the directory's URL (`/docs/omega`,
 * `/docs/omega/a`), unless a page `a` already claims that URL, in which case the index page
 * becomes `a/overview`. Two pages may never share a URL, and no two URLs may differ only in
 * case (macOS file systems cannot hold both files).
 */

import { dotRoute } from '../../../src/lib/dot-route.mjs';

export const ROUTE_BASE = '/docs/omega';
export const PAGES_DIR = 'src/pages/docs/omega';
export const ASSETS_DIR = 'public/omega';
export const ASSETS_URL = '/omega';

/**
 * Plan every page's route. Returns a Map slug -> { route, href, file } where `route` is
 * the path under /docs/omega ('' for the root), `href` the site URL and `file` the MDX file
 * relative to PAGES_DIR.
 */
export function planRoutes(pages) {
  const slugs = new Set(pages.map((page) => page.slug));
  const plan = new Map();
  for (const page of pages) {
    let route;
    let file;
    if (page.slug === 'index') {
      route = '';
      file = 'index.mdx';
    } else if (page.slug.endsWith('/index')) {
      const directory = page.slug.slice(0, -'/index'.length);
      if (slugs.has(directory)) {
        route = `${directory}/overview`;
        file = `${route}.mdx`;
      } else {
        route = directory;
        file = `${directory}/index.mdx`;
      }
    } else {
      route = page.slug;
      file = `${page.slug}.mdx`;
    }
    if (!/^[A-Za-z0-9][\w./-]*$/.test(file) || /(^|\/)[_.]/.test(file) || /[[\]]/.test(file)) {
      throw new Error(`page ${page.slug} maps to ${file}, which Astro would not serve as a page`);
    }
    plan.set(page.slug, { route, href: route ? dotRoute(`${ROUTE_BASE}/${route}`) : ROUTE_BASE, file });
  }
  const seen = new Map();
  for (const [slug, { href }] of plan) {
    const key = href.toLowerCase();
    if (seen.has(key)) throw new Error(`pages ${seen.get(key)} and ${slug} would both be served at ${href}`);
    seen.set(key, slug);
  }
  return plan;
}
