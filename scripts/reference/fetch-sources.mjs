// Resolves the pinned source checkouts listed in reference.lock.json.
//   REFERENCE_SOURCES_DIR=<dir>  use <dir>/<source id> when it exists and is at the pinned commit
//   otherwise                    shallow, blob-filtered fetch of the pinned commit into .cache/reference-sources/<id>
// Nothing here talks to production; it only reads public git repositories.
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

export const REPO_ROOT = resolve(new URL('../..', import.meta.url).pathname);
export const CACHE = join(REPO_ROOT, '.cache', 'reference-sources');

const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${r.stderr.trim()}`);
  return r.stdout.trim();
};
const head = (dir) => { try { return git(dir, 'rev-parse', 'HEAD'); } catch { return null; } };

export function resolveSource(id, src, { offline = false } = {}) {
  const envDir = process.env.REFERENCE_SOURCES_DIR;
  if (envDir && existsSync(join(envDir, id))) {
    const dir = join(envDir, id);
    const h = head(dir);
    if (h === src.commit) return dir;
    if (!offline) console.warn(`[reference] ${dir} is at ${h?.slice(0, 9)}, lock wants ${src.commit.slice(0, 9)}; fetching instead`);
  }
  const dir = join(CACHE, id);
  if (existsSync(join(dir, '.git')) && head(dir) === src.commit) return dir;
  if (offline) throw new Error(`source ${id} is not available offline at ${src.commit}`);
  mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, '.git'))) {
    git(dir, 'init', '-q');
    git(dir, 'remote', 'add', 'origin', `https://github.com/${src.repo}.git`);
  }
  if (src.sparse?.length) {
    git(dir, 'sparse-checkout', 'init', '--no-cone');
    git(dir, 'sparse-checkout', 'set', ...src.sparse);
  }
  git(dir, 'fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', src.commit);
  git(dir, 'checkout', '-q', '--detach', 'FETCH_HEAD');
  if (head(dir) !== src.commit) throw new Error(`fetched ${id} is not at ${src.commit}`);
  return dir;
}

export function resolveAll(lock, opts) {
  return Object.fromEntries(Object.entries(lock.sources).map(([id, s]) => [id, resolveSource(id, s, opts)]));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const lock = JSON.parse((await import('node:fs')).readFileSync(join(REPO_ROOT, 'reference.lock.json'), 'utf8'));
  const dirs = resolveAll(lock, {});
  for (const [id, d] of Object.entries(dirs)) console.log(id, d);
}
