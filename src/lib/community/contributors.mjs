/** Pure helpers for the contributors wall (GitHub /contributors). Bots and anonymous authors never appear. */
const isBot = (c) => c?.type === 'Bot' || /\[bot\]$/i.test(c?.login ?? '');

export function filterContributors(list) {
  const seen = new Set();
  const out = [];
  for (const c of Array.isArray(list) ? list : []) {
    if (!c || c.type === 'Anonymous' || typeof c.login !== 'string' || !/^[\w-]+$/.test(c.login) || isBot(c)) continue;
    const key = c.login.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ login: c.login, contributions: Number.isFinite(c.contributions) ? c.contributions : 0 });
  }
  return out.sort((a, b) => b.contributions - a.contributions || (a.login.toLowerCase() < b.login.toLowerCase() ? -1 : 1));
}

/** The committed file, or null when it is absent, marked unavailable, or empty. */
export function parseContributors(file) {
  if (!file || file.unavailable || !Array.isArray(file.people) || file.people.length === 0) return null;
  return { fetchedAt: typeof file.fetchedAt === 'string' ? file.fetchedAt : null, people: file.people.map((p) => ({ login: p.login, contributions: p.contributions })) };
}
