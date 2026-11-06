#!/usr/bin/env node
/**
 * Writes the Hub data the docs build renders, from the Omega Hub registry (SPEC §14.4). The data directory
 * (src/data/omega-hub, or --out <dir>) is gitignored: it is written at build time and never committed.
 *
 *   OMEGA_HUB_REGISTRY=<url> node scripts/hub/fetch-registry.mjs   fetch the export and the entry reads into
 *                                                                 the data directory
 *   ... --production  (or OMEGA_HUB_PRODUCTION=1)                 the deploy: when OMEGA_HUB_REGISTRY is set it
 *                                                                 must be an https URL on a public host, the
 *                                                                 read must succeed, and the export must not be
 *                                                                 the fixture or link to a non-public host.
 *                                                                 Otherwise exit 1, and registry.json is
 *                                                                 removed so no older data can be built from.
 *                                                                 When it is not set, nothing is fetched, the
 *                                                                 old registry.json is removed and the command
 *                                                                 exits 0: the registry is Coming soon and /hub
 *                                                                 lists the omega repository entries only
 *   node scripts/hub/fetch-registry.mjs --fixture  (or OMEGA_HUB_FIXTURE=1)
 *                                                                 local builds: write the test fixture
 *                                                                 (scripts/hub/fixtures/registry-export.json),
 *                                                                 no network; every Hub page built from it
 *                                                                 says it shows sample data
 *   node scripts/hub/fetch-registry.mjs --check                   exit 1 when the data is older than the
 *                                                                 registry: its generatedAt is newer and
 *                                                                 its content differs
 *   node scripts/hub/fetch-registry.mjs --from-file <snapshot.json> [--out <dir>]
 *                                                                 the same files from a saved snapshot, no network.
 *                                                                 A snapshot marked `fixture: true` goes to
 *                                                                 src/data/omega-hub only through --fixture
 *   ... --save <snapshot.json>                                    also keep what was fetched, for --from-file
 *
 * `--registry <url>` overrides OMEGA_HUB_REGISTRY. Outside production, with no registry configured or none
 * answering, the data already there is kept, the command says so and exits 0: a local build never fails for
 * want of a registry. In production a registry that is set but not public, not answering or not shippable is a
 * failure, and so is --fixture or --from-file (a production build renders only a live read; src/lib/hub/data.ts
 * refuses anything else as well, see src/lib/hub/production.mjs). With no registry set at all, production
 * drops any older data and succeeds: the registry is Coming soon, and /hub lists the omega repository entries.
 * The data layout is documented in src/lib/hub/registry.mjs; the snapshot format in scripts/hub/lib/snapshot.mjs.
 */
import { existsSync, readFileSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportProblem, fixtureBuild, productionBuild, publicUrlProblem } from '../../src/lib/hub/production.mjs';
import { collect, fetchExport, registryBase } from './lib/client.mjs';
import { contentKey, writeData } from './lib/snapshot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEFAULT_OUT = path.join(ROOT, 'src', 'data', 'omega-hub');
export const FIXTURE = path.join(ROOT, 'scripts', 'hub', 'fixtures', 'registry-export.json');

/** True when `dir` is the default data directory (what the build reads), or inside it. */
const isDefaultData = (dir) => dir === DEFAULT_OUT || dir.startsWith(`${DEFAULT_OUT}${path.sep}`);

export function parseArgs(argv) {
  const args = { out: null, check: false, fromFile: null, save: null, registry: null, production: false, fixture: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = () => { const v = argv[++i]; if (!v || v.startsWith('--')) throw new Error(`${flag} needs a value`); return v; };
    if (flag === '--out') args.out = value();
    else if (flag === '--check') args.check = true;
    else if (flag === '--from-file') args.fromFile = value();
    else if (flag === '--save') args.save = value();
    else if (flag === '--registry') args.registry = value();
    else if (flag === '--production') args.production = true;
    else if (flag === '--fixture') args.fixture = true;
    else throw new Error(`unknown argument ${flag}`);
  }
  return args;
}

function describeLocal(out) {
  const file = path.join(out, 'registry.json');
  if (!existsSync(file)) return { doc: null, line: `no Hub data in ${out}: the registry is not connected, so /hub lists only the omega repository entries in src/data/hub-catalogue.json` };
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    return { doc, line: `${out} holds ${doc.entries?.length ?? 0} entries generated ${doc.generatedAt}` };
  } catch {
    return { doc: null, line: `${file} is not JSON` };
  }
}

/**
 * In production, a failed fetch (or no registry configured) also removes registry.json from the data directory:
 * without it the pages have no registry data, so neither an earlier read nor a snapshot written by hand can be
 * shipped by a build step that runs anyway; at most that step builds the Coming-soon state with the omega
 * repository entries (production.mjs). Only that one file is removed.
 */
async function dropRegistry(out) {
  const file = path.join(out, 'registry.json');
  if (!existsSync(file)) return '';
  await rm(file, { force: true });
  return `; removed ${file} so no older data is built`;
}

