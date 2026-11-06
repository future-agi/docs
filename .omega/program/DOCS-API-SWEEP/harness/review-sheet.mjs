// Migration aid (ruling 77): the review sheet for the sentences build-ledger.mjs reports as unreviewed.
// Each row: an id, the sentence, where it stands, the located candidate (c) and up to three lines of
// the page's code that share its words (a1..a3). The reviewer answers each id in decisions.txt:
//   <id> ok            the located candidate proves the sentence
//   <id> a1|a2|a3      that line proves it (more than one: "a1 a3")
//   <id> L <file> <n>  that line proves it (a line found by reading the code)
//   <id> gloss         the sentence only names what the field is
//   <id> drop          no line proves it: remove the sentence
// apply-decisions.mjs turns the answers into review.txt blocks.
//   node review-sheet.mjs <cands.json> <unreviewed.json> <sheet.txt> <ids.json>
import fs from 'node:fs';
const [CANDS, UNREV, SHEET, IDS] = process.argv.slice(2);
const cands = JSON.parse(fs.readFileSync(CANDS, 'utf8'));
const unrev = JSON.parse(fs.readFileSync(UNREV, 'utf8'));
const want = new Set(unrev.map((u) => u.text));
const short = (f) => String(f || '').replace(/^futureagi\//, '');
const rows = cands.filter((r) => want.has(r.text));
rows.sort((a, b) => a.at[0].localeCompare(b.at[0]));
const ids = {};
const out = [];
let page = null;
rows.forEach((r, i) => {
  const id = `R${i}`;
  const c = r.cands.find((x) => x.file) || r.cands[0];
  ids[id] = { text: r.text, at: r.at, cand: c.file ? { file: c.file, line: c.line } : null, alts: (r.alts || []).map((a) => ({ file: a.file, line: a.line })) };
  const pg = r.at[0].split('#')[0];
  if (pg !== page) { out.push(`## ${pg}`); page = pg; }
  const where = r.at.map((l) => (l.startsWith(`${pg}#`) ? l.slice(pg.length + 1) : l)).slice(0, 3).join(' ') + (r.at.length > 3 ? ` +${r.at.length - 3}` : '');
  out.push(`${id} [${where}] ${r.text}`);
  if (c.file) out.push(` c ${short(c.file)}:${c.line} ${c.token.slice(0, 90)}`);
  (r.alts || []).slice(0, 2).forEach((a, j) => out.push(` a${j + 1} ${short(a.file)}:${a.line} ${a.token.slice(0, 90)}`));
});
fs.writeFileSync(SHEET, out.join('\n') + '\n');
fs.writeFileSync(IDS, JSON.stringify(ids));
console.log(`${rows.length} sentences`);
