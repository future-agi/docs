/**
 * Identifier search over /reference/symbols.json. Pagefind tokenises prose and
 * does not split camelCase, so exact names would rank poorly there. This ranker
 * runs in the browser (bundled into SearchModal) and in node (tests).
 *
 * Row layout (SYMBOL_FIELDS): [name, kind, package, language, url, summary, module]
 */
export const SYMBOL_FIELDS = ['name', 'kind', 'package', 'language', 'url', 'summary', 'module'];

const squash = (s) => s.toLowerCase().replace(/[\s_\-.:/]+/g, '');

/** Score one row for a query, 0 = no match. Exact > prefix > word-start > substring > other fields. */
export function scoreRow(row, q, qs, tokens) {
  const name = row[0];
  const ln = name.toLowerCase();
  const sn = squash(name);
  let s = 0;
  if (name === q) s = 1000;
  else if (ln === q.toLowerCase()) s = 950;
  else if (sn === qs) s = 900; // create_agent == createAgent
  else if (ln.startsWith(q.toLowerCase())) s = 800 - Math.min(name.length - q.length, 100) / 2;
  else if (sn.startsWith(qs)) s = 700 - Math.min(name.length - q.length, 100) / 2;
  else if (new RegExp('(^|[^a-z0-9])' + q.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(ln) || camelWordStart(name, q)) s = 520;
  else if (sn.includes(qs)) s = 400;
  else if (tokens.length > 1) {
    const hay = squash(`${name} ${row[2]} ${row[6] || ''}`);
    if (tokens.every((t) => hay.includes(t))) s = 300;
  }
  if (!s) return 0;
  // Types people look up first beat members of the same score.
  if (row[1] === 'class' || row[1] === 'function' || row[1] === 'command' || row[1] === 'operation') s += 5;
  return s;
}
function camelWordStart(name, q) {
  const ql = q.toLowerCase();
  for (let i = 1; i < name.length; i++) {
    if (/[A-Z]/.test(name[i]) && name.slice(i).toLowerCase().startsWith(ql)) return true;
  }
  return false;
}

export function rankSymbols(rows, query, { kind = '', language = '', limit = 12 } = {}) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const qs = squash(q);
  const tokens = q.toLowerCase().split(/\s+/).map(squash).filter(Boolean);
  const hits = [];
  for (const row of rows) {
    if (kind && row[1] !== kind) continue;
    if (language && row[3] !== language) continue;
    const s = scoreRow(row, q, qs, tokens);
    if (s) hits.push([s, row]);
  }
  hits.sort((a, b) => b[0] - a[0] || a[1][0].length - b[1][0].length || (a[1][4] < b[1][4] ? -1 : 1));
  return hits.slice(0, limit).map((h) => h[1]);
}
