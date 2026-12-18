import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * Which `check:omega` mode the sync workflow runs.
 *
 * `staging`: the public Omega source at the locked commit still lacks the v1.0.1 documentation
 * fixes these pages were generated from, so CI applies the staging patch to its checkout first and
 * passes `--allow-lock-drift` (a patched checkout is dirty, so only the lock file's tree and
 * timestamp may differ; every generated page is still compared byte for byte).
 *
 * `strict`: everything else, including the day the lock moves. Strict mode applies no patch and
 * allows no drift, so the pages must equal what the locked public source generates.
 *
 * Staging mode applies only while all of these hold, and the guard leaves it by itself the moment
 * one stops holding, with no edit to the workflow:
 *   1. the staging patch and its manifest exist;
 *   2. `omega.lock.json` still names the commit the patch was written against (`baseCommit`);
 *   3. the patch applies cleanly to that checkout. A patch that already reverse-applies is
 *      upstream and is not applied again.
 */
export function decideCheckMode({ patchExists, lockCommit, baseCommit, applies, reverseApplies }) {
  if (!patchExists) return { mode: 'strict', reason: 'no staging patch is present' };
  if (!lockCommit || !baseCommit || lockCommit !== baseCommit) {
    return { mode: 'strict', reason: `omega.lock.json commit ${String(lockCommit).slice(0, 12)} is not the staging patch base ${String(baseCommit).slice(0, 12)}; the lock was bumped` };
  }
  if (applies) return { mode: 'staging', reason: `lock commit ${lockCommit.slice(0, 12)} lacks the staged docs fixes; applying the staging patch` };
  if (reverseApplies) return { mode: 'strict', reason: 'the staging patch is already part of the locked source' };
  return { mode: 'strict', reason: 'the staging patch no longer applies to the locked source' };
}

function git(cwd, args) {
  return spawnSync('git', args, { cwd, encoding: 'utf8' });
}

/** Reads the manifest, the lock and the Omega checkout, and returns { mode, reason, patch }. */
export function detectCheckMode(omegaDir, { root = ROOT } = {}) {
  const manifestPath = path.join(root, 'scripts/omega/fixtures/omega-v1.0.1-staging-docs.json');
  const lockPath = path.join(root, 'omega.lock.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
  const patch = manifest ? path.join(root, 'scripts/omega/fixtures', manifest.patch) : null;
  const patchExists = Boolean(patch && existsSync(patch));
  const lockCommit = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')).commit : undefined;
  let applies = false;
  let reverseApplies = false;
  if (patchExists) {
    applies = git(omegaDir, ['apply', '--check', patch]).status === 0;
    reverseApplies = !applies && git(omegaDir, ['apply', '--check', '--reverse', patch]).status === 0;
  }
  return { ...decideCheckMode({ patchExists, lockCommit, baseCommit: manifest?.baseCommit, applies, reverseApplies }), patch };
}
