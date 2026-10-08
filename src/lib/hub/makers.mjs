import { likeInfo } from './likes.mjs';

/** Community makers first (by 👍 in 30 days when known, else entries), then the maintainers' group. */
export function makers(entries, likes = null) {
  const byHandle = new Map();
  for (const entry of entries) {
    const row = byHandle.get(entry.author.github) ?? { github: entry.author.github, name: entry.author.name ?? null, kind: entry.author.kind, entries: [], likes: 0, likes30d: 0 };
    row.entries.push(entry);
    const info = likeInfo(likes, entry.id);
    row.likes += info?.likes ?? 0;
    row.likes30d += info?.likes30d ?? 0;
    byHandle.set(entry.author.github, row);
  }
  const rows = [...byHandle.values()].map((row) => {
    const latest = [...row.entries].sort((a, b) => (a.added < b.added ? 1 : -1))[0];
    return { ...row, entries: row.entries.length, latest: { id: latest.id, title: latest.title, added: latest.added } };
  });
  const rank = (a, b) => (likes ? b.likes30d - a.likes30d || b.likes - a.likes : 0) || b.entries - a.entries || (a.github < b.github ? -1 : 1);
  return {
    community: rows.filter((row) => row.kind !== 'maintainer').sort(rank),
    maintainers: rows.filter((row) => row.kind === 'maintainer').sort(rank)
  };
}
