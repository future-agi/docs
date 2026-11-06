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
// --allow-unreviewed writes a sentence nobody reviewed with basis "unreviewed" (the gate refuses it):
// for a checkpoint while the review is under way.
const ALLOW_UNREVIEWED = flags.includes('--allow-unreviewed');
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

/** Line n of a file at the pin, as a citation (the reviewer picked it from the review sheet). */
function lineAt(file, n) {
  const text = show(file);
  if (text === null) return { error: `${file} is not in the backend at the pin` };
  const l = text.split('\n')[n - 1];
  if (l === undefined || !l.trim()) return { error: `${file}:${n} is empty or past the end` };
  const t = l.trim();
  return { file, lines: [n, n], token: t.length <= 160 ? t : t.slice(0, 160) };
}

function parseReview(text) {
  const out = new Map();
  let cur = null;
  text.split('\n').forEach((raw, n) => {
    const l = raw.trim();
    if (!l || l.startsWith('#')) return;
    // A sentence reviewed in two places (two sheets, or a rewrite onto words already reviewed) keeps
    // every rule from both blocks.
    if (l.startsWith('= ')) { const t = l.slice(2); cur = out.get(t) || { text: t, rules: [], line: n + 1 }; out.set(t, cur); return; }
    if (!cur) throw new Error(`review.txt:${n + 1}: a rule before any "= sentence"`);
    const ln = /^line(?:@(\S+))?\s+(\S+)\s+(\d+)$/.exec(l);
    if (ln) { cur.rules.push({ op: 'cite', where: ln[1] || null, file: ln[2], symbol: null, lineNo: Number(ln[3]), line: n + 1 }); return; }
    const mm = /^(ok|drop|cite|gloss)(?:@(\S+))?(?:\s+(\S+)\s+(\S+)\s+\/(.*)\/)?$/.exec(l);
    if (!mm) throw new Error(`review.txt:${n + 1}: cannot read "${l}"`);
    cur.rules.push({ op: mm[1], where: mm[2] || null, file: mm[3], symbol: mm[4], re: mm[5] ? new RegExp(mm[5]) : null, line: n + 1 });
  });
  return out;
}

