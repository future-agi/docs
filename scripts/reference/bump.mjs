#!/usr/bin/env node
// Moves every pin in reference.lock.json to the current head of its tracked ref
// (git ls-remote; read-only). Run sync:reference afterwards.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { REPO_ROOT } from './fetch-sources.mjs';

const path = join(REPO_ROOT, 'reference.lock.json');
const lock = JSON.parse(readFileSync(path, 'utf8'));
for (const [id, s] of Object.entries(lock.sources)) {
  const ref = s.ref ?? 'main';
  const isTag = /^v\d+\.\d+\.\d+/.test(ref);
  const refs = isTag ? [`refs/tags/${ref}^{}`, `refs/tags/${ref}`] : [`refs/heads/${ref}`];
  const r = spawnSync('git', ['ls-remote', `https://github.com/${s.repo}.git`, ...refs], { encoding: 'utf8' });
  const lines = r.stdout.trim().split(/\r?\n/).filter(Boolean);
  const peeled = lines.find((line) => line.endsWith(`refs/tags/${ref}^{}`));
  const commit = (peeled ?? lines[0] ?? '').split(/\s+/)[0];
  if (r.status !== 0 || !/^[0-9a-f]{40}$/.test(commit)) throw new Error(`cannot resolve ${id} ${ref}: ${r.stderr}`);
  if (commit !== s.commit) console.log(`${id}: ${s.commit.slice(0, 9)} -> ${commit.slice(0, 9)}`);
  s.commit = commit;
}
writeFileSync(path, JSON.stringify(lock, null, 2) + '\n');
