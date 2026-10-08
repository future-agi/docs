/**
 * Omega Hub sync: turns the entries of an Omega checkout into site data.
 *
 * Reads the catalog with `buildCatalog` from `<omega>/packages/hub/src/index.mjs` (plain ESM, so no Omega
 * build is needed) and returns the files to write:
 *   src/data/omega-hub/catalog.json        the catalog (omega-hub-catalog/v1)
 *   src/data/omega-hub/entries/<id>.json   one bundle per entry: manifest, README, file contents, cast
 *   public/omega-hub/casts/<id>.cast       the recorded run the detail page replays
 *
 * Pure of the clock and of git history: the same files and commit give the same bytes.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const HUB_DATA_DIR = 'src/data/omega-hub';
export const HUB_CAST_DIR = 'public/omega-hub/casts';
export const REPO = 'future-agi/omega';
export const FILE_CAP = 64 * 1024;

const posix = (p) => p.split(path.sep).join('/');

/** Rewrite a README's relative links to GitHub URLs at `commit`, leaving fenced code alone. */
export function rewriteReadmeLinks(markdown, { repo = REPO, commit, entryPath }) {
  const blob = `https://github.com/${repo}/blob/${commit}`;
  const raw = `https://raw.githubusercontent.com/${repo}/${commit}`;
  const resolve = (target) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(target)) return null;
    const clean = path.posix.normalize(path.posix.join(entryPath, target.startsWith('/') ? target.slice(1) : target));
    return clean.startsWith('..') ? null : clean;
  };
  let fenced = false;
  return markdown
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      if (fenced) return line;
      return line.replace(/(!?)\[([^\]]*)\]\(([^)\s]+)((?:\s+"[^"]*")?)\)/g, (whole, bang, text, target, title) => {
        const [file, hash = ''] = target.split(/(?=#)/);
        const resolved = file ? resolve(file) : null;
        if (!resolved) return whole;
        const base = bang ? raw : blob;
        return `${bang}[${text}](${base}/${resolved}${hash}${title})`;
      });
    })
    .join('\n');
}

/** Merge catalogs built from several roots: one entry per id (the same id with the same files in two checkouts counts once; with different files it is an error), remixes recomputed. */
export function mergeCatalogs(parts, { commit, repo = REPO }) {
  const seen = new Map();
  for (const part of parts) {
    for (const entry of part.entries) {
      const earlier = seen.get(entry.id);
      if (earlier && earlier.digest !== entry.digest) throw new Error(`hub entry "${entry.id}" exists in two places with different files`);
      if (!earlier) seen.set(entry.id, entry);
    }
  }
  const entries = [...seen.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const entry of entries) entry.remixes = entries.filter((other) => other.remix_of === entry.id).map((other) => other.id).sort();
  return { schema: 'omega-hub-catalog/v1', repo, commit, entries };
}

function bundleFor(entry, { root, commit, repo }) {
  const entryDir = path.join(root, entry.path);
  const filesRoot = path.join(root, entry.filesRoot);
  const manifest = JSON.parse(readFileSync(path.join(entryDir, 'omega.hub.json'), 'utf8'));
  const readmePath = path.join(entryDir, 'README.md');
  const readme = existsSync(readmePath)
    ? rewriteReadmeLinks(readFileSync(readmePath, 'utf8'), { repo, commit, entryPath: posix(entry.path) })
    : '';
  const files = entry.files.map((file) => {
    if (file.lang === 'image' || file.lines === 0) return { path: file.path, lang: file.lang, bytes: file.bytes, lines: file.lines, content: null, truncated: false };
    const text = readFileSync(path.join(filesRoot, file.path), 'utf8');
    const truncated = Buffer.byteLength(text) > FILE_CAP;
    return { path: file.path, lang: file.lang, bytes: file.bytes, lines: file.lines, content: truncated ? text.slice(0, FILE_CAP) : text, truncated };
  });
  return {
    schema: 'omega-hub-entry/v1',
    manifest,
    readme,
    files,
    cast: entry.cast ? `/omega-hub/casts/${entry.id}.cast` : null,
    codeUrl: `https://github.com/${repo}/tree/${commit}/${posix(entry.filesRoot)}`
  };
}

/**
 * Build the hub output.
 * @param {{ omega: string, commit: string, extraDirs?: string[] }} options `extraDirs` are folders of
 *   entries outside the checkout's `hub/` (for example a seed lane's worktree); each is read as `<parent>/<name>`.
 * @returns {Promise<{ files: Map<string, string>, catalog: object }>}
 */
export async function buildHubOutput({ omega, commit, extraDirs = [] }) {
  const modulePath = path.join(omega, 'packages', 'hub', 'src', 'index.mjs');
  if (!existsSync(modulePath)) throw new Error(`${omega} has no packages/hub (is this an Omega checkout with the Hub?)`);
  const { buildCatalog } = await import(pathToFileURL(modulePath).href);
  const roots = [];
  if (existsSync(path.join(omega, 'hub'))) roots.push({ root: omega, hubDir: 'hub' });
  for (const dir of extraDirs) {
    const abs = path.resolve(dir);
    if (existsSync(abs)) roots.push({ root: path.dirname(abs), hubDir: path.basename(abs) });
  }
  const built = [];
  for (const { root, hubDir } of roots) {
    const catalog = buildCatalog(root, { commit, hubDir });
    built.push({ root, catalog });
  }
  const catalog = mergeCatalogs(built.map((item) => item.catalog), { commit });
  const files = new Map();
  for (const entry of catalog.entries) {
    const owner = built.find((item) => item.catalog.entries.some((candidate) => candidate.id === entry.id));
    const bundle = bundleFor(entry, { root: owner.root, commit, repo: REPO });
    files.set(`${HUB_DATA_DIR}/entries/${entry.id}.json`, `${JSON.stringify(bundle, null, 2)}\n`);
    if (entry.cast) files.set(`${HUB_CAST_DIR}/${entry.id}.cast`, readFileSync(path.join(owner.root, entry.cast.path), 'utf8'));
  }
  files.set(`${HUB_DATA_DIR}/catalog.json`, `${JSON.stringify(catalog, null, 2)}\n`);
  return { files, catalog };
}
