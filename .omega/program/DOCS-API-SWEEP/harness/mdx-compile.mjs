// Compiles each listed MDX page with @mdx-js/mdx (the parser Astro's MDX integration uses): a syntax
// check of the pages this round changed, run where no build can run. The frontmatter is parsed first
// the way the build parses it (src/lib/api/page-frontmatter.mjs buildFrontmatter, js-yaml); before
// the 2026-10-24 cloud gates (finding 2) it was stripped unread, so a description the build could not
// parse (clone-dataset.mdx at 54fe054a74) compiled here.
import fs from 'node:fs';
import path from 'node:path';
const [WT, LIST] = process.argv.slice(2);
const { compile } = await import(path.join(WT, 'node_modules/@mdx-js/mdx/index.js'));
const { buildFrontmatter } = await import(path.join(WT, 'src/lib/api/page-frontmatter.mjs'));
let ok = 0; const bad = [];
for (const rel of fs.readFileSync(LIST, 'utf8').split('\n').filter(Boolean)) {
  const text = fs.readFileSync(path.join(WT, rel), 'utf8');
  const fm = buildFrontmatter(text);
  if (fm.error) { bad.push(`${rel}:${fm.error.line}:${fm.error.column}: frontmatter: ${fm.error.reason}`); continue; }
  const src = text.replace(/^---\n[\s\S]*?\n---\n/, '');
  try { await compile(src, { jsx: true }); ok++; } catch (e) { bad.push(`${rel}: ${String(e.message).slice(0, 160)}`); }
}
console.log(`compiled ${ok} (frontmatter parsed first), failed ${bad.length}`); for (const b of bad) console.log(b);
process.exit(bad.length ? 1 : 0);
