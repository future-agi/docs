#!/usr/bin/env node
/**
 * frontmatter-check.mjs: every page's frontmatter parses the way the build parses it
 * (src/lib/api/page-frontmatter.mjs buildFrontmatter: @astrojs/markdown-remark parseFrontmatter, the
 * js-yaml call @astrojs/mdx makes). One page that does not parse stops the whole-site build, and the
 * other local checks do not parse frontmatter, so this is the local stand-in for that part of the
 * build: seconds over every .md and .mdx file under src/pages, with no build.
 *
 *   node scripts/tools/frontmatter-check.mjs [file ...]
 *
 * With files, only those are read. Exit 0 when every block parses, 1 naming each file:line:column
 * that does not, 2 when there is nothing to read.
 *
 * Launch review (DOCS-API-SWEEP cloud gates at 54fe054a74, 2026-10-24, finding 2): a description with
 * raw inner double quotes passed every local check and stopped the cloud build.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildFrontmatter } from '../../src/lib/api/page-frontmatter.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const PAGES_DIR = 'src/pages';

/** Every .md and .mdx file under `dir` (relative to `root`), sorted. */
export function pageFiles(root = REPO, dir = PAGES_DIR) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.mdx?$/.test(e.name)) out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  walk(path.join(root, dir));
  return out.sort();
}

/** The problems of the files `rels` (relative to `root`): ["file:line:column: reason"]. */
export function frontmatterErrors(rels, root = REPO) {
  const out = [];
  for (const rel of rels) {
    const r = buildFrontmatter(fs.readFileSync(path.join(root, rel), 'utf8'));
    if (r.error) out.push(`${rel}:${r.error.line}:${r.error.column}: ${r.error.reason}`);
  }
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const rels = args.length ? args.map((a) => path.relative(REPO, path.resolve(a)).split(path.sep).join('/')) : pageFiles();
  if (!rels.length) { console.error('frontmatter-check: no .md or .mdx files to read'); process.exit(2); }
  const bad = frontmatterErrors(rels);
  for (const b of bad) console.error(`frontmatter: ${b}`);
  console.log(bad.length
    ? `${bad.length} of ${rels.length} file(s) have frontmatter the build cannot parse`
    : `ok: the frontmatter of ${rels.length} file(s) parses as the build parses it`);
  process.exit(bad.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
