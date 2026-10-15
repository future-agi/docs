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
 */

export const EXCLUDED = [
  {
    slug: 'get-started/use-cases',
    href: '/docs/omega/get-started/use-cases',
    source: 'docs/public-docs/get-started/use-cases.md',
    reason:
      "An internal coverage tracker, not reader documentation: per-use-case COVERED/PARTIAL/BUILD/GAP status, planned " +
      "tutorials, prominence graded by GitHub stars and a build plan. Rewrite or remove it in the Omega repository.",
    edits: [
      {
        slug: 'index',
        replace: '<Card title={"What you can build"} href={"/docs/omega/get-started/use-cases"} />\n\n',
        with: ''
      },
      {
        slug: 'tutorials/index',
        replace: 'Looking for a tutorial by use case? See [What you can build](/docs/omega/get-started/use-cases).\n\n',
        with: ''
      },
      {
        slug: 'showcases/index',
        replace: '[What you can build](/docs/omega/get-started/use-cases) matches common use cases to the tested Omega page that builds each one. ',
        with: ''
      },
      {
        slug: 'help/changelog',
        replace:
          'New pages [What you can build](/docs/omega/get-started/use-cases), a row per use case with its tested page, and ' +
          '[Built with Omega](/docs/omega/showcases/community), the gallery.',
        with: 'New page [Built with Omega](/docs/omega/showcases/community), the gallery.'
      },
      {
        slug: 'help/changelog',
        replace:
          "- [What you can build](/docs/omega/get-started/use-cases) lists the summarization, web chat and guardrail tutorials, " +
          "and the README's Tutorials row links every tutorial and the hub.",
        with: "- The README's Tutorials row links every tutorial and the hub."
      }
    ]
  }
];

const EXCLUDED_SLUGS = new Set(EXCLUDED.map((entry) => entry.slug));

/** True when the page with this slug is not published here. */
export const isExcluded = (slug) => EXCLUDED_SLUGS.has(slug);

/** The excluded slugs, for the navigation. */
export const excludedSlugs = () => new Set(EXCLUDED_SLUGS);

/**
 * The page text with every edit for `slug` applied. `stats.exclusions` records which edits
 * fired and which found no text (the caller fails the sync on a missing one).
 */
export function applyExclusions(slug, text, stats) {
  stats.exclusions ??= { applied: [], missing: [] };
  let out = text;
  for (const entry of EXCLUDED) {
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
export function excludedLinks(body) {
  return EXCLUDED.filter((entry) => new RegExp(`${entry.href.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?=[)"#/?\\s]|$)`).test(body)).map(
    (entry) => entry.href
  );
}
