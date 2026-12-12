/**
 * Reference data loader. Reads the shards that the extractors and the site ingest
 * write (schema: reference-model.schema.json, one shard per package) and builds
 * the in-memory model the renderer works from. Memoised per process, so
 * getStaticPaths and every page share one parse.
 *
 * Data directory, first match wins:
 *   1. REFERENCE_DATA_DIR (absolute or relative to cwd)
 *   2. src/data/reference            (the committed ingest output)
 * Missing ingest data fails closed. Test fixtures are never a site fallback:
 * noindex would still serve their package names, code, Markdown and search data.
 * Relative to cwd, never import.meta.url: Astro bundles this file into dist/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildModel } from './model.mjs';

export const LANGS = ['typescript', 'python', 'cli', 'rest', 'mcp'];

function hasShards(dir) {
  return LANGS.some((l) => {
    try { return fs.readdirSync(path.join(dir, l)).some((f) => f.endsWith('.json')); } catch { return false; }
  });
}

export function resolveDataDir(env = process.env, cwd = process.cwd()) {
  if (env.REFERENCE_DATA_DIR) return { dir: path.resolve(cwd, env.REFERENCE_DATA_DIR), fixtures: false };
  const real = path.join(cwd, 'src/data/reference');
  if (hasShards(real)) return { dir: real, fixtures: false };
  throw new Error('Reference ingest data is missing; test fixtures must not be served.');
}

/** The usages sidecar (usages.json, compact form) as Map(symbol id -> [{ url, title, type, how, evidence }]). */
export function readUsages(dir) {
  const HOW = ['import', 'mention', 'command'];
  const out = new Map();
  let json;
  try { json = JSON.parse(fs.readFileSync(path.join(dir, 'usages.json'), 'utf8')); } catch { return out; }
  for (const [id, list] of Object.entries(json.usages || {})) out.set(id, list.map(([p, h]) => { const [url, title, type, evidence] = json.pages[p]; return { url, title, type, how: HOW[h], evidence }; }));
  return out;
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
  const omegaIndex = path.join(dir, 'omega-index.json');
  const index = fs.existsSync(omegaIndex) ? JSON.parse(fs.readFileSync(omegaIndex, 'utf8')) : {};
  model.npmHeadingAliases = new Map((index.packages || []).map((row) => [row.id, row.headingAliases || {}]));
  model.npmImportNotices = new Map((index.packages || []).map((row) => [row.id, row.importNotices || {}]));
  model.usages = readUsages(dir);
  for (const e of model.packages.values()) e.usageScore += e.symbolIds.reduce((n, id) => n + (model.usages.has(id) ? 1 : 0), 0);
  if (!opts.fresh) g[KEY] = model;
  return model;
}
