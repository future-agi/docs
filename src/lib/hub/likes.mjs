/** Likes data (omega-hub-likes/v1). Never invents a number: without data every lookup is null. */
export const GITHUB_CATEGORY_URL = 'https://github.com/future-agi/omega/discussions/categories/hub';

export function hasLikes(likes) {
  return Boolean(likes && likes.schema === 'omega-hub-likes/v1' && !likes.unavailable && likes.entries);
}

/** The like record of an entry, or null when no count is known for it. */
export function likeInfo(likes, id) {
  return hasLikes(likes) ? likes.entries[id] ?? null : null;
}

/** Where "👍 on GitHub" goes: the entry's Discussion when known, else the Hub category. */
export function discussionUrl(likes, id) {
  return likeInfo(likes, id)?.url ?? GITHUB_CATEGORY_URL;
}
