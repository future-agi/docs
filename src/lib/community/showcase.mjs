/** Featured entries, newest week first. (Was src/lib/hub/sort.mjs, removed with the registry-built Hub.) */
const featuredEntries = (entries) =>
  entries.filter((entry) => entry.featured).sort((a, b) => (a.featured.week < b.featured.week ? 1 : a.featured.week > b.featured.week ? -1 : a.id < b.id ? -1 : 1));

/** Picks first, then the newest entries, no repeats, at most `count`. */
export function pickShowcase(entries, count = 6) {
  const seen = new Set();
  const out = [];
  const add = (entry) => { if (out.length < count && !seen.has(entry.id)) { seen.add(entry.id); out.push(entry); } };
  featuredEntries(entries).forEach(add);
  [...entries].sort((a, b) => (a.added < b.added ? 1 : a.added > b.added ? -1 : a.id < b.id ? -1 : 1)).forEach(add);
  return out;
}
