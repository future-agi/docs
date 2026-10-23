// Migration aid (ruling 77): sentences the review rewrote to what the cited code proves. Each line of
// the rewrites file is  <page or *>|<old text as written>|<new text as written>|<file> <n> [<file> <n> ...]
// The old text is replaced on every API page that carries it, and the new sentence gets a review.txt
// block citing those lines. A rewrite whose old text is on no page is reported (already applied).
//   node apply-rewrites.mjs <worktree> <rewrites.txt> <review.txt> "<heading>"
import fs from 'node:fs';
import path from 'node:path';
const [WT, RW, REVIEW, HEAD] = process.argv.slice(2);
const { normaliseSentence } = await import(path.join(WT, 'src/lib/api/page-text.mjs'));
const dir = path.join(WT, 'src/pages/docs/api');
const pages = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.mdx')) pages.push(p); } };
walk(dir);
const have = new Set([...fs.readFileSync(REVIEW, 'utf8').matchAll(/^= (.*)$/gm)].map((m) => m[1]));
const out = [`\n# --- ${HEAD} ---`];
const pending = new Map();
for (const raw of fs.readFileSync(RW, 'utf8').split('\n')) {
  if (!raw.trim() || raw.startsWith('#')) continue;
  const [only, oldText, newText, cites] = raw.split('|');
  let n = 0;
  const hit = [];
  for (const p of pages) {
    if (only !== '*' && !p.endsWith(`/${only}`)) continue;
    const s = fs.readFileSync(p, 'utf8');
    if (!s.includes(oldText)) continue;
    hit.push(path.relative(dir, p));
    n += s.split(oldText).length - 1;
    fs.writeFileSync(p, s.split(oldText).join(newText));
  }
  if (!n) console.log(`not found (already applied?): ${oldText.slice(0, 70)}`);
  const key = normaliseSentence(newText);
  const parts = cites.trim().split(/\s+/);
  // Each cited line proves the new sentence on the pages it was rewritten on (line@page); a second
  // rewrite to the same words adds its own pages' lines to the same block.
  const lines = hit.flatMap((pg) => {
    const ls = [];
    for (let i = 0; i + 1 < parts.length; i += 2) ls.push(`line@${pg} ${parts[i].startsWith('futureagi/') || parts[i].startsWith('frontend/') ? parts[i] : `futureagi/${parts[i]}`} ${parts[i + 1]}`);
    return ls;
  });
  // Words already reviewed (here or in an earlier run): build-ledger merges blocks with the same
  // sentence, so a second block adds these pages' lines.
  if (pending.has(key)) { pending.get(key).push(`# rewritten from: ${normaliseSentence(oldText)}`, ...lines); continue; }
  if (have.has(key)) { pending.set(key, [`= ${key}`, `# rewritten from: ${normaliseSentence(oldText)}`, ...lines]); continue; }
  have.add(key);
  const block = [`= ${key}`, `# rewritten from: ${normaliseSentence(oldText)}`, ...lines];
  pending.set(key, block);
  console.log(`${n}x ${key.slice(0, 80)}`);
}
for (const b of pending.values()) out.push(...b);
fs.appendFileSync(REVIEW, out.join('\n') + '\n');
