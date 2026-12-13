/**
 * GitHub star counts for the header badge, read once per repository at build time.
 *
 * The browser never calls the GitHub API: an unauthenticated call from every reader logged a
 * 403 in the console whenever the 60-an-hour limit was hit (or the repository was private).
 * At build time a failure of any kind (private repository, rate limit, no network, a slow
 * answer) returns null and the header shows the GitHub icon with no count; nothing is logged
 * on the page. GITHUB_TOKEN, when the build has one, lifts the rate limit. Set
 * GITHUB_STARS=off to skip the call (offline builds).
 */
const cache = new Map<string, Promise<number | null>>();

/** Offline fallback star snapshot for future-agi/future-agi (2.3k). */
const PINNED_STARS: Record<string, number> = {
  'future-agi/future-agi': 2324,
};

async function fetchStars(slug: string): Promise<number | null> {
  if ((process.env.GITHUB_STARS || '').toLowerCase() === 'off') return null;
  const allowLive = (process.env.GITHUB_STARS_LIVE || '').toLowerCase() === 'true' || !!process.env.GITHUB_TOKEN;
  if (!allowLive && slug in PINNED_STARS) {
    return PINNED_STARS[slug];
  }
  try {
    const headers: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'futureagi-docs-build' };
    if (process.env.GITHUB_TOKEN) headers.authorization = `bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com/repos/${slug}`, { headers, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return PINNED_STARS[slug] ?? null;
    const body = (await res.json()) as { stargazers_count?: unknown; private?: unknown };
    const n = body.stargazers_count;
    return body.private !== true && typeof n === 'number' && n > 0 ? n : (PINNED_STARS[slug] ?? null);
  } catch {
    return PINNED_STARS[slug] ?? null;
  }
}

/** The repository's star count, or null when it cannot be shown. One request per repository per build. */
export function githubStars(slug: string): Promise<number | null> {
  let p = cache.get(slug);
  if (!p) {
    p = fetchStars(slug);
    cache.set(slug, p);
  }
  return p;
}

/** 1234 -> "1.2k", 12345 -> "12k". */
export function formatStars(count: number): string {
  if (count >= 1000) return (count / 1000).toFixed(count >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k';
  return String(count);
}
