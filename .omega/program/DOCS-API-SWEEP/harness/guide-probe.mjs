// Sample B: every K-th sentence (4+ words) of guide pages in directories sample A did not use,
// printed with the detector's verdict, for hand labelling (UI sentence or not).
import fs from 'node:fs';
import path from 'node:path';
const [WT, K, ...dirs] = process.argv.slice(2);
const { visibleLines, normaliseSentence, uiWordOf } = await import(path.join(WT, 'src/lib/api/ui-claims.mjs'));
function splitSentences(line) {
  const spans = [];
  const masked = line.replace(/`[^`]*`|\(https?:[^)]*\)/g, (m) => `\u0000${spans.push(m) - 1}\u0000`);
  return masked.split(/(?<=[.;!?])\s+(?=[A-Z`(\u0000])|\s+[—]\s+/)
    .map((s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => spans[Number(i)]))
    .map(normaliseSentence).filter(Boolean);
}
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.mdx?$/.test(e.name)) files.push(f); } };
for (const d of dirs) walk(path.join(WT, 'src/pages/docs', d));
const all = [];
for (const f of files.sort()) for (const { line, text } of visibleLines(fs.readFileSync(f, 'utf8'))) for (const s of splitSentences(text)) {
  if (s.split(/\s+/).length < 4 || /^\|?\s*-{3}/.test(s)) continue;
  all.push({ at: `${path.relative(path.join(WT, 'src/pages/docs'), f)}:${line}`, s });
}
let n = 0;
for (let i = 3; i < all.length; i += Number(K)) {
  const w = uiWordOf(all[i].s.replace(/`[^`]*`/g, ' '));
  console.log(`${String(++n).padStart(3)} ${w ? `[${w}]` : '[-]'} ${all[i].at}: ${all[i].s.slice(0, 200)}`);
}
console.error(JSON.stringify({ files: files.length, sentences: all.length, sampled: n }));
