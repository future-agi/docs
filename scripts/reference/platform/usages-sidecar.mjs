// The usages sidecar, src/data/reference/usages.json (Reference v2 spec 6.3):
// which docs pages, cookbooks and tutorials of this site use a reference
// symbol. Unlike the shard field usages.docs (platform shards only), it covers
// every shard, Omega's included, which are byte-for-byte copies and are never
// edited. The renderer merges both, deduplicated by URL.
//
//   imports   `from x import Y`, `import { Y } from "@omega/core"` in any page
//   mentions  a backticked identifier that names exactly one symbol
//   commands  ```bash fences that run `omega <family>` (CLI families)
// Each entry: { url, title, type: guide|cookbook|tutorial|how-to, how, evidence }.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { dotRoute } from '../../../src/lib/dot-route.mjs';

export const SIDECAR = 'usages.json';
const CAP = 50;
const EXCLUDE = ['src/pages/docs/omega/reference'];

function* mdFiles(dir, skip) {
  for (const e of readdirSync(dir).sort()) {
    const p = join(dir, e);
    if (skip.some((s) => p === s || p.startsWith(s + '/'))) continue;
    if (statSync(p).isDirectory()) yield* mdFiles(p, skip);
    else if (/\.mdx?$/.test(e)) yield p;
  }
}
const front = (text) => text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] || '';
const field = (fm, k) => fm.match(new RegExp(`^${k}:\\s*["']?(.+?)["']?\\s*$`, 'm'))?.[1] ?? null;
const typeOf = (url) => (url.includes('/cookbook/') ? 'cookbook' : url.includes('/tutorials/') ? 'tutorial' : url.includes('/how-to/') ? 'how-to' : 'guide');

export function scanPages(repoRoot) {
  const pagesDir = join(repoRoot, 'src/pages/docs');
  const skip = EXCLUDE.map((e) => join(repoRoot, e));
  const pages = [];
  for (const f of mdFiles(pagesDir, skip)) {
    const text = readFileSync(f, 'utf8');
    const fm = front(text);
    if (/^unlisted:\s*true\s*$/m.test(fm)) continue;
    let url = '/docs/' + relative(pagesDir, f).split('\\').join('/').replace(/\.mdx?$/, '').replace(/(^|\/)index$/, '');
    url = dotRoute(url.replace(/\/$/, ''));
    const imports = new Set();
    const words = new Set();
    const commands = new Set();
    for (const m of text.matchAll(/^\s*from\s+([\w.]+)\s+import\s+\(?([^\n)]+)/gm)) for (const n of m[2].split(',')) { const nm = n.trim().split(/\s+as\s+/)[0].replace(/[()\\]/g, '').trim(); if (/^\w+$/.test(nm)) imports.add(`py:${m[1]}:${nm}`); }
    for (const m of text.matchAll(/import\s*(?:type\s*)?\{([^}]+)\}\s*from\s*["']([^"']+)["']/g)) for (const n of m[1].split(',')) { const nm = n.trim().split(/\s+as\s+/)[0].replace(/^type\s+/, '').trim(); if (/^\w+$/.test(nm)) imports.add(`ts:${m[2]}:${nm}`); }
    for (const m of text.matchAll(/`([A-Z][A-Za-z0-9]{5,})(?:\(\))?`/g)) words.add(m[1]);
    for (const fence of text.matchAll(/```(?:bash|sh|shell|console)\n([\s\S]*?)```/g)) for (const m of fence[1].matchAll(/(?:^|\s|\$ )omega\s+([a-z][a-z0-9-]+)/gm)) commands.add(m[1]);
    if (!imports.size && !words.size && !commands.size) continue;
    pages.push({ url, title: field(fm, 'title') ?? url, type: typeOf(url), evidence: field(fm, 'omegaEvidence'), imports, words, commands });
  }
  return pages;
}

