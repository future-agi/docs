/**
 * Reference data loader. Reads the shards that the extractors and the site ingest
 * write (schema: reference-model.schema.json, one shard per package) and builds
 * the in-memory model the renderer works from. Memoised per process, so
 * getStaticPaths and every page share one parse.
 *
 * Data directory, first match wins:
 *   1. REFERENCE_DATA_DIR (absolute or relative to cwd)
 *   2. src/data/reference            (the committed ingest output)
 *   3. src/lib/reference/__fixtures__/shards   (pages are then noindex)
 * Relative to cwd, never import.meta.url: Astro bundles this file into dist/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildModel } from './model.mjs';

export const LANGS = ['typescript', 'python', 'cli', 'rest', 'mcp'];
const FIXTURE_DIR = 'src/lib/reference/__fixtures__/shards';

function hasShards(dir) {
  return LANGS.some((l) => {
    try { return fs.readdirSync(path.join(dir, l)).some((f) => f.endsWith('.json')); } catch { return false; }
  });
}

export function resolveDataDir(env = process.env, cwd = process.cwd()) {
  if (env.REFERENCE_DATA_DIR) return { dir: path.resolve(cwd, env.REFERENCE_DATA_DIR), fixtures: false };
  const real = path.join(cwd, 'src/data/reference');
  if (hasShards(real)) return { dir: real, fixtures: false };
  return { dir: path.join(cwd, FIXTURE_DIR), fixtures: true };
}

export function readShards(dir) {
  const shards = [];
  for (const lang of LANGS) {
    let files = [];
    try { files = fs.readdirSync(path.join(dir, lang)).filter((f) => f.endsWith('.json')).sort(); } catch { continue; }
    for (const f of files) {
      const shard = JSON.parse(fs.readFileSync(path.join(dir, lang, f), 'utf8'));
      shards.push(shard);
    }
  }
  return shards;
}

const KEY = Symbol.for('futureagi.reference.model');

/** The model for this process (memoised on globalThis: the Astro build may load this file twice). */
export function getModel(opts = {}) {
  const g = globalThis;
  if (!opts.fresh && g[KEY]) return g[KEY];
  const { dir, fixtures } = opts.dir ? { dir: opts.dir, fixtures: !!opts.fixtures } : resolveDataDir();
  const model = buildModel(readShards(dir), { fixtures });
  if (!opts.fresh) g[KEY] = model;
  return model;
}
