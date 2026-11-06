/**
 * The omega repository's hub/ entries, checked in as src/data/hub-catalogue.json by scripts/hub/catalogue.mjs.
 * /hub lists them in every build: on their own when the build has no registry data, and after the registry's
 * listing when it has (then only the ones the registry has no page for, so nothing shows twice).
 * Each row is the entry's own manifest words (title, tagline, kind, tags, cover) and a link to its source.
 */
import data from '../../data/hub-catalogue.json' with { type: 'json' };
import { LEGACY_PUBLISHER } from './legacy.mjs';
import { entryPagePlan } from './registry.mjs';

export const catalogue = data;

/** The catalogue's commit as the site shows it (the first 8 characters). */
export const shortCommit = (commit = catalogue.commit) => String(commit).slice(0, 8);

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
