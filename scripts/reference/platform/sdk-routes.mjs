// Which SDK symbols call which REST operations. Static and conservative: a
// symbol "calls" an operation when the source lines of one of its members (or
// the symbol itself) contain the operation's path as a string/template literal,
// or reference a route constant (Routes.x) whose value is that path. The HTTP
// method is taken from the same lines when present; otherwise every method on
// the path is linked.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const normPath = (p) => p.replace(/\$\{[^}]*\}/g, '{}').replace(/\{[^}]*\}/g, '{}').replace(/^[a-z]+:\/\/[^/]+/, '').replace(/\?.*$/, '').replace(/^\/+|\/+$/g, '').replace(/^(\{\}\/)+/, '');

/** name -> normalized path, from files called routes.* inside the package. */
export function routeConstants(dir) {
  const out = new Map();
  const walk = (d, depth) => {
    for (const e of readdirSync(d)) {
      if (['node_modules', 'dist', '.git', 'tests', '__tests__'].includes(e)) continue;
      const p = join(d, e);
      const st = statSync(p);
      if (st.isDirectory()) { if (depth < 6) walk(p, depth + 1); continue; }
      if (!/^routes\.(py|ts)$/.test(e)) continue;
      for (const m of readFileSync(p, 'utf8').matchAll(/^\s*([A-Za-z_]\w*)\s*[:=]\s*["'`]([^"'`]+)["'`]/gm)) out.set(m[1], normPath(m[2]));
    }
  };
  if (existsSync(dir)) walk(dir, 0);
  return out;
}

const METHOD_RE = /\b(GET|POST|PUT|PATCH|DELETE)\b|\.(get|post|put|patch|delete)\(/g;
const methodsIn = (text) => {
  const s = new Set();
  for (const m of text.matchAll(METHOD_RE)) s.add((m[1] ?? m[2]).toLowerCase());
  return s;
};

/**
 * @param swagger parsed swagger
 * @param units [{ id, text, consts }]: id is "<symbol id>" or "<symbol id>#<anchor>"
 * @returns Map "method /path/" -> [unit id]
 */
export function computeSdkCalls(swagger, units) {
  const byNorm = new Map();
  for (const [path, item] of Object.entries(swagger.paths ?? {})) {
    const n = normPath(path);
    if (n.split('/').length < 2) continue;
    const ms = Object.keys(item).filter((k) => ['get', 'put', 'post', 'delete', 'patch'].includes(k));
    byNorm.set(n, ms.map((m) => ({ key: `${m} ${path}`, method: m })));
  }
  const calls = new Map();
  const add = (key, id) => { const l = calls.get(key) ?? calls.set(key, []).get(key); if (!l.includes(id)) l.push(id); };
  for (const u of units) {
    const hits = new Set();
    for (const m of u.text.matchAll(/["'`]([^"'`\n]{3,200})["'`]/g)) { const n = normPath(m[1]); if (byNorm.has(n)) hits.add(n); }
    for (const m of u.text.matchAll(/\bRoutes\.(\w+)/g)) { const n = u.consts.get(m[1]); if (n && byNorm.has(n)) hits.add(n); }
    if (!hits.size) continue;
    const ms = methodsIn(u.text);
    for (const n of hits) {
      const ops = byNorm.get(n);
      const pick = ops.filter((o) => ms.has(o.method));
      for (const o of pick.length ? pick : ops) add(o.key, u.id);
    }
  }
  return calls;
}

/** Build call units from shards whose source files are readable under srcDir. */
export function unitsFromShard(shard, srcDir, consts) {
  const units = [];
  const cache = new Map();
  const lines = (path) => { if (!cache.has(path)) { try { cache.set(path, readFileSync(join(srcDir, path), 'utf8').split('\n')); } catch { cache.set(path, null); } } return cache.get(path); };
  const slice = (src) => { if (!src?.endLine) return ''; const l = lines(src.path); return l ? l.slice(src.line - 1, src.endLine).join('\n') : ''; };
  for (const s of shard.symbols) {
    const members = s.members ?? [];
    for (const m of members) {
      if (!m.source) continue;
      const text = slice(m.source);
      if (text) units.push({ id: `${s.id}#${m.anchor}`, symbol: s.id, text, consts });
    }
    if (!members.length || s.kind === 'function' || s.kind === 'module-function') {
      const text = slice(s.source);
      if (text) units.push({ id: s.id, symbol: s.id, text, consts });
    }
  }
  return units;
}
