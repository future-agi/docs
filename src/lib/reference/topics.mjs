/**
 * Topics: hand-written sections that big packages are browsed by (spec D2,
 * section 6.2). A topic matches a symbol by its source file (glob relative to
 * the package's src/, or the package root for Python) and/or its module import
 * path. The first matching topic wins; the last one must be a catch-all.
 *
 * REST and MCP have no topic config: their tags and tool groups (the modules)
 * are their topics, and keep their URLs.
 */
import fs from 'node:fs';
import path from 'node:path';

const CONFIG_FILE = 'scripts/reference/reference.config.json';
let config = null;
/** scripts/reference/reference.config.json, read relative to cwd (Astro bundles this file). */
export function referenceConfig(cwd = process.cwd()) {
  if (config) return config;
  try { config = JSON.parse(fs.readFileSync(path.join(cwd, CONFIG_FILE), 'utf8')); } catch { config = {}; }
  return config;
}
export const setReferenceConfig = (c) => { config = c; };

const globCache = new Map();
/** '*' matches inside one segment, '**' across segments. */
export function globRe(glob) {
  if (!globCache.has(glob)) {
    const re = glob.split('**').map((part) => part.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*');
    globCache.set(glob, new RegExp(`^${re}$`));
  }
  return globCache.get(glob);
}

/** Source path relative to the package's src/ (TypeScript) or the package root. */
export function relSource(sym) {
  const p = sym.source?.path || '';
  const i = p.indexOf('/src/');
  if (i >= 0) return p.slice(i + 5);
  return p.replace(/^src\//, '');
}

export function matchTopic(topics, sym, importPath) {
  const file = relSource(sym);
  for (const t of topics) {
    if (t.files?.some((g) => globRe(g).test(file))) return t;
    if (t.modules?.some((g) => globRe(g).test(importPath || ''))) return t;
  }
  return null;
}

/**
 * Topics of one package entry: [{ slug, title, summary, symbols, catchAll }] in
 * config order, empty ones dropped. Fills `assign` (symbol id -> topic).
 */
export function topicsFor(entry, symbols, moduleOf, rules, assign, order = []) {
  if (!rules?.length) return [];
  const topics = rules.map((r, i) => ({ slug: r.slug, title: r.title, summary: r.summary || '', files: r.files, modules: r.modules, symbols: [], catchAll: i === rules.length - 1 }));
  for (const s of symbols) {
    const t = matchTopic(topics, s, moduleOf(s)?.importPath) || topics[topics.length - 1];
    t.symbols.push(s);
    assign.set(s.id, t);
  }
  // Display order (config `topicOrder`) is separate from match order: the first matching rule wins,
  // so narrow rules come first in the config, while readers see Agents before the managed-agent kernel.
  const rank = (t) => { const i = order.indexOf(t.slug); return i < 0 ? order.length + topics.indexOf(t) : i; };
  return topics.filter((t) => t.symbols.length).sort((a, b) => (a.catchAll - b.catchAll) || rank(a) - rank(b));
}

/** Problems with a package's topics (check:reference): missing, empty, catch-all over 10%. */
export function topicProblems(model, threshold = 400) {
  const out = [];
  const cfg = referenceConfig().topics || {};
  for (const [id, rules] of Object.entries(cfg)) {
    if (!model.packages.has(id)) { out.push(`topics: ${id} is not a package`); continue; }
    const slugs = new Set();
    for (const r of rules) { if (slugs.has(r.slug)) out.push(`topics: ${id} has two topics "${r.slug}"`); slugs.add(r.slug); if (r.slug === 'all' || r.slug === 'modules' || r.slug === 'readme' || /^\d+$/.test(r.slug)) out.push(`topics: ${id} topic slug "${r.slug}" is reserved`); }
    const last = rules[rules.length - 1];
    if (!last?.files?.includes('**') && !last?.files?.includes('*') && !last?.modules?.includes('**')) out.push(`topics: ${id}: the last topic must be a catch-all ("files": ["**"])`);
    const e = model.packages.get(id);
    for (const r of rules.slice(0, -1)) if (!e.topics.some((t) => t.slug === r.slug)) out.push(`topics: ${id} topic "${r.slug}" matches no symbol`);
    const more = e.topics.find((t) => t.catchAll);
    if (more && more.symbols.length > e.symbolCount * 0.1) out.push(`topics: ${id}: the catch-all "${more.slug}" holds ${more.symbols.length} of ${e.symbolCount} symbols (over 10%)`);
  }
  for (const e of model.packages.values()) {
    if (e.symbolCount > threshold && !cfg[e.pkg.id] && !['rest', 'mcp', 'cli'].includes(e.pkg.language)) out.push(`topics: ${e.pkg.id} has ${e.symbolCount} symbols and no topics`);
  }
  return out;
}
