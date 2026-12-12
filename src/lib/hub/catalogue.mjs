/**
 * The omega repository's hub/ entries, checked in as src/data/hub-catalogue.json by scripts/hub/catalogue.mjs.
 * /hub lists them in every build: on their own when the build has no registry data, and after the registry's
 * listing when it has (then only the ones the registry has no page for, so nothing shows twice).
 * Each row is the entry's own manifest words (title, tagline, kind, tags, cover) and its repository path.
 */
import data from '../../data/hub-catalogue.json' with { type: 'json' };
import { LEGACY_PUBLISHER } from './legacy.mjs';
import { entryPagePlan } from './registry.mjs';

export const catalogue = data;

/**
 * PUBLIC_OMEGA_REPO_URL is the public repository base URL, read at build time by Astro's server-only
 * catalogue rendering (or from the build process environment in Node). Set it only once the public seed
 * repository is available, e.g. https://github.com/example/public-omega. Leave it unset to show
 * "Source: Coming soon" without a link. Rebuild the site after changing it; there is no internal-repo default.
 * The checked-in commit is provenance only: public seed repositories have different commit histories.
 */
export function catalogueSourceUrl(source, repoUrl = import.meta.env?.PUBLIC_OMEGA_REPO_URL ?? process.env.PUBLIC_OMEGA_REPO_URL) {
  const base = (repoUrl ?? '').trim().replace(/\/+$/, '');
  return base ? `${base}/tree/main/${source}` : null;
}

/** The registry reference an omega hub/ entry is published under. */
export const catalogueRef = (id) => `${LEGACY_PUBLISHER}/${id}`;

/**
 * Catalogue entries the registry has no page for: not listed, not removed and not moved there. With no
 * registry (null), every entry.
 */
export function unlistedEntries(registry, entries = catalogue.entries) {
  const known = new Set(entryPagePlan(registry).map((page) => page.ref));
  return entries.filter((entry) => !known.has(catalogueRef(entry.id)));
}
