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
];

/**
 * Returns true for changelogs, dense reference tables, and language-specific
 * subtrees whose bodies should not crowd out primary guides and tutorials.
 */
export function isLowPriorityDocsRoute(normalizedPath) {
  const clean = String(normalizedPath || "/").replace(/\/+$/, "") || "/";
  if (LOW_PRIORITY_DOCS_PATHS.has(clean)) return true;
  return LOW_PRIORITY_DOCS_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? clean.startsWith(prefix) : clean === prefix || clean.startsWith(prefix + "/")
  );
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
