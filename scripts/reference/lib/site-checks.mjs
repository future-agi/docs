// Checks of the site-side reference config against the renderer's model
// (Reference v2 spec 6.5), run by check:reference after the data checks:
//   routes        v2 routes are unique (case-insensitive), no root-segment clash
//   topics        every package over 400 symbols has topics; none empty; catch-all <= 10%
//   counterparts  every pair names two existing packages in different languages
//   docs links    every package resolves to a guide (packageDocs, then groupDocs) that exists
//   publish lint  no internal wording beyond publish-lint.baseline.json, a ratchet
//                 (--update-lint-baseline shrinks it, --reset-lint-baseline rewrites it)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const LINT_BASELINE = 'scripts/reference/publish-lint.baseline.json';

/** The baseline: the hits, plus their total and per-pattern counts so a diff shows the ratchet move. */
export function writeLintBaseline(file, hits) {
  const byPattern = {};
  for (const h of hits) { const p = h.split('\t')[1]; byPattern[p] = (byPattern[p] || 0) + 1; }
  const sorted = [...hits].sort();
  writeFileSync(file, JSON.stringify({ note: 'Internal wording the reference still publishes. A ratchet: check:reference fails on any hit not listed here, and the list only shrinks (--update-lint-baseline drops fixed entries). Fix these upstream in the doc comments.', total: sorted.length, byPattern: Object.fromEntries(Object.entries(byPattern).sort()), hits: sorted }, null, 1) + '\n');
}

/** A site route exists as a page source (mdx, md or astro, or an index of those). */
export function pageExists(repoRoot, url) {
  const p = String(url).split('#')[0].replace(/\/$/, '');
  const base = join(repoRoot, 'src/pages', p);
  return ['.mdx', '.md', '.astro'].some((x) => existsSync(base + x) || existsSync(join(base, 'index' + x)));
}

/**
 * Warnings about the REST source (plan SP1-21; the fixes belong to the OpenAPI document): a description
 * that names a parameter the operation does not declare ("?compare_to=", "`version_id` query parameter"),
 * and a GET whose 2xx response is a write serializer (*Update, *Create, *Request).
 */
export function restSourceWarnings(model) {
  const out = [];
  for (const s of model.symbols.values()) {
    if (s.kind !== 'operation' || !s.rest) continue;
    const r = s.rest;
    const where = `${r.method.toUpperCase()} ${r.path}`;
    const declared = new Set((r.parameters || []).map((p) => p.name));
    const text = s.doc?.markdown || '';
    const named = new Set();
    for (const m of text.matchAll(/[?&]([a-z_][a-z0-9_]*)=/g)) named.add(m[1]);
    for (const sentence of text.split(/(?<=[.!?])\s+/)) {
      if (!/\bparam(?:eter)?s?\b/i.test(sentence)) continue;
      for (const m of sentence.matchAll(/`{1,2}([a-z_][a-z0-9_]*)`{1,2}/g)) named.add(m[1]);
    }
    const missing = [...named].filter((n) => !declared.has(n) && !r.path.includes(`{${n}}`));
    if (missing.length) out.push(`REST source: ${where} describes ${missing.map((n) => `"${n}"`).join(', ')} but does not declare ${missing.length > 1 ? 'them' : 'it'}`);
    if (r.method === 'get') {
      const ok = (r.responses || []).filter((x) => /^2/.test(String(x.status)) && x.schema?.text);
      const write = ok.find((x) => /(Update|Create|Request)$/.test(x.schema.text.replace(/\[\]$/, '')));
      if (write) out.push(`REST source: ${where} (GET) returns ${write.schema.text}, a write serializer`);
    }
  }
  return out;
}

