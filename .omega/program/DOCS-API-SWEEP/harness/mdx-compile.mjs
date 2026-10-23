// Compiles each listed MDX page with @mdx-js/mdx (the parser Astro's MDX integration uses): a syntax
// check of the pages this round changed, run where no build can run.
import fs from 'node:fs';
import path from 'node:path';
const [WT, LIST] = process.argv.slice(2);
const { compile } = await import(path.join(WT, 'node_modules/@mdx-js/mdx/index.js'));
let ok = 0; const bad = [];
for (const rel of fs.readFileSync(LIST, 'utf8').split('\n').filter(Boolean)) {
  const src = fs.readFileSync(path.join(WT, rel), 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');
  try { await compile(src, { jsx: true }); ok++; } catch (e) { bad.push(`${rel}: ${String(e.message).slice(0, 160)}`); }
}
console.log(`compiled ${ok}, failed ${bad.length}`); for (const b of bad) console.log(b);
process.exit(bad.length ? 1 : 0);
