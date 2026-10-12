#!/usr/bin/env node
// Refreshes lock.registry: for every package in the generated index, is it on
// npm / PyPI and what is the newest version? (Public registry reads only.)
// The sync reads these from the lock, so generation stays offline and
// reproducible; a published version that differs from the pinned source shows
// up in the shard diff of the weekly bump.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './fetch-sources.mjs';

const lockPath = join(REPO_ROOT, 'reference.lock.json');
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
const index = JSON.parse(readFileSync(join(REPO_ROOT, 'src/data/reference/platform-index.json'), 'utf8'));
const out = {};
for (const p of index.packages) {
  if (p.language !== 'python' && p.language !== 'typescript') continue;
  const url = p.language === 'python' ? `https://pypi.org/pypi/${encodeURIComponent(p.name)}/json` : `https://registry.npmjs.org/${p.name.replace('/', '%2F')}`;
  const res = await fetch(url).catch(() => null);
  if (!res) throw new Error(`registry unreachable for ${p.name}`);
  if (res.status === 404) { out[p.id] = { published: false }; continue; }
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const j = await res.json();
  out[p.id] = { published: true, latest: p.language === 'python' ? j.info.version : j['dist-tags']?.latest };
}
lock.registry = Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
console.log(`registry: ${Object.values(out).filter((r) => r.published).length} of ${Object.keys(out).length} packages are published`);
