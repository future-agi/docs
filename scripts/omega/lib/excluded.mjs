/**
 * @module omega/lib/excluded
 *
 * Omega pages this site does not publish. An excluded page is still read and routed (so the
 * pages that link to it convert and compile as usual), but the sync does not write its file,
 * leaves it out of the sidebar, and edits the text on other pages that points at it, so the
 * built site has no page and no link for it.
 *
 * Each edit is keyed on the exact converted text it removes or replaces, the way
 * lib/site-notes.mjs keys its notes: when that text is gone (the Omega page changed), the sync
 * fails and names the edit instead of leaving a dangling sentence. After every page is
 * converted, `excludedLinks` must find no link left to an excluded page.
 *
 * Remove an entry once the page is fixed (or deleted) in the Omega repository.
 *
 * The list is empty. Its last entry, `get-started/use-cases`, was an internal coverage tracker
 * (COVERED/PARTIAL/BUILD/GAP status per use case, planned tutorials, a build plan). On
 * release/omega-launch that page is reader documentation (Omega commit 2652b1dfd, "use-cases is
 * a calm list of what you can build, each with a page and a tested example"), so the entry was
 * dropped and the page is published.
 *
 * An entry has this shape (the tests use one as a fixture):
 *
 *   {
 *     slug: 'get-started/some-page',
 *     href: '/docs/omega/get-started/some-page',
 *     source: 'docs/public-docs/get-started/some-page.md',
 *     reason: 'Why this site does not publish it, and what would change that.',
 *     edits: [{ slug: 'index', replace: '<exact converted text that links to it>', with: '' }]
 *   }
 */

export const EXCLUDED = [];

const slugsOf = (entries) => new Set(entries.map((entry) => entry.slug));

/** True when the page with this slug is not published here. */
export const isExcluded = (slug, entries = EXCLUDED) => slugsOf(entries).has(slug);

/** The excluded slugs, for the navigation. */
export const excludedSlugs = (entries = EXCLUDED) => slugsOf(entries);

/**
 * The page text with every edit for `slug` applied. `stats.exclusions` records which edits
 * fired and which found no text (the caller fails the sync on a missing one).
 */
export function applyExclusions(slug, text, stats, entries = EXCLUDED) {
  stats.exclusions ??= { applied: [], missing: [] };
  let out = text;
  for (const entry of entries) {
    for (const edit of entry.edits.filter((candidate) => candidate.slug === slug)) {
      const at = out.indexOf(edit.replace);
      if (at < 0 || out.indexOf(edit.replace, at + 1) >= 0) {
        stats.exclusions.missing.push(`${slug} (for ${entry.slug})`);
        continue;
      }
      out = out.slice(0, at) + edit.with + out.slice(at + edit.replace.length);
      stats.exclusions.applied.push(slug);
    }
  }
  return out;
}

/** The excluded pages a converted body still links to (a link, a card or a bare href). */
export function excludedLinks(body, entries = EXCLUDED) {
  return entries
    .filter((entry) => new RegExp(`${entry.href.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?=[)"#/?\\s]|$)`).test(body))
    .map((entry) => entry.href);
}
