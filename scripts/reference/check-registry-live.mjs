#!/usr/bin/env node
// Live PyPI / npm freshness check for published reference packages.
// Runs in CI to guarantee that the documented version of every active flagship
// package (Python SDK, TypeScript SDK, Agent Learning Kit, Gateway clients,
// and published Omega packages) is neither behind nor ahead of live PyPI/npm
// unless explicitly listed in publish.versionLag or publish.deprecatedPackages.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './fetch-sources.mjs';
import { ownedBy, ownerFields } from './registry.mjs';

const num = (v) => String(v).split(/[-+]/)[0].split('.').map((x) => Number.parseInt(x, 10) || 0);
export const below = (a, b) => {
  const x = num(a);
  const y = num(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
};

export function collectCheckedPackages(repoRoot = REPO_ROOT) {
  const lock = JSON.parse(readFileSync(join(repoRoot, 'reference.lock.json'), 'utf8'));
  const cfg = JSON.parse(readFileSync(join(repoRoot, 'scripts/reference/reference.config.json'), 'utf8'));
  const pIdx = JSON.parse(readFileSync(join(repoRoot, 'src/data/reference/platform-index.json'), 'utf8'));
  const oIdxPath = join(repoRoot, 'src/data/reference/omega-index.json');
  const oPkgs = existsSync(oIdxPath) ? JSON.parse(readFileSync(oIdxPath, 'utf8')).packages ?? [] : [];
  const lag = cfg.publish?.versionLag || {};
  const deprecated = cfg.publish?.deprecatedPackages || {};
  const excludedSources = new Set(cfg.publish?.liveRegistryCheck?.excludeSources || ['traceAI']);
  const out = [];
  for (const row of [...pIdx.packages, ...oPkgs]) {
    if (row.language !== 'python' && row.language !== 'typescript') continue;
    const sh = JSON.parse(readFileSync(join(repoRoot, 'src/data/reference', row.file), 'utf8'));
    const sourceId = sh.source?.id || row.source;
    if (excludedSources.has(sourceId)) continue;
    if (lag[sh.package.id] || deprecated[sh.package.id]) continue;
    const reg = lock.registry?.[sh.package.id] || sh.package.registry;
    if (!reg?.published) continue;
    out.push({
      id: sh.package.id,
      language: sh.package.language,
      name: sh.package.name,
      version: sh.package.version,
      repo: lock.sources?.[sourceId]?.repo || '',
    });
  }
  return out;
}

export async function fetchLiveLatest(pkg, fetchImpl = fetch) {
  const url = pkg.language === 'python'
    ? `https://pypi.org/pypi/${encodeURIComponent(pkg.name)}/json`
    : `https://registry.npmjs.org/${pkg.name.replace('/', '%2F')}`;
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(15000) });
  if (res.status === 404) return { published: false };
  if (!res.ok) throw new Error(`${url} returned HTTP ${res.status}`);
  const j = await res.json();
  if (!ownedBy(ownerFields(pkg.language, j), pkg.repo)) return { published: false, foreign: true };
  const latest = pkg.language === 'python' ? j.info?.version : j['dist-tags']?.latest;
  return { published: true, latest };
}

export async function checkLiveRegistry(packages, fetchImpl = fetch) {
  const problems = [];
  const concurrency = 8;
  let idx = 0;
  async function worker() {
    while (idx < packages.length) {
      const pkg = packages[idx++];
      const live = await fetchLiveLatest(pkg, fetchImpl);
      if (!live.published || !live.latest) continue;
      const regName = pkg.language === 'python' ? 'PyPI' : 'npm';
      if (below(pkg.version, live.latest)) {
        problems.push(`${pkg.id} (${pkg.name}) documents ${pkg.version}, behind live ${regName} latest ${live.latest}`);
      } else if (below(live.latest, pkg.version)) {
        problems.push(`${pkg.id} (${pkg.name}) documents ${pkg.version}, ahead of live ${regName} latest ${live.latest}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, packages.length)) }, () => worker()));
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pkgs = collectCheckedPackages();
  const problems = await checkLiveRegistry(pkgs);
  if (problems.length) {
    for (const p of problems) console.error(`registry-live: ${p}`);
    process.exit(1);
  }
  console.log(`registry-live: ${pkgs.length} active published package(s) match live PyPI/npm latest`);
}
