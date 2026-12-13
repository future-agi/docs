/**
 * The Learn block of a symbol page (spec S12, beat B1): guides, tutorials and
 * cookbooks that use the symbol, from the usages sidecar and the shard's
 * usages.docs, deduplicated by URL, tested cookbooks first. With no
 * symbol-level hit, the package's guide. Every symbol page shows at least one
 * guide link.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isHiddenRoute } from '../hidden-routes.mjs';

const titles = new Map();
/** Title of a site page from its frontmatter, read relative to cwd (Astro bundles this file). */
export function pageTitle(url) {
  if (!titles.has(url)) {
    let t = null;
    const base = path.join(process.cwd(), 'src/pages', url.split('#')[0].replace(/\/$/, ''));
    for (const f of [`${base}.mdx`, `${base}.md`, path.join(base, 'index.mdx'), path.join(base, 'index.md')]) {
      // The title may be the first frontmatter line (no newline before it inside the block).
      try { t = fs.readFileSync(f, 'utf8').match(/^---\r?\n(?:[\s\S]*?\r?\n)?title:\s*["']?(.+?)["']?\s*\r?\n[\s\S]*?---/)?.[1] ?? null; } catch { continue; }
      if (t) break;
    }
    // A site-name suffix ("API Reference — Future AGI") is noise in a link.
    titles.set(url, t ? t.replace(/\s+[—–|-]\s+Future AGI(?: Docs)?$/i, '') : t);
  }
  return titles.get(url);
}

const tested = (e) => /^Tested in CI/.test(e.evidence || '');
const rank = (e) => (e.type === 'cookbook' && tested(e) ? 0 : e.type === 'cookbook' ? 1 : e.how === 'import' ? 2 : e.how === 'command' ? 3 : 4);

/** Usage entries of a symbol id: sidecar plus shard usages.docs, by URL. */
export function usagesOf(model, sym) {
  const byUrl = new Map();
  for (const e of model.usages?.get(sym.id) || []) byUrl.set(e.url, e);
  for (const d of sym.usages?.docs || []) {
    if (!d.url || byUrl.has(d.url)) continue;
    byUrl.set(d.url, { url: d.url + (d.anchor ? `#${d.anchor}` : ''), title: d.title, type: /\/cookbook\//.test(d.url) ? 'cookbook' : 'guide', how: d.how, evidence: null });
  }
  return [...byUrl.values()].filter((e) => !isHiddenRoute(e.url)).sort((a, b) => rank(a) - rank(b) || (a.url < b.url ? -1 : 1));
}

/** { entries: [{ url, title, type, tested }], fallback: { url, title } | null } */
export function learnFor(model, sym, entry) {
  const entries = usagesOf(model, sym).map((e) => ({ url: e.url, title: e.title || pageTitle(e.url) || e.url, type: e.type, tested: tested(e), evidence: e.evidence }));
  let fallback = null;
  // No page uses the symbol: the guide of its topic (config `topicDocs`), else the package's guide.
  const topic = model.symTopic?.get(sym.id);
  const url = (topic && (model.config.topicDocs || {})[`${entry.pkg.id}/${topic.slug}`]) || entry.docsUrl;
  if (!entries.length && url && !isHiddenRoute(url)) fallback = { url, title: pageTitle(url) || entry.pkg.name };
  return { entries, fallback };
}
