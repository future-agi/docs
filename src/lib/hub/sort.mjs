import { likeInfo } from './likes.mjs';

export const SORTS = [
  { id: 'trending', label: 'Trending', needsLikes: true },
  { id: 'liked', label: 'Most liked', needsLikes: true },
  { id: 'new', label: 'New', needsLikes: false },
  { id: 'az', label: 'A-Z', needsLikes: false }
];

export const availableSorts = (likes) => SORTS.filter((sort) => !sort.needsLikes || likes);
export const defaultSort = (likes) => (likes ? 'trending' : 'new');

const byNew = (a, b) => (a.added < b.added ? 1 : a.added > b.added ? -1 : a.id < b.id ? -1 : 1);

/** Trending = 👍 in the last 7 days, then total 👍, then newest. Most liked = total, then newest. */
export function sortEntries(entries, sort, likes = null) {
  const n = (entry, field) => likeInfo(likes, entry.id)?.[field] ?? 0;
  const list = [...entries];
  if (sort === 'trending' && likes) return list.sort((a, b) => n(b, 'likes7d') - n(a, 'likes7d') || n(b, 'likes') - n(a, 'likes') || byNew(a, b));
  if (sort === 'liked' && likes) return list.sort((a, b) => n(b, 'likes') - n(a, 'likes') || byNew(a, b));
  if (sort === 'az') return list.sort((a, b) => (a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1));
  return list.sort(byNew);
}

const words = (text) => String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** Rank by title > tags/kind > tagline/author; every query word must match somewhere. */
export function searchScore(entry, query) {
  const terms = words(query);
  if (terms.length === 0) return 1;
  let total = 0;
  for (const term of terms) {
    let best = 0;
    const title = entry.title.toLowerCase();
    if (title.includes(term) || entry.id.includes(term)) best = 3;
    else if (entry.tags.some((tag) => tag.includes(term)) || entry.kind === term) best = 2;
    else if ((entry.models.live ?? []).some((m) => m.model.toLowerCase().includes(term) || m.keys.some((k) => k.toLowerCase().includes(term))) || (entry.keys ?? []).some((k) => k.name.toLowerCase().includes(term))) best = 1;
    else if (entry.tagline.toLowerCase().includes(term) || String(entry.author.github).toLowerCase().includes(term) || String(entry.author.name ?? '').toLowerCase().includes(term)) best = 1;
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

/**
 * "Needs no key at all", the CLI's meaning of `omega hub list --keyless`: no live models and no service keys.
 * (Every entry has a keyless demo; this is the narrower set that never asks for a key of any kind.)
 */
export const runsKeyless = (entry) => (entry.models.live?.length ?? 0) === 0 && !(entry.keys ?? []).some((key) => key.for === 'service');

/** Filter by {q, kind, tags, keyless, difficulty}; a query also orders by score when `sort` is "relevance". */
export function filterEntries(entries, { q = '', kind = '', tags = [], keyless = false, difficulty = '' } = {}) {
  return entries.filter((entry) =>
    (!kind || entry.kind === kind) &&
    tags.every((tag) => entry.tags.includes(tag)) &&
    (!keyless || runsKeyless(entry)) &&
    (!difficulty || entry.difficulty === difficulty) &&
    searchScore(entry, q) > 0
  );
}

export function rankBySearch(entries, q) {
  return words(q).length === 0 ? entries : [...entries].sort((a, b) => searchScore(b, q) - searchScore(a, q));
}

export function kindCounts(entries) {
  const counts = {};
  for (const entry of entries) counts[entry.kind] = (counts[entry.kind] ?? 0) + 1;
  return counts;
}

export function topTags(entries, limit = 12) {
  const counts = new Map();
  for (const entry of entries) for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, limit).map(([tag, count]) => ({ tag, count }));
}

const DAY = 86_400_000;
export const daysSince = (date, now) => Math.floor((now - Date.parse(`${date}T00:00:00Z`)) / DAY);
export const isNew = (entry, now, days = 14) => daysSince(entry.added, now) <= days;

/** Featured entries, newest week first. */
export const featuredEntries = (entries) =>
  entries.filter((entry) => entry.featured).sort((a, b) => (a.featured.week < b.featured.week ? 1 : a.featured.week > b.featured.week ? -1 : a.id < b.id ? -1 : 1));

export function stats(entries) {
  return {
    entries: entries.length,
    keyless: entries.filter(runsKeyless).length,
    makers: new Set(entries.map((entry) => entry.author.github)).size
  };
}
