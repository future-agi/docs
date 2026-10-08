#!/usr/bin/env node
/**
 * Omega Hub sync: brings the Hub entries of an Omega checkout into the site as data.
 *
 *   npm run sync:hub -- --omega <omega checkout> [--hub-dir <folder of entries>]... [--commit <sha>]
 *   npm run check:hub -- --omega <omega checkout> ...      exit 1 if the generated files are out of date
 *   npm run check:hub -- --pinned                          CI: compare only when the committed data came from the commit in omega.lock.json (OMEGA_REPO is the checkout)
 *
 * Owns src/data/omega-hub/** and public/omega-hub/** (never edit by hand). `--hub-dir` may be repeated and
 * adds a folder of entries from outside the checkout's `hub/` (such as another lane's worktree); it reads
 * whatever is present and skips a folder that does not exist. `--commit` defaults to the checkout's HEAD.
 * `--out-dir` writes into another checkout of this site.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHubOutput, HUB_CAST_DIR, HUB_DATA_DIR } from './lib/hub.mjs';
import { applyOutput, compareOutput, writeStaged } from './lib/output.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OWNED = [
  { path: HUB_DATA_DIR, directory: true },
  { path: HUB_CAST_DIR, directory: true }
];

function parseArgs(argv) {
  const args = { check: false, extraDirs: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = () => {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) throw new Error(`${flag} needs a value`);
      i += 1;
      return next;
    };
    if (flag === '--omega') args.omega = value();
    else if (flag === '--hub-dir') args.extraDirs.push(value());
    else if (flag === '--commit') args.commit = value();
    else if (flag === '--out-dir') args.outDir = value();
    else if (flag === '--check') args.check = true;
    else if (flag === '--pinned') args.pinned = true;
    else throw new Error(`unknown option ${flag}`);
  }
  return args;
}

export async function main(argv) {
  const args = parseArgs(argv);
  const omega = path.resolve(args.omega ?? process.env.OMEGA_REPO ?? '');
  if (!args.omega && !process.env.OMEGA_REPO) throw new Error('pass --omega <checkout> or set OMEGA_REPO');
  if (args.pinned) {
    const lock = JSON.parse(readFileSync(path.join(ROOT, 'omega.lock.json'), 'utf8')).commit;
    const committed = JSON.parse(readFileSync(path.join(path.resolve(args.outDir ?? ROOT), 'src', 'data', 'omega-hub', 'catalog.json'), 'utf8')).commit;
    if (committed !== lock) {
      console.log(`hub: pin check skipped: the committed Hub data is from ${String(committed).slice(0, 12)}, omega.lock.json pins ${lock.slice(0, 12)}. It starts checking when the lock is bumped to a commit that carries those entries and the data is re-synced.`);
      return 0;
    }
    const head = execFileSync('git', ['-C', omega, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    if (head !== lock) throw new Error(`the Omega checkout is at ${head.slice(0, 12)}, not the locked ${lock.slice(0, 12)}`);
  }
  const commit = args.commit ?? execFileSync('git', ['-C', omega, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const out = path.resolve(args.outDir ?? ROOT);
  const { files, catalog } = await buildHubOutput({ omega, commit, extraDirs: args.extraDirs });
  const stage = await mkdtemp(path.join(tmpdir(), 'hub-sync-'));
  try {
    for (const [relative, content] of files) await writeStaged(stage, relative, content);
    const diff = await compareOutput(stage, out, OWNED, null);
    const count = diff.added.length + diff.changed.length + diff.removed.length;
    console.log(`hub: ${catalog.entries.length} entries from ${omega} @ ${commit.slice(0, 12)}: ${diff.added.length} added, ${diff.changed.length} changed, ${diff.removed.length} removed`);
    if (args.check) {
      if (count > 0) {
        console.error('hub: check failed: run `npm run sync:hub -- --omega <checkout>`');
        return 1;
      }
      console.log('hub: check passed');
      return 0;
    }
    if (count > 0) await applyOutput(stage, out, diff, OWNED);
    return 0;
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => { console.error(`hub sync failed: ${error.message}`); process.exit(2); });
}
