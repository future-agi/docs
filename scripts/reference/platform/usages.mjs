// Which pages of this site import or mention a platform SDK symbol.
// Scans src/pages/docs/** (never the generated Omega pages) for import
// statements in code blocks and for backticked identifiers that name exactly
// one symbol.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

function* mdFiles(dir, skip) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (skip.some((s) => p.endsWith(s) || p.includes(s + '/'))) continue;
    if (statSync(p).isDirectory()) yield* mdFiles(p, skip);
    else if (/\.mdx?$/.test(e)) yield p;
  }
}

const routeOf = (pagesDir, file) => {
  let r = '/' + relative(pagesDir, file).replace(/\\/g, '/').replace(/\.mdx?$/, '').replace(/\/index$/, '');
  return pagesDir.endsWith('docs') ? '/docs' + (r === '/.' || r === '/' ? '' : r) : r;
};

const title = (text, fallback) => text.match(/^---[\s\S]*?\ntitle:\s*["']?(.+?)["']?\s*\n[\s\S]*?---/)?.[1] ?? fallback;

/** @returns pages: [{url, title, imports:Set<"py:module:name"|"ts:spec:name">, words:Set<string>}] */
export function scanDocs(repoRoot, cfg = {}) {
  const pagesDir = join(repoRoot, cfg.pagesDir ?? 'src/pages/docs');
  const skip = (cfg.exclude ?? []).map((e) => join(repoRoot, e));
  const pages = [];
  for (const f of mdFiles(pagesDir, skip)) {
    const text = readFileSync(f, 'utf8');
    const imports = new Set();
    const words = new Set();
    for (const m of text.matchAll(/^\s*from\s+([\w.]+)\s+import\s+\(?([^\n)]+)/gm)) for (const n of m[2].split(',')) { const nm = n.trim().split(/\s+as\s+/)[0].replace(/[()\\]/g, '').trim(); if (/^\w+$/.test(nm)) imports.add(`py:${m[1]}:${nm}`); }
    for (const m of text.matchAll(/import\s*(?:type\s*)?\{([^}]+)\}\s*from\s*["']([^"']+)["']/g)) for (const n of m[1].split(',')) { const nm = n.trim().split(/\s+as\s+/)[0].replace(/^type\s+/, '').trim(); if (/^\w+$/.test(nm)) imports.add(`ts:${m[2]}:${nm}`); }
    for (const m of text.matchAll(/`([A-Z][A-Za-z0-9]{5,})(?:\(\))?`/g)) words.add(m[1]);
    if (imports.size || words.size) pages.push({ url: routeOf(pagesDir, f), title: title(text, routeOf(pagesDir, f)), imports, words });
  }
  return pages.sort((a, b) => (a.url < b.url ? -1 : 1));
}

export function applyDocUsages(shards, pages, cap = 50) {
  // name -> symbols (for unambiguous mentions)
  const byName = new Map();
  const byImport = new Map();
  for (const sh of shards) {
    if (sh.package.language !== 'python' && sh.package.language !== 'typescript') continue;
    for (const s of sh.symbols) {
      (byName.get(s.name) ?? byName.set(s.name, []).get(s.name)).push(s);
      for (const ip of s.importPaths ?? []) {
        const key = sh.package.language === 'python' ? (ip.match(/^from (\S+) import (\w+)$/) ? `py:${ip.split(' ')[1]}:${s.name}` : null) : `ts:${ip}:${s.name}`;
        if (key) (byImport.get(key) ?? byImport.set(key, []).get(key)).push(s);
      }
    }
  }
  const acc = new Map();
  const add = (s, p, how) => {
    const l = acc.get(s) ?? acc.set(s, new Map()).get(s);
    if (!l.has(p.url) || how === 'import') l.set(p.url, { url: p.url, title: p.title, how });
  };
  for (const p of pages) {
    for (const k of p.imports) for (const s of byImport.get(k) ?? []) add(s, p, 'import');
    for (const w of p.words) { const c = byName.get(w); if (c?.length === 1) add(c[0], p, 'mention'); }
  }
  for (const [s, m] of acc) {
    const docs = [...m.values()].sort((a, b) => (a.how === b.how ? (a.url < b.url ? -1 : 1) : a.how === 'import' ? -1 : 1)).slice(0, cap);
    s.usages = { ...(s.usages ?? {}), docs };
  }
}
