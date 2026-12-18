/**
 * @module omega/lib/links
 *
 * Link destinations in a twin, rewritten for this site. The twins link to each other with
 * relative `.md` paths (resolved against the twin's own place in the Omega site) and to the
 * Omega repository with absolute GitHub URLs. So:
 *
 * - `http(s):`, `mailto:` and other schemes are kept;
 * - a link to another twin (or its `.html` page, or a directory holding an index page)
 *   becomes `/docs/omega/<route>`, with its `#anchor` translated to this site's heading id;
 * - a `#anchor` on the same page is translated the same way;
 * - an image the Omega site copied under `assets/` is copied to public/omega/ and linked there;
 * - anything else (a link to `llms.txt`, a file outside the site) cannot be served here: the
 *   link is dropped and its text kept, and the report lists it.
 *
 * Anchors: Omega gives headings GitHub's ids; this site gives them the ids Astro's MDX
 * pipeline computes (after smartypants). headings.mjs maps one to the other per page. An
 * anchor pointing at a page's title (its first `#` heading, which the layout draws) is dropped.
 */

import path from 'node:path';
import { ASSETS_URL } from './routes.mjs';

const IMAGE = /\.(png|jpe?g|gif|svg|webp|avif|ico)$/i;

/**
 * @param {object} options
 * @param {Map<string, object>} options.bySitePath  site-relative path (`a/b.md`, `a/b.html`) -> page
 * @param {Map<string, object>} options.routes      slug -> { href }
 * @param {(slug: string, anchor: string) => string|null} options.mapAnchor  this site's id, '' for the title, null when unknown
 * @param {(sitePath: string) => boolean} options.assetExists
 */
export function createLinkRewriter({ bySitePath, routes, mapAnchor, assetExists }) {
  return function rewriterFor(page, report) {
    const from = page.markdown; // e.g. "orchestration/governed-processes.md"
    const anchorFor = (slug, fragment, { samePage = false } = {}) => {
      if (!fragment) return '';
      let decoded = fragment;
      try {
        decoded = decodeURIComponent(fragment);
      } catch {}
      const mapped = mapAnchor(slug, decoded, { samePage });
      if (mapped === null) {
        report.unresolvedAnchors.push({ from: page.slug, to: slug, anchor: decoded });
        return `#${fragment}`;
      }
      if (mapped !== decoded) report.translatedAnchors += 1;
      return mapped === '' ? '' : `#${mapped}`;
    };

    return function rewriteLink(href) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) {
        report.external += 1;
        return href;
      }
      const hash = href.indexOf('#');
      const pathPart = hash >= 0 ? href.slice(0, hash) : href;
      const fragment = hash >= 0 ? href.slice(hash + 1) : '';
      if (pathPart === '') {
        report.internal += 1;
        return anchorFor(page.slug, fragment, { samePage: true }) || '#';
      }
      let decodedPath = pathPart;
      try {
        decodedPath = decodeURI(pathPart);
      } catch {}
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), decodedPath));
      if (target.startsWith('../')) {
        report.dropped.push({ from: page.slug, href, why: 'outside the Omega site' });
        return null;
      }
      const clean = target.replace(/\/$/, '');
      const candidates = [clean, `${clean}.md`, `${clean}/index.md`, clean.replace(/\.html$/, '.md')];
      const found = candidates.map((candidate) => bySitePath.get(candidate)).find(Boolean);
      if (found) {
        report.internal += 1;
        return `${routes.get(found.slug).href}${anchorFor(found.slug, fragment)}`;
      }
      if (IMAGE.test(clean) && assetExists(clean)) {
        report.assets.add(clean);
        return `${ASSETS_URL}/${clean.replace(/^assets\//, '')}`;
      }
      report.dropped.push({ from: page.slug, href, why: 'not a page of the Omega site' });
      return null;
    };
  };
}

export function newLinkReport() {
  return { internal: 0, external: 0, translatedAnchors: 0, unresolvedAnchors: [], dropped: [], assets: new Set() };
}
