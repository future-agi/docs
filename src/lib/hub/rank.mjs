/**
 * Discovery on the browse page (SPEC §7.3): search, filters and the four sorts, computed from the
 * export's counts. Pure functions, shared by the build and the page script.
 *
 * Unranked entries (§3.3) are left out of all four sorts; they appear only for a search query, after
 * every ranked match.
 */
export const SORTS = Object.freeze([
  { id: 'trending', label: 'Trending' },
  { id: 'new', label: 'New' },
  { id: 'likes', label: 'Most liked' },
  { id: 'installs', label: 'Most installed' }
]);
export const DEFAULT_SORT = 'trending';
/** Used only when the export carries no weights; the rules file is the source (§6.8). */
export const FALLBACK_WEIGHTS = Object.freeze({ installs7d: 1, likes7d: 3 });

const num = (value) => (Number.isFinite(value) ? value : 0);
const approvedAt = (entry) => String(entry.latest?.approvedAt ?? '');
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** Ties go to the newest approval, then to the reference so the order is stable. */
const newestApproval = (a, b) => cmp(approvedAt(b), approvedAt(a)) || cmp(a.ref, b.ref);

export function trendingScore(entry, weights = FALLBACK_WEIGHTS) {
  const w = { ...FALLBACK_WEIGHTS, ...(weights ?? {}) };
  return num(entry.installs7d) * num(w.installs7d) + num(entry.likes7d) * num(w.likes7d);
}

const ORDERS = {
  trending: (weights) => (a, b) => trendingScore(b, weights) - trendingScore(a, weights) || newestApproval(a, b),
  new: () => (a, b) => cmp(String(b.firstPublishedAt ?? ''), String(a.firstPublishedAt ?? '')) || newestApproval(a, b),
  likes: () => (a, b) => num(b.likes) - num(a.likes) || newestApproval(a, b),
  installs: () => (a, b) => num(b.installs30d) - num(a.installs30d) || newestApproval(a, b)
};

export const isSort = (id) => SORTS.some((sort) => sort.id === id);

/** One of the four sorts, over ranked entries only. */
export function sortEntries(entries, sort = DEFAULT_SORT, weights = FALLBACK_WEIGHTS) {
  const order = (ORDERS[sort] ?? ORDERS[DEFAULT_SORT])(weights);
  return entries.filter((entry) => entry.ranked !== false).sort(order);
}

const words = (text) => String(text ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** 0 when any query word matches nothing; otherwise higher for title and name matches. */
export function searchScore(entry, query) {
  const terms = words(query);
  if (terms.length === 0) return 1;
  let total = 0;
  for (const term of terms) {
    let best = 0;
    if (String(entry.title ?? '').toLowerCase().includes(term) || entry.name.includes(term)) best = 3;
    else if ((entry.tags ?? []).some((tag) => tag.includes(term)) || entry.kind === term || entry.publisher.includes(term)) best = 2;
    else if (String(entry.tagline ?? '').toLowerCase().includes(term) || (entry.vendors ?? []).some((v) => v.includes(term))) best = 1;
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

const DAY = 86_400_000;
/** First published in the 7 days before the export was generated (never the build's clock). */
export function isNewThisWeek(entry, generatedAt) {
  const at = Date.parse(`${String(entry.firstPublishedAt ?? '').slice(0, 10)}T00:00:00Z`);
  const now = Date.parse(String(generatedAt ?? ''));
  return Number.isFinite(at) && Number.isFinite(now) && now - at >= 0 && now - at < 7 * DAY;
}

/** The filters of §7.3. Every one must hold; `fresh` is "New this week". */
export function matches(entry, { q = '', kind = '', tier = '', vendor = '', tags = [], noKey = false, fresh = false } = {}, generatedAt = null) {
  return (!kind || entry.kind === kind) &&
    (!tier || entry.tier === tier) &&
    (!vendor || (entry.vendors ?? []).includes(vendor)) &&
    tags.every((tag) => (entry.tags ?? []).includes(tag)) &&
    (!noKey || entry.noKeyNeeded === true) &&
    (!fresh || isNewThisWeek(entry, generatedAt)) &&
    searchScore(entry, q) > 0;
}

/** What the grid shows: ranked matches in the chosen order, then, for a query only, unranked matches. */
export function browse(entries, state = {}, { weights = FALLBACK_WEIGHTS, generatedAt = null } = {}) {
  const found = entries.filter((entry) => matches(entry, state, generatedAt));
  const sort = isSort(state.sort) ? state.sort : DEFAULT_SORT;
  const ranked = sortEntries(found, sort, weights);
  if (words(state.q).length === 0) return ranked;
  const order = ORDERS[sort](weights);
  return [...ranked, ...found.filter((entry) => entry.ranked === false).sort(order)];
}

function countBy(entries, keyOf) {
  const counts = new Map();
  for (const entry of entries) for (const key of [].concat(keyOf(entry) ?? [])) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0])).map(([value, count]) => ({ value, count }));
}

/** Facet counts over the ranked entries (what a visitor sees before searching). */
export function facets(entries, { tagLimit = 12, generatedAt = null } = {}) {
  const ranked = entries.filter((entry) => entry.ranked !== false);
  return {
    kinds: countBy(ranked, (entry) => entry.kind),
    tiers: countBy(ranked, (entry) => entry.tier),
    vendors: countBy(ranked, (entry) => entry.vendors ?? []),
    tags: countBy(ranked, (entry) => entry.tags ?? []).slice(0, tagLimit),
    noKey: ranked.filter((entry) => entry.noKeyNeeded === true).length,
    fresh: ranked.filter((entry) => isNewThisWeek(entry, generatedAt)).length
  };
}

/** This week's maintainer picks (§6.4): ranked entries the export marks, newest week first, at most 6. */
export function picksOf(entries) {
  return entries
    .filter((entry) => entry.ranked !== false && entry.pick && entry.pick.week)
    .sort((a, b) => cmp(b.pick.week, a.pick.week) || cmp(a.ref, b.ref))
    .slice(0, 6);
}

/** Publishers index order (§7.3): installs over 30 days, then entries, then handle. */
export function sortPublishers(publishers) {
  return [...publishers].sort((a, b) => num(b.installs30d) - num(a.installs30d) || num(b.entryCount) - num(a.entryCount) || cmp(a.handle, b.handle));
}
