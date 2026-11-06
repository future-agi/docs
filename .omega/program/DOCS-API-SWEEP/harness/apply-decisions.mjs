// Migration aid (ruling 77): turn the reviewer's answers (decisions.txt, see review-sheet.mjs) into
// review.txt blocks, appended under a heading. Lines already answered in review.txt are left alone.
//   node apply-decisions.mjs <ids.json> <decisions.txt> <review.txt> "<heading>"
import fs from 'node:fs';
const [IDS, DEC, REVIEW, HEAD] = process.argv.slice(2);
const ids = JSON.parse(fs.readFileSync(IDS, 'utf8'));
const have = new Set([...fs.readFileSync(REVIEW, 'utf8').matchAll(/^= (.*)$/gm)].map((m) => m[1]));
const out = [`\n# --- ${HEAD} ---`];
const problems = [];
let n = 0;
for (const raw of fs.readFileSync(DEC, 'utf8').split('\n')) {
  const l = raw.replace(/#.*$/, '').trim();
  if (!l) continue;
  const [id, op, ...rest] = l.split(/\s+/);
  const row = ids[id];
  if (!row) { problems.push(`unknown id ${id}`); continue; }
  if (have.has(row.text)) { problems.push(`${id} already in review.txt`); continue; }
  const block = [`= ${row.text}`];
  // A line proves the sentence on the page it was read for: when every location of the row is on one
  // page, the rule is scoped to it (line@page), so the same words on another page need their own.
  const pages = [...new Set((row.at || []).map((l) => l.split('#')[0]))];
  const scope = pages.length === 1 ? `@${pages[0]}` : '';
  // ok: each location's own located candidate proves it (build-ledger's "ok" rule).
  if (op === 'ok') { if (!row.cand) { problems.push(`${id}: no candidate`); continue; } block.push('ok'); }
  else if (op === 'gloss' || op === 'drop') block.push(op);
  else if (op === 'ok+') { block.push(`line${scope} ${row.cand.file} ${row.cand.line}`); for (const a of rest) { const pick = row.alts[Number(a.slice(1)) - 1]; if (pick) block.push(`line${scope} ${pick.file} ${pick.line}`); } }
  else if (op === '?') continue;
  else if (op === 'L' || op.startsWith('L@')) {
    const where = op.startsWith('L@') ? op.slice(1) : '';
    const full = (f) => (f.startsWith('futureagi/') || f.startsWith('frontend/') ? f : `futureagi/${f}`);
    // "L@x f n f2 n2 L@y f3 n3": an L or L@ token switches the location the next lines prove.
    let w = where || scope;
    for (let i = 0; i < rest.length;) {
      if (rest[i] === 'L' || rest[i].startsWith('L@')) { w = rest[i] === 'L' ? '' : rest[i].slice(1); i++; continue; }
      block.push(`line${w} ${full(rest[i])} ${rest[i + 1]}`);
      i += 2;
    }
  }
  else if (/^a\d$/.test(op) || /^c$/.test(op)) {
    for (const a of [op, ...rest]) {
      const pick = a === 'c' ? row.cand : row.alts[Number(a.slice(1)) - 1];
      if (!pick) { problems.push(`${id}: no ${a}`); continue; }
      block.push(`line${scope} ${pick.file} ${pick.line}`);
    }
  } else { problems.push(`${id}: unknown op ${op}`); continue; }
  have.add(row.text);
  out.push(...block);
  n++;
}
fs.appendFileSync(REVIEW, out.join('\n') + '\n');
console.log(`${n} block(s) appended`);
for (const p of problems) console.log(p);
