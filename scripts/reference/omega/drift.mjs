// The Omega side of the committed reference data: which shards came from
// future-agi/omega, the index that lists them, and the drift check that keeps
// them on the same Omega commit as the docs pages (DESIGN section 3.1: "Same
// commit as the docs"; omega.lock.json is the only Omega pin).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { sha256 } from '../lib/model.mjs';

export const OMEGA_REPO = 'future-agi/omega';
/** Written by `sync.mjs --omega` next to platform-index.json; lists the Omega shards and their commit. */
export const OMEGA_INDEX = 'omega-index.json';

export const isOmegaShard = (sh) => sh?.source?.repo === OMEGA_REPO;
export const short = (commit) => String(commit ?? '?').slice(0, 9);
const rel = (dataDir, p) => relative(dataDir, p).split(sep).join('/');

/** Every committed shard file that came from Omega: [{ file, text, shard }] (file relative to dataDir, '/'-separated). */
export function readOmegaShards(dataDir) {
  const out = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const e of readdirSync(dir).sort()) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!e.endsWith('.json') || dir === dataDir) continue; // index files sit at the top level
      const text = readFileSync(p, 'utf8');
      let shard;
      try { shard = JSON.parse(text); } catch { continue; } // invalid JSON is reported by quickCheck
      if (isOmegaShard(shard)) out.push({ file: rel(dataDir, p), text, shard });
    }
  };
  walk(dataDir);
  return out;
}

export function readOmegaIndex(dataDir) {
  const p = join(dataDir, OMEGA_INDEX);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
}

const fixHint = 'check Omega out at the commit you want, then run `npm run sync:omega -- --omega <checkout>` and `npm run sync:reference -- --omega <checkout>` on that same checkout';

/**
 * Problems with the committed Omega shards, as strings ([] when consistent or when there are none).
 * `omegaLock` is the parsed omega.lock.json, or null when the file does not exist.
 */
export function omegaDrift({ dataDir, omegaLock }) {
  const shards = readOmegaShards(dataDir);
  const index = readOmegaIndex(dataDir);
  if (!shards.length && !index) return [];
  const problems = [];
  if (!index) problems.push(`omega: ${shards.length} Omega shard(s) but no ${OMEGA_INDEX}: run npm run sync:reference -- --omega <checkout>`);
  else {
    const byFile = new Map(shards.map((s) => [s.file, s]));
    for (const e of index.packages ?? []) {
      const s = byFile.get(e.file);
      if (!s) problems.push(`omega: ${OMEGA_INDEX} lists ${e.file}, which is not an Omega shard on disk`);
      else if (sha256(s.text) !== e.sha256) problems.push(`omega: ${e.file} differs from its sha256 in ${OMEGA_INDEX} (generated files are never edited by hand)`);
    }
    const listed = new Set((index.packages ?? []).map((e) => e.file));
    for (const s of shards) if (!listed.has(s.file)) problems.push(`omega: ${s.file} is an Omega shard that ${OMEGA_INDEX} does not list`);
    if (index.dirty) problems.push(`omega: the shards were extracted from a checkout with uncommitted changes, so commit ${short(index.commit)} does not describe them`);
  }
  if (!omegaLock) {
    problems.push('omega: there are Omega shards but no omega.lock.json, so nothing says which Omega commit the docs pages come from');
    return problems;
  }
  const want = omegaLock.commit;
  const off = shards.filter((s) => s.shard.source.commit !== want);
  if (off.length) {
    const byCommit = new Map();
    for (const s of off) byCommit.set(s.shard.source.commit, (byCommit.get(s.shard.source.commit) ?? 0) + 1);
    const from = [...byCommit].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${n} from ${short(c)}`).join(', ');
    problems.push(`omega drift: ${off.length} of ${shards.length} Omega shard(s) were extracted from another commit than omega.lock.json pins (${short(want)}): ${from}. The Omega docs pages and the reference must come from one commit: ${fixHint}`);
  }
  return problems;
}
