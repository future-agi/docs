/**
 * Shared Pagefind ranking, stemming preload, and index-priority helpers used by
 * the live search UI, build-time Pagefind postprocessor, DocsLayout, and the
 * 40-query search benchmark.
 */

export const PAGEFIND_RANKING = Object.freeze({
  termFrequency: 0,
  pageLength: 0.25,
  termSimilarity: 1,
  termSaturation: 2,
});

export const LOW_PRIORITY_DOCS_PATHS = new Set([
  "/docs/release-notes",
  "/docs/upgrade-notes",
  "/docs/omega/help/changelog",
  "/docs/cli/api-reference",
  "/docs/sdk/tracing/instrumentors",
  "/docs/omega/memory/benchmarks",
  "/docs/sdk",
  "/docs/cookbook",
  "/docs/sdk/protect",
  "/docs/omega/components/runtime-and-context-options",
  "/docs/omega/components/agents-options",
  "/docs/omega/help/known-issues",
]);

export const LOW_PRIORITY_DOCS_PREFIXES = [
  "/docs/omega/reference/",
  "/docs/cli/",
  "/docs/sdk/reference/",
  "/docs/sdk/annotation-queues",
  "/docs/integrations/traceai/java",
  "/docs/integrations/traceai/dotnet",
  "/docs/integrations/traceai/go",
  "/docs/omega/releases/",
  // API reference pages that render with DocsLayout (section indexes and
  // endpoint pages without a playground); ApiLayout pages set their own weights.
  "/docs/api/",
];

const cleanRoute = (route) => String(route || "/").replace(/\/+$/, "") || "/";

const matchesRoute = (clean, paths, prefixes) =>
  paths.has(clean) ||
  prefixes.some((prefix) =>
    prefix.endsWith("/") ? clean.startsWith(prefix) : clean === prefix || clean.startsWith(prefix + "/")
  );

/**
 * Returns true for changelogs, dense reference tables, and language-specific
 * subtrees that should rank below primary guides and tutorials. DocsLayout
 * gives these pages lower title, context and description weights. Their body
 * stays in the index, so a word that only appears there still finds the page.
 */
export function isLowPriorityDocsRoute(normalizedPath) {
  return matchesRoute(cleanRoute(normalizedPath), LOW_PRIORITY_DOCS_PATHS, LOW_PRIORITY_DOCS_PREFIXES);
}

/**
 * Pages that collect changes across every feature: release and upgrade notes,
 * the Omega changelog, Omega release pages and Omega known issues. They are the
 * longest pages in the docs (the Omega changelog is about 73,000 words), and
 * with `termFrequency: 0` Pagefind scores a term by its weighted count on the
 * page with no page-length normalisation. Even at the lowest non-zero weight
 * (1/24), their body outranks the guide for whatever feature they mention.
 */
export const ZERO_WEIGHT_BODY_PATHS = new Set([
  "/docs/release-notes",
  "/docs/upgrade-notes",
  "/docs/omega/help/changelog",
  "/docs/omega/help/known-issues",
]);

export const ZERO_WEIGHT_BODY_PREFIXES = ["/docs/omega/releases/"];

/**
 * Returns true when a page's body is indexed at weight 0. Pagefind still stores
 * every word of it, so a word that only appears there returns the page; the
 * page ranks after the pages that carry that word at a non-zero weight.
 */
export function isZeroWeightBodyRoute(normalizedPath) {
  return matchesRoute(cleanRoute(normalizedPath), ZERO_WEIGHT_BODY_PATHS, ZERO_WEIGHT_BODY_PREFIXES);
}

/** The Pagefind weight for a docs page's body: 0.05 (the lowest non-zero weight), or 0 for aggregate pages. */
export function docsBodyWeight(normalizedPath) {
  return isZeroWeightBodyRoute(normalizedPath) ? "0" : "0.05";
}

/**
 * The route a page file under src/pages serves, for build plugins that only
 * see the file path: ".../src/pages/docs/cli/runs.mdx" -> "/docs/cli/runs",
 * ".../src/pages/docs/omega/reference/memory/index.mdx" -> "/docs/omega/reference/memory".
 * Returns null for a file outside src/pages.
 */
export function routeFromPagesFile(filePath) {
  const normalized = String(filePath || "").replace(/\\/g, "/");
  const at = normalized.lastIndexOf("/src/pages/");
  if (at === -1) return null;
  const rel = normalized
    .slice(at + "/src/pages".length)
    .replace(/\.(mdx|md|astro)$/, "")
    .replace(/\/index$/, "");
  return rel || "/";
}

/**
 * Generates Snowball stem-prefix candidates for each query token so Pagefind
 * preloads index chunks cleanly across inflection/stem boundaries.
 */
export function expandStemHints(query) {
  return String(query || "")
    .trim()
    .split(/[\s-]+/)
    .reduce((acc, word) => {
      const push = (val) => {
        if (val && val.length >= 2 && acc.indexOf(val) === -1) acc.push(val);
      };
      const clean = word.toLowerCase().replace(/[^a-z0-9]/g, "");
      push(clean);
      if (clean.length >= 8 && clean.endsWith("ations")) push(clean.slice(0, -6));
      else if (clean.length >= 7 && clean.endsWith("ation")) push(clean.slice(0, -5));
      if (clean.length >= 7 && clean.endsWith("ities")) push(clean.slice(0, -5));
      else if (clean.length >= 6 && clean.endsWith("ity")) push(clean.slice(0, -3));
      if (clean.length >= 6 && clean.endsWith("al")) push(clean.slice(0, -2));
      if (clean.length >= 5 && clean.endsWith("ies")) push(clean.slice(0, -3) + "i");
      if (clean.length >= 4 && clean.endsWith("y")) push(clean.slice(0, -1) + "i");
      if (clean.length >= 6 && clean.endsWith("ing")) {
        const stem = clean.slice(0, -3);
        push(stem);
        if (/(.)\1$/.test(stem)) push(stem.slice(0, -1));
      }
      if (clean.length >= 5 && clean.endsWith("ed")) push(clean.slice(0, -2));
      if (clean.length >= 5 && clean.endsWith("es") && !clean.endsWith("ies")) push(clean.slice(0, -2));
      if (clean.length >= 4 && clean.endsWith("s") && !clean.endsWith("ss")) push(clean.slice(0, -1));
      if (clean.length >= 5 && clean.endsWith("e")) push(clean.slice(0, -1));
      return acc;
    }, [])
    .join(" ");
}
