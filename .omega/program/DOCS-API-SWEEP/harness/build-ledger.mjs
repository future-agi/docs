// Migration aid (ruling 77): build docs-truth/sentences.json from the auto-citer's candidates
// (autocite.mjs) and the reviewer's decisions (migration/review.txt), and remove the sentences the
// review drops from the pages.
//
//   node build-ledger.mjs <worktree> <future-agi checkout> <cands.json> <review.txt> [--apply]
//
// review.txt: blocks of
//   = <the normalised sentence>
//   ok                                         keep the candidate citations as reviewed
//   cite[@<location part>] <file> <Class.method|-> /<regex>/    a citation: the first matching line
//   drop[@<location part>]                     remove the sentence (everywhere, or where it matches)
// A sentence whose only candidates are weak (a bare word match, or none) needs a cite or a drop.
// Without --apply it reports; with it, it writes the ledger and edits the pages.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [WT, BE, CANDS, REVIEW, ...flags] = process.argv.slice(2);
const APPLY = flags.includes('--apply');
const m = (p) => import(path.join(WT, p));
const { pythonSymbolSource } = await m('src/lib/api/python-source.mjs');
const { formatLedger, LEDGER_FILE } = await m('src/lib/api/truth-ledger.mjs');
const { normaliseSentence, visibleText } = await m('src/lib/api/page-text.mjs');
const { rawSentences } = await m('src/lib/api/templates.mjs');
const PIN = JSON.parse(fs.readFileSync(path.join(WT, 'reference.lock.json'), 'utf8')).sources['future-agi'].commit;
const STRONG = new Set(['decl', 'key', 'read', 'quoted', 'status', 'handler', 'pagination', 'decl-far', 'key-far', 'read-far', 'quoted-far', 'harvest', 'handler-arg', 'kwarg', 'kwarg-far']);
const files = new Map();
const show = (p) => {
  if (!files.has(p)) { try { files.set(p, execFileSync('git', ['-C', BE, 'show', `${PIN}:${p}`], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })); } catch { files.set(p, null); } }
  return files.get(p);
};

/** The first line matching `re` in `symbol` of `file` (or the whole file): a citation, or an error. */
function resolve(file, symbol, re) {
  const text = show(file);
  if (text === null) return { error: `${file} is not in the backend at the pin` };
  let start = 1;
  let lines = text.split('\n');
  if (symbol !== '-') {
    const src = pythonSymbolSource(text, symbol);
    if (src === null) return { error: `${symbol} is not in ${file}` };
    start = text.slice(0, text.indexOf(src)).split('\n').length;
    lines = src.split('\n');
  }
  const i = lines.findIndex((l) => re.test(l));
  if (i < 0) return { error: `no line of ${file} ${symbol} matches ${re}` };
  const line = lines[i].trim();
  const mm = re.exec(line);
  // The token: the whole trimmed line when short, else the match with some context.
  const token = line.length <= 160 ? line : line.slice(Math.max(0, mm.index - 40), mm.index + mm[0].length + 40).trim();
  return { file, lines: [start + i, start + i], token };
}

function parseReview(text) {
  const out = new Map();
  let cur = null;
  text.split('\n').forEach((raw, n) => {
    const l = raw.trim();
    if (!l || l.startsWith('#')) return;
    if (l.startsWith('= ')) { cur = { text: l.slice(2), rules: [], line: n + 1 }; out.set(cur.text, cur); return; }
    if (!cur) throw new Error(`review.txt:${n + 1}: a rule before any "= sentence"`);
    const mm = /^(ok|drop|cite)(?:@(\S+))?(?:\s+(\S+)\s+(\S+)\s+\/(.*)\/)?$/.exec(l);
    if (!mm) throw new Error(`review.txt:${n + 1}: cannot read "${l}"`);
    cur.rules.push({ op: mm[1], where: mm[2] || null, file: mm[3], symbol: mm[4], re: mm[5] ? new RegExp(mm[5]) : null, line: n + 1 });
  });
  return out;
}

