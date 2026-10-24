// Fix-round aid: edit the truth ledger (docs-truth/sentences.json) by location, after the page text
// was changed by hand. Each op names a location (page.mdx#slot) and a sentence as the page writes it
// (normalised here, so a trailing full stop does not matter):
//   { "op": "drop",   "loc", "text" }                         the location no longer carries the sentence
//   { "op": "add",    "loc", "text", "basis", "cite": [...] } it carries a new one (or one another location has)
//   { "op": "retext", "loc", "from", "to", "basis"?, "cite"? } drop + add; basis and cites default to the old entry's
//   { "op": "rebasis", "text", "basis", "cite": [...] }        replace an entry's basis and citations everywhere
//   { "op": "tests", "text", "tests": [...] }                   set the backend tests an entry names (presence-claims.mjs)
// A cite is { file, token, lines?, at? }; without lines the token is looked up at the ledger's commit in
// the backend repo (it must stand on exactly one line). An entry left with no location is removed.
//   node ledger-edit.mjs <worktree> <ops.json> <future-agi repo>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [WT, OPS, BACKEND] = process.argv.slice(2);
const { normaliseSentence, sentenceHash } = await import(path.join(WT, 'src/lib/api/page-text.mjs'));
const { LEDGER_FILE, formatLedger } = await import(path.join(WT, 'src/lib/api/truth-ledger.mjs'));
const file = path.join(WT, LEDGER_FILE);
const ledger = JSON.parse(fs.readFileSync(file, 'utf8'));
const S = ledger.sentences;
const cache = new Map();
const show = (f) => {
  if (!cache.has(f)) cache.set(f, execFileSync('git', ['-C', BACKEND, 'show', `${ledger.commit}:${f}`], { encoding: 'utf8', maxBuffer: 1 << 28 }));
  return cache.get(f);
};
const problems = [];
const located = (c) => {
  if (Array.isArray(c.lines)) return c;
  const hits = show(c.file).split('\n').flatMap((l, i) => (l.includes(c.token) ? [i + 1] : []));
  if (hits.length !== 1) { problems.push(`${c.file}: ${JSON.stringify(c.token)} stands on ${hits.length} lines at ${ledger.commit.slice(0, 10)}`); return { ...c, lines: [1, 1] }; }
  return { ...c, lines: [hits[0], hits[0]] };
};
const sameCite = (a, b) => a.file === b.file && a.token === b.token && a.lines[0] === b.lines[0] && a.lines[1] === b.lines[1];
function drop(loc, text) {
  const key = sentenceHash(text);
  const e = S[key];
  if (!e || !e.at.includes(loc)) { problems.push(`drop: "${normaliseSentence(text).slice(0, 70)}" is not listed for ${loc}`); return null; }
  const cites = e.cite.filter((c) => !c.at || c.at.includes(loc)).map(({ at, ...c }) => c);
  e.at = e.at.filter((l) => l !== loc);
  e.cite = e.cite.map((c) => (c.at ? { ...c, at: c.at.filter((l) => l !== loc) } : c)).filter((c) => !c.at || c.at.length);
  if (!e.at.length) delete S[key];
  return { basis: e.basis, cites };
}
function add(loc, text, basis, cites) {
  const t = normaliseSentence(text);
  const key = sentenceHash(t);
  const list = cites.map(located);
  if (!S[key]) { S[key] = { text: t, basis, at: [loc], cite: list.map(({ at, ...c }) => c) }; return; }
  const e = S[key];
  if (e.basis !== basis) problems.push(`add: "${t.slice(0, 70)}" is ${e.basis} in the ledger, not ${basis} (use rebasis first)`);
  if (!e.at.includes(loc)) e.at.push(loc);
  for (const c of list) {
    const { at, ...bare } = c;
    const have = e.cite.find((x) => sameCite(x, bare));
    if (have) { if (have.at && !have.at.includes(loc)) have.at.push(loc); continue; }
    e.cite.push(e.at.length > 1 ? { ...bare, at: [loc] } : bare);
  }
  // A citation that covered every location before keeps doing so; one scoped to others stays scoped.
}
for (const op of JSON.parse(fs.readFileSync(OPS, 'utf8'))) {
  if (op.op === 'drop') drop(op.loc, op.text);
  else if (op.op === 'add') add(op.loc, op.text, op.basis, op.cite || []);
  else if (op.op === 'retext') {
    const old = drop(op.loc, op.from);
    if (old) add(op.loc, op.to, op.basis || old.basis, op.cite || old.cites);
  } else if (op.op === 'rebasis') {
    const e = S[sentenceHash(op.text)];
    if (!e) { problems.push(`rebasis: "${op.text.slice(0, 70)}" is not in the ledger`); continue; }
    e.basis = op.basis;
    e.cite = op.cite.map(located);
  } else if (op.op === 'tests') {
    const e = S[sentenceHash(op.text)];
    if (!e) { problems.push(`tests: "${op.text.slice(0, 70)}" is not in the ledger`); continue; }
    e.tests = op.tests;
  } else problems.push(`unknown op ${JSON.stringify(op.op)}`);
}
if (problems.length) { for (const p of problems) console.error(p); process.exit(1); }
fs.writeFileSync(file, formatLedger(ledger));
console.log(`ledger written: ${Object.keys(S).length} entries`);