/** Returns the exit code; prints one line per outcome. */
export async function main(argv = process.argv.slice(2), { env = process.env, fetchImpl = fetch, log = console.log, error = console.error } = {}) {
  let args;
  try { args = parseArgs(argv); } catch (problem) { error(`fetch-registry: ${problem.message}`); return 2; }
  const out = path.resolve(args.out ?? DEFAULT_OUT);
  const production = args.production || productionBuild(env);
  const fixture = args.fixture || fixtureBuild(env);

  if (production && (fixture || args.fromFile)) {
    error(`fetch-registry: a production build (${args.production ? '--production' : 'OMEGA_HUB_PRODUCTION'}) renders only an export fetched from the registry; ${fixture ? 'the fixture (--fixture, OMEGA_HUB_FIXTURE)' : '--from-file'} is for local builds`);
    return 2;
  }
  if (fixture && (args.fromFile || args.check)) {
    error(`fetch-registry: --fixture (or OMEGA_HUB_FIXTURE) writes the test fixture; it does not combine with ${args.fromFile ? '--from-file' : '--check'}`);
    return 2;
  }

  if (fixture) {
    try {
      const snapshot = { ...JSON.parse(readFileSync(FIXTURE, 'utf8')), fixture: true };
      const wrote = await writeData(snapshot, out, { source: { kind: 'fixture' } });
      log(`fetch-registry: wrote the test fixture (${wrote.entries} entries, ${wrote.publishers} publishers) to ${out}; every Hub page built from it says it shows sample data and is kept out of search`);
      return 0;
    } catch (problem) { error(`fetch-registry: ${problem.message}`); return 1; }
  }

  if (args.fromFile) {
    let snapshot;
    try { snapshot = JSON.parse(readFileSync(args.fromFile, 'utf8')); } catch (problem) { error(`fetch-registry: cannot read ${args.fromFile}: ${problem.message}`); return 1; }
    if (snapshot?.fixture === true && isDefaultData(out)) {
      error(`fetch-registry: ${args.fromFile} is the test fixture (fixture: true); it goes to ${DEFAULT_OUT} only through --fixture (or OMEGA_HUB_FIXTURE=1), which labels every Hub page as sample data. Or pass --out <dir> outside it.`);
      return 2;
    }
    try {
      const wrote = await writeData(snapshot, out, { source: { kind: 'file' } });
      log(`fetch-registry: wrote ${wrote.entries} entries, ${wrote.publishers} publishers from ${args.fromFile} (generated ${wrote.generatedAt}${wrote.fixture ? ', test fixture' : ''}) to ${out}`);
      return 0;
    } catch (problem) { error(`fetch-registry: ${problem.message}`); return 1; }
  }

  const given = args.registry ?? env.OMEGA_HUB_REGISTRY;
  const base = registryBase(given);
  const local = describeLocal(out);
  if (production && !args.check && !String(given ?? '').trim()) {
    log(`fetch-registry: production: OMEGA_HUB_REGISTRY is not set, so the Omega Hub registry is Coming soon and /hub lists only the omega repository entries in src/data/hub-catalogue.json${await dropRegistry(out)}`);
    return 0;
  }
  if (production) {
    const problem = !String(given ?? '').trim() ? 'OMEGA_HUB_REGISTRY is not set'
      : !base ? `"${String(given).trim()}" is not an http(s) URL` : publicUrlProblem(base);
    if (problem) {
      const dropped = args.check ? '' : await dropRegistry(out);
      error(`fetch-registry: production: ${problem}. A production build needs OMEGA_HUB_REGISTRY (or --registry) set to the Omega Hub registry, an https URL on a public host${dropped}`);
      return 1;
    }
  }
  if (!base) {
    log(`fetch-registry: OMEGA_HUB_REGISTRY is not set; keeping what is there. ${local.line}`);
    return 0;
  }

  if (args.check) {
    let live;
    try { live = await fetchExport(base, { fetchImpl }); } catch (problem) {
      if (production) { error(`fetch-registry: production: the registry did not answer (${problem.message})`); return 1; }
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
    if (production) {
      error(`fetch-registry: production: the registry could not be read (${problem.message})${await dropRegistry(out)}`);
      return 1;
    }
    log(`fetch-registry: the registry could not be read (${problem.message}); keeping what is there. ${local.line}`);
    return 0;
  }
  if (production) {
    const problem = exportProblem(snapshot);
    if (problem) {
      error(`fetch-registry: production: ${base} answered with an export a production build cannot ship: ${problem}; nothing written${await dropRegistry(out)}`);
      return 1;
    }
  }
  if (args.save) await writeFile(args.save, `${JSON.stringify(snapshot, null, 2)}\n`);
  const wrote = await writeData(snapshot, out, { source: { kind: 'registry', url: base } });
  log(`fetch-registry: wrote ${wrote.entries} entries, ${wrote.publishers} publishers, ${wrote.avatars} avatars (generated ${wrote.generatedAt}) to ${out}${production ? ' (production)' : ''}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
