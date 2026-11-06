// Fix-round-2 aid: apply the review of gloss-sheet.mjs. One line per sheet id (R000 ...), or per
// location (R000@2 ..., the 2nd location of that id):
//   R000 W <new text> [| file:line ...]   rewrite to naming words (basis gloss), citing those lines too
//   R000 K file:line ...                  keep the words, cite lines that carry them (basis gloss)
//   R000 V [<new text>] | file:line ...   the code was read: basis reviewed, citing the code that does it
//   R000 D                                remove the sentence from the page
// file is relative to futureagi/ (or starts with futureagi/ or frontend/). The page text at the
// location's slot is rewritten in place; the ledger entry moves with it.
//   node apply-gloss-sheet.mjs <worktree> <future-agi repo> <sheet.txt> <decisions.txt>
// The ids and locations are read from the sheet as gloss-sheet.mjs wrote it, so they stay fixed.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [WT, BACKEND, SHEET, DEC] = process.argv.slice(2);
const { normaliseSentence, sentenceHash } = await import(path.join(WT, 'src/lib/api/page-text.mjs'));
const { pageSentences } = await import(path.join(WT, 'src/lib/api/page-sentences.mjs'));
const { LEDGER_FILE, formatLedger } = await import(path.join(WT, 'src/lib/api/truth-ledger.mjs'));
const ledgerFile = path.join(WT, LEDGER_FILE);
const ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
const S = ledger.sentences;
const items = [];
for (const l of fs.readFileSync(SHEET, 'utf8').split('\n')) {
  const id = /^R(\d{3}) (.*)$/.exec(l);
  if (id) { items[Number(id[1])] = [id[2], []]; continue; }
  const at = /^   @ (\S+)$/.exec(l);
  if (at) items[items.length - 1][1].push({ loc: at[1] });
}
const cache = new Map();
const show = (f) => {
  if (!cache.has(f)) cache.set(f, execFileSync('git', ['-C', BACKEND, 'show', `${ledger.commit}:${f}`], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n'));
  return cache.get(f);
};
const problems = [];
const citeOf = (ref) => {
  const m = /^(.+):(\d+)$/.exec(ref);
  if (!m) { problems.push(`bad cite ${ref}`); return null; }
  const file = /^(?:futureagi|frontend)\//.test(m[1]) ? m[1] : `futureagi/${m[1]}`;
  const n = Number(m[2]);
  const token = (show(file)[n - 1] || '').trim();
  if (!token) { problems.push(`${ref}: blank or missing line`); return null; }
  return { file, lines: [n, n], token };
};
const pages = new Map();
const pageSrc = (rel) => { if (!pages.has(rel)) pages.set(rel, fs.readFileSync(path.join(WT, 'src/pages/docs/api', rel), 'utf8')); return pages.get(rel); };
function editPage(loc, oldText, newText) {
  const [rel, slot] = loc.split('#');
  const src = pageSrc(rel);
  const s = pageSentences(src).sentences.find((x) => x.slot === slot && x.text === oldText);
  if (!s) { problems.push(`${loc}: "${oldText.slice(0, 60)}" is not a sentence there`); return; }
  const ls = src.split('\n');
  for (let i = s.line - 1; i < Math.min(ls.length, s.line + 6); i++) {
    const at = ls[i].indexOf(oldText);
    if (at < 0) continue;
    let end = at + oldText.length;
    if (ls[i][end] === '.') end++;
    if (newText === null) {
      const before = ls[i].slice(0, at).replace(/ $/, (m) => (ls[i].slice(end).startsWith(' ') ? '' : m));
      ls[i] = before + ls[i].slice(end).replace(/^ /, before.trim() ? ' ' : '');
    } else ls[i] = ls[i].slice(0, at) + newText.replace(/[.]?$/, '.') + ls[i].slice(end);
    pages.set(rel, ls.join('\n'));
    return;
  }
  problems.push(`${loc}: "${oldText.slice(0, 60)}" not found on the lines from ${s.line}`);
}
function dropLoc(loc, text) {
  const key = sentenceHash(text);
  const e = S[key];
  if (!e?.at.includes(loc)) { problems.push(`${loc}: "${text.slice(0, 60)}" not in the ledger there`); return []; }
  const cites = e.cite.filter((c) => !c.at || c.at.includes(loc)).map(({ at, ...c }) => c);
  e.at = e.at.filter((l) => l !== loc);
  e.cite = e.cite.map((c) => (c.at ? { ...c, at: c.at.filter((l) => l !== loc) } : c)).filter((c) => !c.at || c.at.length);
  if (!e.at.length) delete S[key];
  return cites;
}
function addLoc(loc, text, basis, cites) {
  const t = normaliseSentence(text);
  const key = sentenceHash(t);
  if (!S[key]) { S[key] = { text: t, basis, at: [loc], cite: cites }; return; }
  const e = S[key];
  // One entry per sentence: where a gloss and a reviewed location share the words, the entry is
  // reviewed (each location keeps its own citations); an evidence entry is not changed here.
  if (e.basis !== basis) {
    if (e.basis === 'evidence' || basis === 'evidence') { problems.push(`${loc}: "${t.slice(0, 60)}" is ${e.basis} in the ledger, not ${basis}`); return; }
    if (e.basis === 'gloss') { merged.push(`${t} (gloss at ${e.at.join(', ')} joins reviewed ${loc})`); e.basis = 'reviewed'; }
  }
  // Existing citations that cover every location must also prove this one: scope them first.
  if (!e.at.includes(loc)) {
    e.cite = e.cite.map((c) => (c.at ? c : { ...c, at: [...e.at] }));
    e.at.push(loc);
  }
  for (const c of cites) {
    const have = e.cite.find((x) => x.file === c.file && x.token === c.token && x.lines[0] === c.lines[0]);
    if (have) { if (have.at && !have.at.includes(loc)) have.at.push(loc); } else e.cite.push({ ...c, at: [loc] });
  }
  if (e.cite.every((c) => c.at && e.at.every((l) => c.at.includes(l)))) e.cite = e.cite.map(({ at, ...c }) => c);
}
const merged = [];
let n = 0;
for (const raw of fs.readFileSync(DEC, 'utf8').split('\n')) {
  const l = raw.trim();
  if (!l || l.startsWith('#')) continue;
  const m = /^R(\d{3})(?:@(\d+))?\s+([WKVD])\b\s*(.*)$/.exec(l);
  if (!m) { problems.push(`cannot read: ${l}`); continue; }
  const [, id, which, op, rest] = m;
  const item = items[Number(id)];
  if (!item) { problems.push(`no R${id}`); continue; }
  const [text, xs] = item;
  const locs = which ? [xs[Number(which) - 1]?.loc].filter(Boolean) : xs.map((x) => x.loc);
  const [words, refs = ''] = rest.includes('|') ? rest.split('|').map((x) => x.trim()) : op === 'K' ? ['', rest] : [rest, ''];
  const cites = refs.split(/\s+/).filter(Boolean).map(citeOf).filter(Boolean);
  if ((op === 'V' || op === 'K') && !cites.length) { problems.push(`R${id}: ${op} needs the lines it cites`); continue; }
  for (const loc of locs) {
    const newText = op === 'D' ? null : (op === 'W' || (op === 'V' && words)) ? normaliseSentence(words) : text;
    if (newText !== text) editPage(loc, text, newText);
    const old = dropLoc(loc, text);
    if (newText === null) continue;
    // V: the code was read, and the lines given are its proof (the naming lines it had are not).
    addLoc(loc, newText, op === 'V' ? 'reviewed' : 'gloss', op === 'V' ? cites : [...old, ...cites]);
  }
  n++;
}
if (problems.length) { for (const p of problems) console.error(p); process.exit(1); }
for (const [rel, src] of pages) fs.writeFileSync(path.join(WT, 'src/pages/docs/api', rel), src);
fs.writeFileSync(ledgerFile, formatLedger(ledger));
console.log(`${n} decision(s) applied; ${pages.size} page(s) written`);
for (const m of merged) console.log(`merged into reviewed: ${m}`);
