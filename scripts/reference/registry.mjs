#!/usr/bin/env node
// Refreshes lock.registry: for every package in the generated index, is it on
// npm / PyPI, is its documented version published, and what is newest? (Public registry reads only.)
// The sync reads these from the lock, so generation stays offline and
// reproducible; a published version that differs from the pinned source shows
// up in the shard diff of the weekly bump.
//
// A registry name counts as ours only when its metadata says so: it names
// Future AGI (author, maintainer, homepage, project URLs) or the shard's source
// repository. `traceai` on PyPI is someone else's package (version 0.0.0), so
// "pip install traceai" must never be printed (spec D6).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './fetch-sources.mjs';

const OURS = /future[-_ ]?agi|futureagi/i;

/** True when registry metadata (PyPI `info` or an npm packument) names Future AGI or `repo` ('owner/name'). */
export function ownedBy(meta, repo) {
  const text = JSON.stringify(meta ?? {});
  if (OURS.test(text)) return true;
  return !!repo && text.toLowerCase().includes(`github.com/${repo.toLowerCase()}`);
}

/** The fields of a registry response that say who publishes it (the full packument is megabytes). */
export function ownerFields(language, j) {
  if (language === 'python') {
    const i = j.info ?? {};
    return { author: i.author, author_email: i.author_email, maintainer: i.maintainer, maintainer_email: i.maintainer_email, home_page: i.home_page, project_url: i.project_url, project_urls: i.project_urls };
  }
  const latest = j.versions?.[j['dist-tags']?.latest] ?? {};
  return { repository: latest.repository ?? j.repository, homepage: latest.homepage ?? j.homepage, author: latest.author ?? j.author, maintainers: j.maintainers };
}

/** True when registry metadata proves the documented version exists (PyPI also requires a release file). */
export function versionPublished(language, j, version) {
  if (typeof version !== 'string' || !version) return false;
  if (language === 'typescript') return Object.hasOwn(j?.versions ?? {}, version);
  if (language === 'python') {
    const files = j?.releases?.[version];
    return Object.hasOwn(j?.releases ?? {}, version) && Array.isArray(files) && files.length > 0;
  }
  return false;
}

async function main() {
  const lockPath = join(REPO_ROOT, 'reference.lock.json');
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const index = JSON.parse(readFileSync(join(REPO_ROOT, 'src/data/reference/platform-index.json'), 'utf8'));
  const omegaIdxPath = join(REPO_ROOT, 'src/data/reference/omega-index.json');
  const omegaPkgs = [];
  if (existsSync(omegaIdxPath)) {
    const oIdx = JSON.parse(readFileSync(omegaIdxPath, 'utf8'));
    for (const row of oIdx.packages ?? []) {
      if (row.language !== 'typescript') continue;
      const sh = JSON.parse(readFileSync(join(REPO_ROOT, 'src/data/reference', row.file), 'utf8'));
      omegaPkgs.push({ id: sh.package.id, language: 'typescript', name: sh.package.name, version: sh.package.version, source: 'omega' });
    }
  }
  const allPackages = [...index.packages, ...omegaPkgs];
  const out = {};
  const foreign = [];
  for (const p of allPackages) {
    if (p.language !== 'python' && p.language !== 'typescript') continue;
    const url = p.language === 'python' ? `https://pypi.org/pypi/${encodeURIComponent(p.name)}/json` : `https://registry.npmjs.org/${p.name.replace('/', '%2F')}`;
    const res = await fetch(url).catch(() => null);
    if (!res) throw new Error(`registry unreachable for ${p.name}`);
    if (res.status === 404) { out[p.id] = { published: false, versionPublished: false }; continue; }
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const j = await res.json();
    const latest = p.language === 'python' ? j.info.version : j['dist-tags']?.latest;
    if (!ownedBy(ownerFields(p.language, j), lock.sources?.[p.source]?.repo)) {
      // The name is taken by another publisher: not ours to install.
      out[p.id] = { published: false, versionPublished: false, nameTakenBy: 'another publisher', ...(latest ? { foreignLatest: latest } : {}) };
      foreign.push(`${p.name} (${p.language === 'python' ? 'PyPI' : 'npm'} ${latest ?? '?'})`);
      continue;
    }
    out[p.id] = { published: true, latest, versionPublished: versionPublished(p.language, j, p.version) };
  }
  lock.registry = Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
  console.log(`registry: ${Object.values(out).filter((r) => r.published).length} of ${Object.keys(out).length} packages are published`);
  if (foreign.length) console.log(`registry: names held by another publisher (shown as not published): ${foreign.join(', ')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