/** Map(symbol id -> entries) from parsed shards and scanned pages. */
export function computeUsages(shards, pages) {
  const byName = new Map();
  const byImport = new Map();
  const byCommand = new Map();
  for (const sh of shards) {
    const lang = sh.package.language;
    if (lang === 'cli') { for (const s of sh.symbols) if (s.cli?.path) byCommand.set(s.cli.path.replace(/^omega\s+/, ''), s); continue; }
    if (lang !== 'python' && lang !== 'typescript') continue;
    for (const s of sh.symbols) {
      if (s.name.startsWith('_')) continue;
      (byName.get(s.name) ?? byName.set(s.name, []).get(s.name)).push(s);
      for (const ip of s.importPaths ?? []) {
        const py = ip.match(/^from (\S+) import (\w+)$/);
        const key = lang === 'python' ? (py ? `py:${py[1]}:${s.name}` : `py:${ip}:${s.name}`) : `ts:${ip}:${s.name}`;
        (byImport.get(key) ?? byImport.set(key, []).get(key)).push(s);
      }
    }
  }
  const acc = new Map();
  const add = (s, p, how) => {
    const l = acc.get(s.id) ?? acc.set(s.id, new Map()).get(s.id);
    if (!l.has(p.url) || how === 'import') l.set(p.url, { url: p.url, title: p.title, type: p.type, how, evidence: p.evidence });
  };
  for (const p of pages) {
    for (const k of p.imports) for (const s of byImport.get(k) ?? []) add(s, p, 'import');
    for (const w of p.words) { const c = byName.get(w); if (c?.length === 1) add(c[0], p, 'mention'); }
    for (const c of p.commands) { const s = byCommand.get(c); if (s) add(s, p, 'command'); }
  }
  const rank = (e) => (e.type === 'cookbook' && /^Tested in CI/.test(e.evidence || '') ? 0 : e.how === 'import' ? 1 : e.how === 'command' ? 2 : 3);
  const out = {};
  for (const id of [...acc.keys()].sort()) {
    out[id] = [...acc.get(id).values()].sort((a, b) => rank(a) - rank(b) || (a.url < b.url ? -1 : 1)).slice(0, CAP);
  }
  return out;
}

const HOW = ['import', 'mention', 'command'];
/**
 * Compact on disk: each page once in `pages` ([url, title, type, evidence]),
 * each symbol a list of [page index, how index]. expandSidecar() turns it back
 * into { id: [{ url, title, type, how, evidence }] }.
 */
export function sidecarText(usages) {
  const pages = [];
  const at = new Map();
  const out = {};
  for (const [id, list] of Object.entries(usages)) {
    out[id] = list.map((e) => {
      if (!at.has(e.url)) { at.set(e.url, pages.length); pages.push([e.url, e.title, e.type, e.evidence]); }
      return [at.get(e.url), HOW.indexOf(e.how)];
    });
  }
  return JSON.stringify({ schemaVersion: 1, generator: 'scripts/reference/platform/usages-sidecar.mjs', pages, usages: out }) + '\n';
}
export function expandSidecar(json) {
  const out = new Map();
  for (const [id, list] of Object.entries(json?.usages || {})) out.set(id, list.map(([p, h]) => { const [url, title, type, evidence] = json.pages[p]; return { url, title, type, how: HOW[h], evidence }; }));
  return out;
}

/** Every shard under the data dir (all languages). */
export function readAllShards(dataDir) {
  const shards = [];
  for (const lang of ['typescript', 'python', 'cli', 'rest', 'mcp']) {
    const d = join(dataDir, lang);
    if (!existsSync(d)) continue;
    for (const f of readdirSync(d).filter((x) => x.endsWith('.json')).sort()) shards.push(JSON.parse(readFileSync(join(d, f), 'utf8')));
  }
  return shards;
}

export const buildSidecar = (repoRoot, dataDir) => sidecarText(computeUsages(readAllShards(dataDir), scanPages(repoRoot)));
