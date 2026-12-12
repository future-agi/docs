// Producer bindings are read from source, never from rendered output or a receipt's
// claimed file inventory. Relative paths match the repository (and digest) on all OSes.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';

const COMMIT = /^[0-9a-f]{40}$/;
function readRegular(root, relative) {
  let file = root;
  for (const part of relative.split('/')) {
    if (!part || part === '.' || part === '..') throw new Error(`unsafe producer source path: ${relative}`);
    file = path.join(file, part);
    if (lstatSync(file).isSymbolicLink()) throw new Error(`symlink in producer source: ${relative}`);
  }
  if (!lstatSync(file).isFile()) throw new Error(`non-regular producer source: ${relative}`);
  return readFileSync(file);
}

/**
 * Digest v1: lexically sort repository-relative UTF-8 paths. For each append
 * path + NUL + decimal byte length + NUL + unmodified bytes + NUL to SHA-256.
 * Docs bind their actual MD/MDX source; a reference subtree binds its complete
 * ingest shard, including every nested symbol/Markdown/search payload. Every
 * group also binds omega-index.json and usages.json: shared reference inputs
 * can change served links and learning/search payloads without changing a shard.
 * Commit provenance comes from the regeneration lock and each selected shard.
 */
export function producerBinding(group, sourceRoot = process.cwd()) {
  const root = path.resolve(sourceRoot);
  const lock = JSON.parse(readRegular(root, 'omega.lock.json'));
  if (!COMMIT.test(lock.commit) || lock.dirty) throw new Error('producer commit requires a clean regeneration lock');
  const inputs = new Map();
  for (const route of group.pages) {
    if (!/^\/docs\/omega(?:\/[a-zA-Z0-9_-]+)*$/.test(route)) throw new Error(`unsupported producer page: ${route}`);
    const stem = `src/pages${route}`;
    const candidates = [stem + '.mdx', stem + '.md', stem + '/index.mdx', stem + '/index.md']
      .filter((file) => existsSync(path.join(root, file)));
    if (candidates.length !== 1) throw new Error(`producer source must resolve exactly once: ${route}`);
    inputs.set(candidates[0], readRegular(root, candidates[0]));
  }
  for (const route of group.subtrees) {
    const match = /^\/reference\/(typescript|python|cli|rest|mcp)\/([a-zA-Z0-9_-]+)$/.exec(route);
    if (!match) throw new Error(`unsupported producer subtree: ${route}`);
    const file = `src/data${route}.json`;
    const bytes = readRegular(root, file);
    const shard = JSON.parse(bytes);
    if (shard.source?.id !== 'omega' || shard.source.commit !== lock.commit) {
      throw new Error(`producer commit mismatch: ${file}`);
    }
    if (shard.package?.language !== match[1] || shard.package.slug !== match[2]) {
      throw new Error(`producer subtree identity mismatch: ${file}`);
    }
    inputs.set(file, bytes);
  }
  if (!inputs.size) throw new Error('producer binding refuses an empty release group');
  for (const file of ['src/data/reference/omega-index.json', 'src/data/reference/usages.json']) {
    inputs.set(file, readRegular(root, file));
  }
  const hash = createHash('sha256');
  for (const file of [...inputs.keys()].sort()) {
    const bytes = inputs.get(file);
    hash.update(`${file}\0${bytes.length}\0`).update(bytes).update('\0');
  }
  return { commit: lock.commit, sha256: hash.digest('hex') };
}
