/**
 * Identifier search over the per-interface indexes (/reference/-/search/<lang>.json).
 * Pagefind tokenises prose and does not split camelCase, so exact names would
 * rank poorly there. This ranker runs in the browser (bundled into SearchModal)
 * and in node (tests).
 *
 * Row layout (SYMBOL_FIELDS):
 *   [name, kind, package, language, url, summary, module, title, parent, flags]
 * title: an endpoint's display title; parent: the owning class of a member row;
 * flags: FLAG bits (used in docs, root export, deprecated, member row).
 */
export const SYMBOL_FIELDS = ['name', 'kind', 'package', 'language', 'url', 'summary', 'module', 'title', 'parent', 'flags'];
export const FLAG = { used: 1, root: 2, deprecated: 4, member: 8 };
/** flags >> USES_SHIFT: how many docs pages use the symbol (at most USES_MAX). */
export const USES_SHIFT = 4;
export const USES_MAX = 63;
export const usesOf = (flags) => ((flags || 0) >> USES_SHIFT) & USES_MAX || ((flags || 0) & FLAG.used ? 1 : 0);

/**
 * The index files are packed: each package once in `packages` ([name, route
 * below /reference]), rows carry its index and a URL relative to it. unpackIndex
 * turns a file back into SYMBOL_FIELDS rows (a no-op on unpacked input).
 */
export function packIndex(index) {
  const at = new Map();
  const packages = [];
  const rows = index.rows.map((r) => {
    const key = r[2];
    // '/typescript/omega-core/framework/agent' -> '/typescript/omega-core'
    if (!at.has(key)) { at.set(key, packages.length); packages.push([key, r[4].split('#')[0].split('/').slice(0, 3).join('/')]); }
    const [, prefix] = packages[at.get(key)];
    const rel = r[4].startsWith(prefix) ? r[4].slice(prefix.length) : r[4];
    return [r[0], r[1], at.get(key), r[3], rel, r[5], r[6], r[7], r[8], r[9]];
  });
  return { fields: index.fields, base: index.base, language: index.language, packed: 1, packages, rows };
}
export function unpackIndex(json) {
  if (!json?.packed) return json;
  const rows = json.rows.map((r) => { const [name, route] = json.packages[r[2]]; return [r[0], r[1], name, r[3], route + r[4], r[5], r[6], r[7], r[8], r[9]]; });
  return { ...json, packed: 0, rows };
}

const squash = (s) => s.toLowerCase().replace(/[\s_\-.:/]+/g, '');

function nameScore(name, q, qs) {
  const ln = name.toLowerCase();
  const sn = squash(name);
  if (name === q) return 1000;
  if (ln === q.toLowerCase()) return 950;
  if (sn === qs) return 900; // create_agent == createAgent, "dataset create" == Dataset.create
  if (ln.startsWith(q.toLowerCase())) return 800 - Math.min(name.length - q.length, 100) / 2;
  if (sn.startsWith(qs)) return 700 - Math.min(name.length - q.length, 100) / 2;
  if (new RegExp('(^|[^a-z0-9])' + q.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(ln) || camelWordStart(name, q)) return 520;
  if (sn.includes(qs)) return 400;
  return 0;
}

/** Score one row for a query, 0 = no match. Exact > prefix > word-start > substring > other fields. */
export function scoreRow(row, q, qs, tokens) {
  let s = nameScore(row[0], q, qs);
  if (row[7]) s = Math.max(s, nameScore(row[7], q, qs) - 1); // an endpoint's display title
  if (!s && row[8]) { const short = row[0].slice(row[8].length + 1); if (short) s = nameScore(short, q, qs) - 60; } // a method by its own name
  if (!s && tokens.length > 1) {
    const hay = squash(`${row[0]} ${row[2]} ${row[6] || ''} ${row[7] || ''}`);
    if (tokens.every((t) => hay.includes(t))) s = 300;
  }
  if (s <= 0) return 0;
  const f = row[9] || 0;
  const uses = usesOf(f);
  if (row[1] === 'class' || row[1] === 'function' || row[1] === 'command' || row[1] === 'operation') s += 5;
  // Weighted by how many pages use it: 1 use +6, 3 uses +12, 50 uses +30 (the cap).
  if (uses) s += Math.min(30, 6 * Math.log2(1 + uses));
  // The root export bonus only for a symbol the docs use: a root export nobody calls is not a better hit.
  if (f & FLAG.root && uses) s += 10;
  if (f & FLAG.member) s -= 5;
  if (f & FLAG.deprecated) s -= 50;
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
