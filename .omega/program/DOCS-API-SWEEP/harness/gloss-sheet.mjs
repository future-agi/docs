// Fix-round-2 aid: the review sheet for glosses whose words no naming line carries (ground-glosses.mjs
// residue). Per sentence: the words to ground, each location with its citations, the cited lines
// with one line of context at the ledger's commit, and the help_text/verbose_name/label lines of
// declarations of the field's name in the page app's models and serializers.
//   node gloss-sheet.mjs <worktree> <future-agi repo> <ground.json> <out.txt>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [WT, BACKEND, GROUND, OUT] = process.argv.slice(2);
const ledger = JSON.parse(fs.readFileSync(path.join(WT, 'docs-truth/sentences.json'), 'utf8'));
const views = JSON.parse(fs.readFileSync(path.join(WT, 'src/data/api/backend-views.json'), 'utf8')).pages;
const r = JSON.parse(fs.readFileSync(GROUND, 'utf8'));
const cache = new Map();
const lines = (f) => {
  if (!cache.has(f)) { try { cache.set(f, execFileSync('git', ['-C', BACKEND, 'show', `${ledger.commit}:${f}`], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n')); } catch { cache.set(f, null); } }
  return cache.get(f);
};
const help = (app, field) => {
  if (!/^\w+$/.test(field)) return [];
  let files;
  try { files = execFileSync('git', ['-C', BACKEND, 'grep', '-n', '-E', `^[[:space:]]+${field}[[:space:]]*(:[^=]+)?=[[:space:]]*(models|serializers)\\.`, ledger.commit, '--', `${app}/`], { encoding: 'utf8' }).split('\n').filter(Boolean); } catch { return []; }
  const out = [];
  for (const hit of files) {
    const [, f, n] = /^[^:]+:([^:]+):(\d+):/.exec(hit) || [];
    if (!f || /\/tests?\//.test(f)) continue;
    const ls = lines(f);
    for (let j = Number(n) - 1, depth = 0; j < Math.min(ls.length, Number(n) + 11); j++) {
      if (/\b(?:help_text|verbose_name|label)\s*=/.test(ls[j])) out.push(`${f.replace('futureagi/', '')}:${j + 1} ${ls[j].trim().slice(0, 140)}`);
      depth += (ls[j].match(/\(/g) || []).length - (ls[j].match(/\)/g) || []).length;
      if (depth <= 0) break;
    }
  }
  return out;
};
const by = new Map();
for (const x of r.residue) { if (!by.has(x.text)) by.set(x.text, []); by.get(x.text).push(x); }
const out = [];
let i = 0;
for (const [text, xs] of [...by].sort((a, b) => a[1][0].loc.localeCompare(b[1][0].loc))) {
  out.push(`R${String(i++).padStart(3, '0')} ${text}`, `   miss=${[...new Set(xs.flatMap((x) => x.missing))].join(',')}`);
  const seen = new Set();
  for (const x of xs) {
    out.push(`   @ ${x.loc}`);
    for (const c of x.cite) {
      const k = `${c.file}:${c.lines[0]}`;
      if (seen.has(k)) { out.push(`     = ${c.file.replace('futureagi/', '')}:${c.lines[0]}`); continue; }
      seen.add(k);
      const ls = lines(c.file) || [];
      out.push(`     ${c.file.replace('futureagi/', '')}:${c.lines[0]}`);
      for (let n = Math.max(1, c.lines[0] - 1); n <= Math.min(ls.length, c.lines[1] + 1); n++) out.push(`       ${n === c.lines[0] ? '>' : ' '}${String(n).padStart(5)} ${ls[n - 1].slice(0, 130)}`);
    }
    const view = views[`src/pages/docs/api/${x.loc.split('#')[0]}`];
    const app = String(view?.file || '').split('/').slice(0, 2).join('/');
    const leaf = x.loc.split('#')[1].split('.').pop();
    const h = app ? help(app, leaf).filter((l) => !seen.has(l)) : [];
    for (const l of h) { seen.add(l); out.push(`     help ${l}`); }
  }
}
fs.writeFileSync(OUT, `${out.join('\n')}\n`);
console.log(`${by.size} sentence(s) -> ${OUT}`);
