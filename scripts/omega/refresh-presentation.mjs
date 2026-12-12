#!/usr/bin/env node
/** Refresh presentation on the pinned, site-composed pages without overwriting source edits or repinning. */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles } from './lib/output.mjs';
import { mapPackageNames, readWorkspaceDirs } from './lib/npm-names.mjs';
import { rewriteRepositoryLinks, publicRepositorySetting } from './lib/public-repository.mjs';
import { applySiteNotes } from './lib/site-notes.mjs';
import { restoreHubCapture } from './lib/hub-site.mjs';
import { omegaCommit } from './lib/omega-site.mjs';
import { createHeadingReader } from './lib/headings.mjs';

const [rootArg, omegaArg] = process.argv.slice(2);
if (!rootArg || !omegaArg) throw new Error('Usage: node refresh-presentation.mjs <docs root> <pinned Omega checkout>');
const root = path.resolve(rootArg);
const lock = JSON.parse(await readFile(path.join(root, 'omega.lock.json'), 'utf8'));
const source = omegaCommit(path.resolve(omegaArg));
if (source.dirty || source.commit !== lock.commit) throw new Error('Presentation refresh requires the clean pinned source checkout');
const pagesDir = path.join(root, 'src/pages/docs/omega');
const workspaceDirs = readWorkspaceDirs(path.resolve(omegaArg));
const setting = publicRepositorySetting();
const compileHeadings = await createHeadingReader();
const readHeadings = (text, slug) => compileHeadings(text.replace(/^---\n[\s\S]*?\n---\n/, ''), slug).catch((error) => { throw new Error(`${slug}: ${error.message}`); });
const files = await listFiles(pagesDir);
const staged = new Map();
const anchors = new Map();
const stats = { siteNotes: { applied: [], missing: [] } };
for (const file of files.filter((file) => file.endsWith('.mdx'))) {
  const old = await readFile(path.join(pagesDir, file), 'utf8');
  const input = file === 'how-to/tools/use-the-omega-hub.mdx'
    ? restoreHubCapture(old, await readFile(path.join(omegaArg, 'docs/public-docs/how-to/tools/use-the-omega-hub.md'), 'utf8')) : old;
  let text = mapPackageNames(input, { workspaceDirs });
  text = text.replace(/\bVerified by:/g, 'Source test:');
  text = rewriteRepositoryLinks(text, setting);
  const slug = file.slice(0, -4);
  if (['deploy/index', 'integrations/index', 'how-to/tools/use-the-omega-hub'].includes(slug)) {
    // Apply notes to the body, keeping the generated footer and frontmatter in place.
    const footer = text.lastIndexOf('\n---\n\n*Generated from ');
    if (footer < 0) throw new Error(`No generated footer on ${file}`);
    text = applySiteNotes(slug, text.slice(0, footer), stats, { workspaceDirs }) + '\n' + text.slice(footer);
  }
  const headingText = (value) => (value.match(/^#{1,6} .+$/gm) ?? []).join('\n');
  const after = await readHeadings(text, slug);
  const before = headingText(old) === headingText(text) ? after : await readHeadings(old, slug);
  const map = new Map();
  // New notice headings are appended; other headings retain their order.
  for (let i = 0; i < before.length; i++) if (after[i] && before[i].slug !== after[i].slug) map.set(before[i].slug, after[i].slug);
  const route = '/docs/omega/' + slug.replace(/\/index$/, '');
  anchors.set(route, map);
  staged.set(file, { old, text });
}
if (stats.siteNotes.missing.length) throw new Error('Unmatched site notes: ' + stats.siteNotes.missing.join(', '));
const changed = [];
let rewrittenAnchors = 0;
for (const [file, value] of staged) {
  const text = value.text.replace(/(\/docs\/omega\/[A-Za-z0-9_./-]+)#([^\s)"'<>`]+)/g, (whole, route, anchor) => {
    const next = anchors.get(route)?.get(anchor);
    if (!next) return whole;
    rewrittenAnchors++;
    return route + '#' + next;
  });
  if (text !== value.text) await readHeadings(text, file);
  if (text !== value.old) changed.push(file);
  value.text = text;
}
const navFile = path.join(root, 'src/lib/omega-navigation.ts');
const oldNav = await readFile(navFile, 'utf8');
const nav = rewriteRepositoryLinks(mapPackageNames(oldNav, { workspaceDirs, context: 'sidebar' }), setting);
// Validation completes before any generated file is changed. omega.lock.json is never written.
for (const [file, { old, text }] of staged) if (old !== text) await writeFile(path.join(pagesDir, file), text);
if (nav !== oldNav) await writeFile(navFile, nav);
console.log(JSON.stringify({ script: fileURLToPath(import.meta.url), pages: staged.size, changed, sidebarChanged: nav !== oldNav, rewrittenAnchors, siteNotes: stats.siteNotes, pinUnchanged: true }));
