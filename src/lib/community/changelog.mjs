/**
 * Reads the newest "### Week of YYYY-MM-DD" block under "## Highlights" of the synced changelog page and
 * returns its date and the bold lead of up to `limit` bullets. Returns null when the shape is not found,
 * so the page hides the block instead of showing a guess.
 */
export function latestChanges(source, limit = 3) {
  if (typeof source !== 'string') return null;
  const body = source.replace(/\r\n/g, '\n');
  const start = body.search(/^## Highlights\s*$/m);
  if (start < 0) return null;
  const after = body.slice(start).replace(/^## Highlights\s*$/m, '');
  const end = after.search(/^## /m);
  const section = end < 0 ? after : after.slice(0, end);
  const week = /^### Week of (\d{4}-\d{2}-\d{2})\s*$/m.exec(section);
  if (!week) return null;
  const rest = section.slice(week.index + week[0].length);
  const next = rest.search(/^### /m);
  const block = next < 0 ? rest : rest.slice(0, next);
  const titles = [];
  let fence = false;
  for (const line of block.split('\n')) {
    if (/^```/.test(line)) fence = !fence;
    if (fence) continue;
    const bullet = /^- \*\*(.+?)\*\*/.exec(line);
    if (bullet) titles.push(bullet[1].replace(/[.:]+$/, '').replace(/`/g, ''));
    if (titles.length >= limit) break;
  }
  return titles.length ? { week: week[1], titles } : null;
}
