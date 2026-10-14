// Checks of the site-side reference config against the renderer's model
// (Reference v2 spec 6.5), run by check:reference after the data checks:
//   routes        v2 routes are unique (case-insensitive), no root-segment clash
//   topics        every package over 400 symbols has topics; none empty; catch-all <= 10%
//   counterparts  every pair names two existing packages in different languages
//   docs links    every package resolves to a guide (packageDocs, then groupDocs) that exists
//   publish lint  no internal wording beyond publish-lint.baseline.json
//                 (--update-lint-baseline rewrites the baseline)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const LINT_BASELINE = 'scripts/reference/publish-lint.baseline.json';

/** A site route exists as a page source (mdx, md or astro, or an index of those). */
export function pageExists(repoRoot, url) {
  const p = String(url).split('#')[0].replace(/\/$/, '');
  const base = join(repoRoot, 'src/pages', p);
  return ['.mdx', '.md', '.astro'].some((x) => existsSync(base + x) || existsSync(join(base, 'index' + x)));
}

export async function referenceChecks({ repoRoot, updateLintBaseline = false }) {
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
  for (const [pkgId, ids] of Object.entries(model.config.featured || {})) for (const id of ids) if (!model.symbols.has(id)) problems.push(`featured: ${pkgId} lists ${id}, which does not exist`);
  for (const e of model.packages.values()) {
    if (!e.docsUrl) problems.push(`docs links: ${e.pkg.id} has no guide (add it to packageDocs or groupDocs in reference.config.json)`);
    else if (e.docsUrl.startsWith('/') && !pageExists(repoRoot, e.docsUrl)) problems.push(`docs links: ${e.pkg.id} guide ${e.docsUrl} is not a page of this site`);
  }

  const hits = publishLint(model);
  const file = join(repoRoot, LINT_BASELINE);
  if (updateLintBaseline) {
    writeFileSync(file, JSON.stringify({ note: 'Internal wording the reference publishes today. Only new hits fail check:reference; fix these upstream in the docstrings.', hits }, null, 1) + '\n');
  } else {
    const base = existsSync(file) ? new Set(JSON.parse(readFileSync(file, 'utf8')).hits) : new Set();
    const fresh = hits.filter((h) => !base.has(h));
    for (const h of fresh.slice(0, 20)) problems.push(`publish lint: ${h.replace(/\t/g, ' | ')}`);
    if (fresh.length > 20) problems.push(`publish lint: ${fresh.length - 20} more new hits`);
  }
  return problems;
}
