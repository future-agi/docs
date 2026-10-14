#!/usr/bin/env node
/**
 * Writes the Hub data the docs build renders, from the Omega Hub registry (SPEC §14.4).
 *
 *   OMEGA_HUB_REGISTRY=<url> node scripts/hub/fetch-registry.mjs   fetch the export and the entry reads into
 *                                                                 src/data/omega-hub (or --out <dir>)
 *   node scripts/hub/fetch-registry.mjs --check                   exit 1 when the data is older than the
 *                                                                 registry: its generatedAt is newer and
 *                                                                 its content differs
 *   node scripts/hub/fetch-registry.mjs --from-file <snapshot.json> [--out <dir>]
 *                                                                 the same files from a saved snapshot, no network.
 *                                                                 A snapshot marked `fixture: true` (the test
 *                                                                 fixture) is refused for src/data/omega-hub,
 *                                                                 so fixture data is never committed as real
 *   ... --save <snapshot.json>                                    also keep what was fetched, for --from-file
 *
 * `--registry <url>` overrides OMEGA_HUB_REGISTRY. With no registry configured, or none answering, the data
 * already there is kept and the command says so and exits 0: it never fails a build. The data layout is
 * documented in src/lib/hub/registry.mjs; the snapshot format in scripts/hub/lib/snapshot.mjs.
 */
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect, fetchExport, registryBase } from './lib/client.mjs';
import { contentKey, writeData } from './lib/snapshot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEFAULT_OUT = path.join(ROOT, 'src', 'data', 'omega-hub');

/** True when `dir` is the committed data directory, or inside it. */
const isCommittedData = (dir) => dir === DEFAULT_OUT || dir.startsWith(`${DEFAULT_OUT}${path.sep}`);

export function parseArgs(argv) {
  const args = { out: null, check: false, fromFile: null, save: null, registry: null };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = () => { const v = argv[++i]; if (!v || v.startsWith('--')) throw new Error(`${flag} needs a value`); return v; };
    if (flag === '--out') args.out = value();
    else if (flag === '--check') args.check = true;
    else if (flag === '--from-file') args.fromFile = value();
    else if (flag === '--save') args.save = value();
    else if (flag === '--registry') args.registry = value();
    else throw new Error(`unknown argument ${flag}`);
  }
  return args;
}

function describeLocal(out) {
  const file = path.join(out, 'registry.json');
  if (!existsSync(file)) return { doc: null, line: `no Hub data in ${out}: the Hub pages will say the registry is not connected` };
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    return { doc, line: `${out} holds ${doc.entries?.length ?? 0} entries generated ${doc.generatedAt}` };
  } catch {
    return { doc: null, line: `${file} is not JSON` };
  }
}

/** Returns the exit code; prints one line per outcome. */
export async function main(argv = process.argv.slice(2), { env = process.env, fetchImpl = fetch, log = console.log, error = console.error } = {}) {
  let args;
  try { args = parseArgs(argv); } catch (problem) { error(`fetch-registry: ${problem.message}`); return 2; }
  const out = path.resolve(args.out ?? DEFAULT_OUT);

  if (args.fromFile) {
    let snapshot;
    try { snapshot = JSON.parse(readFileSync(args.fromFile, 'utf8')); } catch (problem) { error(`fetch-registry: cannot read ${args.fromFile}: ${problem.message}`); return 1; }
    if (snapshot?.fixture === true && isCommittedData(out)) {
      error(`fetch-registry: ${args.fromFile} is the test fixture (fixture: true); it never goes to ${DEFAULT_OUT}. Pass --out <dir> outside it.`);
      return 2;
    }
    try {
      const wrote = await writeData(snapshot, out);
      log(`fetch-registry: wrote ${wrote.entries} entries, ${wrote.publishers} publishers from ${args.fromFile} (generated ${wrote.generatedAt}${wrote.fixture ? ', test fixture' : ''}) to ${out}`);
      return 0;
    } catch (problem) { error(`fetch-registry: ${problem.message}`); return 1; }
  }

  const base = registryBase(args.registry ?? env.OMEGA_HUB_REGISTRY);
  const local = describeLocal(out);
  if (!base) {
    log(`fetch-registry: OMEGA_HUB_REGISTRY is not set; keeping what is there. ${local.line}`);
    return 0;
  }

  if (args.check) {
    let live;
    try { live = await fetchExport(base, { fetchImpl }); } catch (problem) {
      log(`fetch-registry: the registry did not answer (${problem.message}); nothing to compare. ${local.line}`);
      return 0;
    }
    if (!local.doc) { error(`fetch-registry: ${local.line}; the registry has ${live.entries?.length ?? 0} entries (generated ${live.generatedAt})`); return 1; }
    const older = String(live.generatedAt) > String(local.doc.generatedAt) && contentKey(live) !== contentKey(local.doc);
    if (older) { error(`fetch-registry: the data (generated ${local.doc.generatedAt}) is older than the registry (generated ${live.generatedAt}); run npm run fetch:hub`); return 1; }
    log(`fetch-registry: up to date with ${base} (${local.line})`);
    return 0;
  }

  let snapshot;
  try {
    log(`fetch-registry: reading ${base}`);
    snapshot = await collect(base, { fetchImpl, log });
  } catch (problem) {
    log(`fetch-registry: the registry could not be read (${problem.message}); keeping what is there. ${local.line}`);
    return 0;
  }
  if (args.save) await writeFile(args.save, `${JSON.stringify(snapshot, null, 2)}\n`);
  const wrote = await writeData(snapshot, out);
  log(`fetch-registry: wrote ${wrote.entries} entries, ${wrote.publishers} publishers, ${wrote.avatars} avatars (generated ${wrote.generatedAt}) to ${out}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
