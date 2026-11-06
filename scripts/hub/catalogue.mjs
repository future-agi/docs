#!/usr/bin/env node
/**
 * Writes src/data/hub-catalogue.json: the entries in the omega repository's hub/ folder at one commit, so
 * /hub lists them in every build, with or without Omega Hub registry data (OMEGA_HUB_REGISTRY). The file is
 * checked in; regenerate it when the omega commit the docs follow changes.
 *
 *   node scripts/hub/catalogue.mjs --omega <dir> --commit <sha>           write src/data/hub-catalogue.json
 *   node scripts/hub/catalogue.mjs --omega <dir> --commit <sha> --check   exit 1 when the checked-in file differs
 *   ... --out <file>                                                       write (or check) another file
 *
 * <dir> holds hub/: an omega checkout at <sha>, or a copy of its hub/ folder inside a directory. <sha> is the
 * full 40-character commit; every row links to its source at that commit, as the generated Omega pages do.
 *
 * Each row carries only what the entry's own manifest (hub/<id>/omega.hub.json) says: id, kind, title,
 * tagline, tags and cover, plus its path and source link. Nothing else in the folder is read. Folders starting
 * with "_" or "." are not entries (hub/README.md); any other folder without a usable manifest fails the run,
 * so an entry is never dropped without a word.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEFAULT_OUT = path.join(ROOT, 'src', 'data', 'hub-catalogue.json');
export const SCHEMA = 'docs-hub-catalogue/v1';
export const REPO = 'future-agi/omega';
const COMMIT = /^[0-9a-f]{40}$/;
const ID = /^[a-z][a-z0-9-]{1,39}$/;
const COLORS = ['red', 'yellow', 'green', 'blue', 'indigo', 'purple', 'pink', 'gray'];

/** The source of `rel` (a path inside the repository) at `commit`, in the form the generated Omega pages use. */
export const sourceUrl = (commit, rel) => `https://github.com/${REPO}/tree/${commit}/${rel}`;

const oneLine = (value) => typeof value === 'string' && value.trim() !== '' && !/[\r\n]/.test(value);

/** One catalogue row from a manifest; throws with the folder name when the manifest cannot give one. */
export function rowOf(id, manifest, commit) {
  const problem = (what) => new Error(`hub/${id}/omega.hub.json: ${what}`);
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw problem('not a JSON object');
  if (manifest.id !== id) throw problem(`id is ${JSON.stringify(manifest.id)}, not the folder name "${id}"`);
  for (const field of ['kind', 'title', 'tagline']) if (!oneLine(manifest[field])) throw problem(`${field} is not a one-line string`);
  const tags = manifest.tags ?? [];
  if (!Array.isArray(tags) || !tags.every(oneLine)) throw problem('tags is not a list of one-line strings');
  const cover = manifest.cover && typeof manifest.cover === 'object' ? manifest.cover : null;
  return {
    id,
    kind: manifest.kind,
    title: manifest.title,
    tagline: manifest.tagline,
    tags,
    cover: cover && oneLine(cover.emoji) ? { emoji: cover.emoji, from: COLORS.includes(cover.from) ? cover.from : 'gray', to: COLORS.includes(cover.to) ? cover.to : 'gray' } : null,
    source: `hub/${id}`,
    url: sourceUrl(commit, `hub/${id}`)
  };
}

/** The catalogue of `<omegaDir>/hub` at `commit`: entries sorted by id. */
export function buildCatalogue(omegaDir, commit) {
  if (!COMMIT.test(String(commit ?? ''))) throw new Error(`--commit must be a full 40-character commit id, not ${JSON.stringify(commit ?? null)}`);
  const hubDir = path.join(omegaDir, 'hub');
  if (!existsSync(hubDir)) throw new Error(`no hub/ folder in ${omegaDir}`);
  const entries = [];
  for (const item of readdirSync(hubDir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (!item.isDirectory() || item.name.startsWith('_') || item.name.startsWith('.')) continue;
    if (!ID.test(item.name)) throw new Error(`hub/${item.name}: not an entry id (lowercase letters, digits and dashes)`);
    const file = path.join(hubDir, item.name, 'omega.hub.json');
    if (!existsSync(file)) throw new Error(`hub/${item.name}: no omega.hub.json`);
    let manifest;
    try { manifest = JSON.parse(readFileSync(file, 'utf8')); } catch (error) { throw new Error(`hub/${item.name}/omega.hub.json: not JSON (${error.message})`); }
    entries.push(rowOf(item.name, manifest, commit));
  }
  if (entries.length === 0) throw new Error(`no entries in ${hubDir}`);
  return { schema: SCHEMA, repo: REPO, commit, path: 'hub', url: sourceUrl(commit, 'hub'), entries };
}

export const serialize = (catalogue) => `${JSON.stringify(catalogue, null, 2)}\n`;

export function parseArgs(argv) {
  const args = { omega: null, commit: null, out: null, check: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = () => { const v = argv[++i]; if (!v || v.startsWith('--')) throw new Error(`${flag} needs a value`); return v; };
    if (flag === '--omega') args.omega = value();
    else if (flag === '--commit') args.commit = value();
    else if (flag === '--out') args.out = value();
    else if (flag === '--check') args.check = true;
    else throw new Error(`unknown argument ${flag}`);
  }
  if (!args.omega || !args.commit) throw new Error('--omega <dir> and --commit <sha> are both required');
  return args;
}

/** Returns the exit code; prints one line per outcome. */
export async function main(argv = process.argv.slice(2), { log = console.log, error = console.error } = {}) {
  let args;
  try { args = parseArgs(argv); } catch (problem) { error(`hub catalogue: ${problem.message}`); return 2; }
  const out = path.resolve(args.out ?? DEFAULT_OUT);
  let text;
  try { text = serialize(buildCatalogue(path.resolve(args.omega), args.commit)); } catch (problem) { error(`hub catalogue: ${problem.message}`); return 1; }
  const count = JSON.parse(text).entries.length;
  if (args.check) {
    const current = existsSync(out) ? readFileSync(out, 'utf8') : null;
    if (current === text) { log(`hub catalogue: ${path.relative(ROOT, out)} matches hub/ at ${args.commit} (${count} entries)`); return 0; }
    error(`hub catalogue: ${path.relative(ROOT, out)} ${current === null ? 'is missing' : 'differs from'} hub/ at ${args.commit}; run without --check to rewrite it`);
    return 1;
  }
  await writeFile(out, text);
  log(`hub catalogue: wrote ${count} entries from hub/ at ${args.commit} to ${path.relative(ROOT, out)}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
