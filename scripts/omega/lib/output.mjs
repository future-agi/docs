/**
 * @module omega/lib/output
 *
 * The generated files are first written to a staging directory, then compared with the
 * docs repository. `sync` makes the repository match the staging directory (writing new and
 * changed files, deleting generated files a fresh run no longer produces); `--check` only
 * reports the differences. Only the paths this pipeline owns are ever touched.
 *
 * omega.lock.json is compared without its `generatedAt`, so a re-sync of the same commit is
 * a no-op, and --check passes on an up-to-date tree at any later time.
 */

import { siteOwnedFiles } from './site-policy.mjs';

import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** Every file under `root`, as sorted '/'-separated paths relative to it. */
export async function listFiles(root) {
  const out = [];
  async function walk(directory, prefix) {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
    for (const entry of entries) {
      if (entry.name === '.DS_Store') continue;
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(path.join(directory, entry.name), relative);
      else out.push(relative);
    }
  }
  await walk(root, '');
  return out.sort();
}

export async function writeStaged(stageRoot, relative, content) {
  const file = path.join(stageRoot, ...relative.split('/'));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

function withoutGeneratedAt(text) {
  try {
    const lock = JSON.parse(text);
    delete lock.generatedAt;
    return JSON.stringify(lock);
  } catch {
    return text;
  }
}

/**
 * Compare the staged output with the repository. `owned` lists the owned paths: directories
 * (every file under them is generated) and single files. Returns { added, changed, removed }.
 */
export async function compareOutput(stageRoot, repoRoot, owned, lockPath) {
  const added = [];
  const changed = [];
  const removed = [];
  for (const entry of owned) {
    const stagedFiles = entry.directory
      ? (await listFiles(path.join(stageRoot, entry.path))).map((file) => `${entry.path}/${file}`)
      : existsSync(path.join(stageRoot, entry.path)) ? [entry.path] : [];
    const repoFiles = entry.directory
      ? (await listFiles(path.join(repoRoot, entry.path))).map((file) => `${entry.path}/${file}`)
      : existsSync(path.join(repoRoot, entry.path)) ? [entry.path] : [];
    const repoSet = new Set(repoFiles);
    const stagedSet = new Set(stagedFiles);
    for (const file of stagedFiles) {
      if (!repoSet.has(file)) {
        added.push(file);
        continue;
      }
      const [staged, current] = await Promise.all([readFile(path.join(stageRoot, file)), readFile(path.join(repoRoot, file))]);
      const same =
        file === lockPath ? withoutGeneratedAt(staged.toString('utf8')) === withoutGeneratedAt(current.toString('utf8')) : staged.equals(current);
      if (!same) changed.push(file);
    }
    for (const file of repoFiles) if (!stagedSet.has(file) && !siteOwnedFiles.has(file)) removed.push(file);
  }
  return { added, changed, removed };
}

/** Make the repository match the staged output, for the differences `compareOutput` found. */
export async function applyOutput(stageRoot, repoRoot, diff, owned) {
  for (const file of [...diff.added, ...diff.changed]) {
    const target = path.join(repoRoot, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, await readFile(path.join(stageRoot, file)));
  }
  for (const file of diff.removed) await rm(path.join(repoRoot, file), { force: true });
  for (const entry of owned.filter((candidate) => candidate.directory)) {
    await pruneEmptyDirectories(path.join(repoRoot, entry.path), true);
  }
}

async function pruneEmptyDirectories(directory, keepRoot) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) await pruneEmptyDirectories(path.join(directory, entry.name), false);
  }
  if (!keepRoot && (await readdir(directory)).length === 0) await rmdir(directory);
}