const cands = JSON.parse(fs.readFileSync(CANDS, 'utf8'));
const review = parseReview(fs.readFileSync(REVIEW, 'utf8'));
const sentences = {};
const drops = [];
const problems = [];
const counts = { kept: 0, keptPlacements: 0, dropped: 0, droppedPlacements: 0, byHow: {} };
for (const row of cands) {
  const rv = review.get(row.text);
  if (rv) rv.used = true;
  const rules = rv?.rules || [];
  const at = [];
  const cites = [];
  // A proof the evidence file already held for this sentence (autocite.mjs `harvest`) stands for
  // every location, ahead of the located candidate.
  const harvested = (row.harvest || []).map((h) => ({ ...h, how: 'harvest' }));
  for (const c of row.cands) {
    const match = (r) => !r.where || c.loc.includes(r.where);
    if (rules.some((r) => r.op === 'drop' && match(r))) { drops.push({ ...c, text: row.text }); counts.droppedPlacements++; continue; }
    if (at.includes(c.loc)) continue;
    at.push(c.loc);
    const own = rules.filter((r) => r.op === 'cite' && r.where && match(r));
    const generic = rules.filter((r) => r.op === 'cite' && !r.where);
    if (own.length || generic.length) continue;
    if (harvested.length) { for (const h of harvested) cites.push({ file: h.file, lines: [h.line, h.line], token: h.token }); continue; }
    if (STRONG.has(c.how)) cites.push({ file: c.file, lines: [c.line, c.line], token: c.token, at: [c.loc] });
    else problems.push(`unresolved: ${c.loc} "${row.text}" (${c.how}${c.file ? ` ${c.file}:${c.line}` : ''})`);
  }
  for (const r of rules.filter((x) => x.op === 'cite')) {
    const got = resolve(r.file, r.symbol, r.re);
    if (got.error) { problems.push(`review.txt:${r.line}: ${got.error}`); continue; }
    const where = r.where ? at.filter((l) => l.includes(r.where)) : null;
    if (where && !where.length) { problems.push(`review.txt:${r.line}: cite@${r.where} matches no location of "${row.text.slice(0, 60)}"`); continue; }
    cites.push({ ...got, ...(where ? { at: where } : {}) });
  }
  if (!at.length) { counts.dropped++; continue; }
  // One citation per (file, line, token), with the locations it proves; none listed = all of them.
  const merged = new Map();
  for (const c of cites) {
    const k = `${c.file}:${c.lines.join('-')}:${c.token}`;
    if (!merged.has(k)) merged.set(k, { file: c.file, lines: c.lines, token: c.token, at: c.at ? [...c.at] : null });
    else if (merged.get(k).at && c.at) merged.get(k).at.push(...c.at.filter((l) => !merged.get(k).at.includes(l)));
    else merged.get(k).at = null;
  }
  const cite = [...merged.values()].map((c) => (c.at && at.every((l) => c.at.includes(l)) ? { file: c.file, lines: c.lines, token: c.token } : c.at ? c : { file: c.file, lines: c.lines, token: c.token }));
  const uncovered = at.filter((l) => !cite.some((c) => !c.at || c.at.includes(l)));
  for (const l of uncovered) if (!problems.some((p) => p.includes(l) && p.includes(row.text.slice(0, 60)))) problems.push(`uncited: ${l} "${row.text.slice(0, 90)}"`);
  sentences[row.key] = { text: row.text, at, cite };
  const how = rules.some((r) => r.op === 'cite') ? 'reviewed' : harvested.length ? 'harvest' : 'located';
  counts.byHow[how] = (counts.byHow[how] || 0) + 1;
  counts.kept++;
  counts.keptPlacements += at.length;
}
const notes = [];
for (const [text, rv] of review) {
  if (rv.used) continue;
  // A drop already applied to the pages leaves its rule behind: the review record, not a problem.
  if (rv.rules.length && rv.rules.every((r) => r.op === 'drop')) notes.push(`review.txt:${rv.line}: "${text.slice(0, 70)}" is dropped and no longer on any page`);
  else problems.push(`review.txt:${rv.line}: "${text.slice(0, 70)}" is not a refused sentence on any page (the text differs)`);
}
console.log(JSON.stringify({ ...counts, alreadyDropped: notes.length }));
for (const p of problems) console.log(p);

/** Remove one sentence from a source line: the raw piece that reads as it. */
function removeFrom(line, sentence) {
  const pieces = rawSentences(line.replace(/^\s+/, ''));
  for (const piece of pieces) {
    if (normaliseSentence(visibleText(piece.replace(/<[^>]+>/g, ' '))) === sentence || normaliseSentence(visibleText(piece.replace(/^.*?>/, '').replace(/<.*$/, ''))) === sentence) {
      const i = line.indexOf(piece);
      if (i >= 0) return (line.slice(0, i) + line.slice(i + piece.length)).replace(/ {2,}/g, (sp, at) => (at === 0 || /^\s*$/.test(line.slice(0, at)) ? sp : ' ')).replace(/\s+$/, '').replace(/>\s+</, '><');
    }
  }
  return null;
}
if (APPLY && !problems.length) {
  const ledger = { $comment: 'Every hand-written sentence an API page may carry, each checked against the backend code it cites (src/lib/api/truth-ledger.mjs). Seeded by the ruling-77 migration; add an entry only after reading the code, with the lines and a token that prove the sentence.', repo: 'future-agi/future-agi', commit: PIN, sentences };
  fs.mkdirSync(path.join(WT, path.dirname(LEDGER_FILE)), { recursive: true });
  fs.writeFileSync(path.join(WT, LEDGER_FILE), formatLedger(ledger));
  const byFile = new Map();
  for (const d of drops) { const f = `src/pages/docs/api/${d.loc.split('#')[0]}`; if (!byFile.has(f)) byFile.set(f, []); byFile.get(f).push(d); }
  for (const [f, list] of byFile) {
    const lines = fs.readFileSync(path.join(WT, f), 'utf8').split('\n');
    for (const d of list) {
      const next = removeFrom(lines[d.line - 1], d.text);
      if (next === null) console.log(`drop by hand: ${f}:${d.line} "${d.text.slice(0, 80)}"`);
      else lines[d.line - 1] = next;
    }
    fs.writeFileSync(path.join(WT, f), lines.join('\n'));
  }
  console.log(`wrote ${LEDGER_FILE}: ${Object.keys(sentences).length} sentences; dropped ${drops.length} placements`);
}