const cands = JSON.parse(fs.readFileSync(CANDS, 'utf8'));
const review = parseReview(fs.readFileSync(REVIEW, 'utf8'));
// A gloss: a short phrase that names what a field, parameter or response field is (or a page title,
// which names the endpoint), cited to the line that declares or reads it. The split is triage.mjs's;
// every gloss is still listed in the review sheet, and a rule in review.txt overrides it.
const BEHAVIOUR = /\b(?:when|whenever|if|unless|only|must|required|requires?|defaults?|ignored?|errors?|fail\w*|refus\w*|reject\w*|cannot|can't|not|no|never|always|every|each|all|both|either|before|after|until|limit\w*|max\w*|min\w*|most|least|between|instead|also|otherwise|returns?|returned|delet\w*|creat\w*|updat\w*|remov\w*|mark\w*|sets?|send\w*|sent|sav\w*|stor\w*|overwrit\w*|replac\w*|appl\w*|trigger\w*|runs?|start\w*|stop\w*|async\w*|background|pages?|dashboard|screen|button|click\w*|shown|display\w*|visible|unique|exists?|existing|already|first|last|order\w*|sort\w*|newest|oldest|per|up to|over|under|within|cascade\w*|soft|restor\w*|archiv\w*|auto\w*|immediately|later|future|older|newer|case|exact\w*|match\w*|contain\w*|search\w*|filter\w*)\b/i;
const GLOSS_HOW = new Set(['decl', 'key', 'read', 'quoted', 'pagination', 'decl-far', 'key-far', 'read-far', 'quoted-far', 'handler', 'handler-arg', 'kwarg', 'kwarg-far']);
const kindOf = (loc) => loc.split('#')[1].split('.')[0];
function isGloss(row) {
  const kinds = new Set(row.cands.map((c) => kindOf(c.loc)));
  if ([...kinds].every((k) => k === 'title') && row.cands.every((c) => c.how === 'handler')) return true;
  if ([...kinds].some((k) => ['prose', 'note', 'header', 'description', 'status', 'title'].includes(k))) return false;
  const plain = row.text.replace(/`[^`]*`/g, '');
  return !row.harvest && !/\d/.test(plain) && !/`/.test(row.text) && row.text.split(/\s+/).length <= 12 && !BEHAVIOUR.test(plain) && row.cands.every((c) => GLOSS_HOW.has(c.how));
}
const sentences = {};
const drops = [];
const problems = [];
const counts = { kept: 0, keptPlacements: 0, dropped: 0, droppedPlacements: 0, byBasis: {} };
const unreviewed = [];
for (const row of cands) {
  const rv = review.get(row.text);
  if (rv) rv.used = true;
  const rules = rv?.rules || [];
  const at = [];
  const cites = [];
  // A proof the evidence file already held for this sentence (autocite.mjs `harvest`) stands for
  // every location, ahead of the located candidate.
  const harvested = (row.harvest || []).map((h) => ({ ...h, how: 'harvest' }));
  // The located candidate (the line that declares or reads the field) is a citation only where the
  // reviewer accepted it ("ok": it proves the sentence; "gloss": the sentence names what it is) or
  // the sentence is a gloss by the triage split.
  const accept = rules.some((r) => r.op === 'ok') ? 'reviewed' : rules.some((r) => r.op === 'gloss') ? 'gloss' : isGloss(row) ? 'gloss' : null;
  for (const c of row.cands) {
    const match = (r) => !r.where || c.loc.includes(r.where);
    if (rules.some((r) => r.op === 'drop' && match(r))) { drops.push({ ...c, text: row.text }); counts.droppedPlacements++; continue; }
    if (at.includes(c.loc)) continue;
    at.push(c.loc);
    const own = rules.filter((r) => r.op === 'cite' && r.where && match(r));
    const generic = rules.filter((r) => r.op === 'cite' && !r.where);
    if (own.length || generic.length) continue;
    if (harvested.length) { for (const h of harvested) cites.push({ file: h.file, lines: [h.line, h.line], token: h.token }); continue; }
    if (!STRONG.has(c.how)) problems.push(`unresolved: ${c.loc} "${row.text}" (${c.how}${c.file ? ` ${c.file}:${c.line}` : ''})`);
    else if (accept || ALLOW_UNREVIEWED) cites.push({ file: c.file, lines: [c.line, c.line], token: c.token, at: [c.loc] });
    else unreviewed.push({ loc: c.loc, text: row.text });
  }
  for (const r of rules.filter((x) => x.op === 'cite')) {
    const got = r.lineNo ? lineAt(r.file, r.lineNo) : resolve(r.file, r.symbol, r.re);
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
  for (const l of uncovered) if (!unreviewed.some((u) => u.loc === l && u.text === row.text) && !problems.some((p) => p.includes(l) && p.includes(row.text.slice(0, 60)))) problems.push(`uncited: ${l} "${row.text.slice(0, 90)}"`);
  const basis = rules.some((r) => r.op === 'cite' || r.op === 'ok') ? 'reviewed' : harvested.length ? 'evidence' : accept || 'unreviewed';
  sentences[row.key] = { text: row.text, basis, at, cite };
  counts.byBasis[basis] = (counts.byBasis[basis] || 0) + 1;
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
console.log(JSON.stringify({ ...counts, alreadyDropped: notes.length, unreviewedPlacements: unreviewed.length, unreviewedSentences: new Set(unreviewed.map((u) => u.text)).size }));
if (unreviewed.length) fs.writeFileSync(path.join(path.dirname(CANDS), 'unreviewed.json'), JSON.stringify(unreviewed, null, 1));
if (unreviewed.length && !ALLOW_UNREVIEWED) problems.push(`${new Set(unreviewed.map((u) => u.text)).size} sentence(s) at ${unreviewed.length} location(s) have only a located citation and no review (unreviewed.json)`);
for (const p of problems) console.log(p);

/** Remove one sentence from a source line: the raw piece that reads as it. */
function removeFrom(line, sentence) {
  const pieces = rawSentences(line.replace(/^\s+/, ''));
  for (const piece of pieces) {
    if (normaliseSentence(visibleText(piece.replace(/<[^>]+>/g, ' '))) === sentence || normaliseSentence(visibleText(piece.replace(/^.*?>/, '').replace(/<.*$/, ''))) === sentence) {
      // Remove the sentence's own text only: a tag that opens or closes on the same line stays.
      const lead = /^(?:<[^>]*>\s*)*/.exec(piece)[0];
      const trail = /(?:\s*<[^>]*>)*$/.exec(piece.slice(lead.length))[0];
      const core = piece.slice(lead.length, piece.length - trail.length);
      const i = line.indexOf(piece) + lead.length;
      if (i >= lead.length) return (line.slice(0, i) + line.slice(i + core.length)).replace(/ {2,}/g, (sp, at) => (at === 0 || /^\s*$/.test(line.slice(0, at)) ? sp : ' ')).replace(/\s+$/, '').replace(/>\s+</, '><').replace(/ +(<\/[A-Z])/g, '$1');
    }
  }
  // A frontmatter description ("description: \"A. B.\""): the sentence and its full stop, as written.
  for (const form of [` ${sentence}.`, `${sentence}. `, `${sentence}.`]) if (line.includes(form)) return line.replace(form, '');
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
      const next = lines[d.pageLine - 1] === undefined ? null : removeFrom(lines[d.pageLine - 1], d.text);
      if (next === null) console.log(`drop by hand: ${f}:${d.pageLine} "${d.text.slice(0, 80)}"`);
      else lines[d.pageLine - 1] = next;
    }
    fs.writeFileSync(path.join(WT, f), lines.join('\n'));
  }
  console.log(`wrote ${LEDGER_FILE}: ${Object.keys(sentences).length} sentences; dropped ${drops.length} placements`);
}