export async function referenceChecks({ repoRoot, updateLintBaseline = false, resetLintBaseline = false }) {
  const { getModel } = await import('../../../src/lib/reference/load.mjs');
  const { topicProblems } = await import('../../../src/lib/reference/topics.mjs');
  const { publishLint } = await import('../../../src/lib/reference/publish.mjs');
  const model = getModel({ dir: join(repoRoot, 'src/data/reference'), fresh: true });
  const problems = [...model.problems.map((p) => `routes: ${p}`), ...topicProblems(model)];

  for (const pair of model.config.counterparts || []) {
    const [a, b] = pair;
    if (!model.packages.has(a) || !model.packages.has(b)) problems.push(`counterparts: [${pair.join(', ')}] names a package that does not exist`);
    else if (a.split(':')[0] === b.split(':')[0]) problems.push(`counterparts: [${pair.join(', ')}] are the same language`);
  }
  const { cardWorthy } = await import('../../../src/lib/reference/blocks.mjs');
  for (const [pkgId, ids] of Object.entries(model.config.featured || {})) {
    for (const id of ids) {
      if (!model.symbols.has(id)) problems.push(`featured: ${pkgId} lists ${id}, which does not exist`);
      // Start here skips it for the next documented symbol; the config should name one that has a summary.
      else if (!cardWorthy(model.symbols.get(id))) console.log(`reference: warning: featured: ${pkgId} lists ${id}, which has no summary a card can show (Start here skips it)`);
    }
  }
  for (const e of model.packages.values()) {
    if (!e.docsUrl) problems.push(`docs links: ${e.pkg.id} has no guide (add it to packageDocs or groupDocs in reference.config.json)`);
    else if (e.docsUrl.startsWith('/') && !pageExists(repoRoot, e.docsUrl)) problems.push(`docs links: ${e.pkg.id} guide ${e.docsUrl} is not a page of this site`);
  }
  for (const [key, url] of [...Object.entries(model.config.topicDocs || {}), ...Object.entries(model.config.extraGuides || {}).flatMap(([k, list]) => list.map((g) => [k, g.url]))]) {
    if (url.startsWith('/') && !pageExists(repoRoot, url)) problems.push(`docs links: ${key} guide ${url} is not a page of this site`);
  }
  // Registry (spec D6): fail when docs are ahead of PyPI/npm (unreleased API) OR behind PyPI/npm
  // (stale reference pin) for active packages, unless explicitly explained in publish.versionLag.
  const lag = model.config.publish?.versionLag || {};
  const deprecatedPkgs = model.config.publish?.deprecatedPackages || {};
  const num = (v) => String(v).split(/[-+]/)[0].split('.').map((x) => Number.parseInt(x, 10) || 0);
  const below = (a, b) => { const x = num(a); const y = num(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
  for (const e of model.packages.values()) {
    const r = e.pkg.registry;
    if (r?.published && r.latest && e.pkg.version && !lag[e.pkg.id] && !deprecatedPkgs[e.pkg.id]) {
      const regName = r.kind === 'pypi' ? 'PyPI' : 'npm';
      if (below(r.latest, e.pkg.version)) {
        problems.push(`registry: ${e.pkg.id} documents ${e.pkg.version} but ${regName} has ${r.latest} (release it, pin the documented version, or give a reason in publish.versionLag)`);
      } else if (below(e.pkg.version, r.latest)) {
        problems.push(`registry: ${e.pkg.id} documents ${e.pkg.version} which is behind ${regName} latest ${r.latest} (run scripts/reference/bump.mjs && npm run sync:reference, or document the lag in publish.versionLag)`);
      }
    }
  }
  for (const id of Object.keys(lag)) if (!model.packages.has(id)) problems.push(`registry: publish.versionLag names ${id}, which is not a package`);
  for (const w of restSourceWarnings(model)) console.log(`reference: warning: ${w}`);

  // The publish lint is a ratchet (plan SP0-10): a hit that is not in the baseline fails, and the baseline only
  // shrinks. --update-lint-baseline drops the entries that are fixed and refuses to add new ones;
  // --reset-lint-baseline rewrites it from scratch (only when the deny list itself changes).
  const hits = publishLint(model);
  const file = join(repoRoot, LINT_BASELINE);
  const base = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).hits : [];
  const have = new Set(hits);
  const known = new Set(base);
  const fresh = hits.filter((h) => !known.has(h));
  const fixed = base.filter((h) => !have.has(h));
  if (resetLintBaseline) writeLintBaseline(file, hits);
  else if (updateLintBaseline) {
    if (fresh.length) problems.push(`publish lint: ${fresh.length} new hit(s); the baseline only shrinks (fix them, or --reset-lint-baseline when the deny list changed)`);
    else writeLintBaseline(file, base.filter((h) => have.has(h)));
  } else {
    for (const h of fresh.slice(0, 20)) problems.push(`publish lint: ${h.replace(/\t/g, ' | ')}`);
    if (fresh.length > 20) problems.push(`publish lint: ${fresh.length - 20} more new hits`);
    if (fixed.length) console.log(`reference: publish lint: ${fixed.length} baseline entr${fixed.length === 1 ? 'y is' : 'ies are'} fixed; run npm run check:reference -- --update-lint-baseline to shrink the baseline (${base.length} -> ${base.length - fixed.length})`);
  }
  return problems;
}
