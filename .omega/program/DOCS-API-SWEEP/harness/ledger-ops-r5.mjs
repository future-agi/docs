// DOCS-API-SWEEP round 5 fix aid: apply page and ledger ops together (the r5 ops-NN.json files in ../r5/).
// It reads backend files from an extracted pin (PIN, the futureagi/ tree at ea12cc3f44) or git show at the ledger commit.
//   node ops.mjs <ops.json> [--dry]
// ops (applied in order):
//  {op:'retext', loc, from, to, basis?, cite?, line?, raw?:[rawFrom, rawTo]}   page + ledger
//  {op:'drop', loc, text, line?, raw?:[rawFrom, rawTo]}                         page + ledger (raw default: text+'. ' -> '')
//  {op:'add', loc, text, basis, cite}                                           ledger only
//  {op:'recite', text, removeAll?:true, remove?:[{file, token}], scope?:loc, add?:[cite]}  ledger only
//      scope: only the cites covering loc are touched: removed ones lose loc from their `at`; added ones get at:[loc] when the entry has >1 location
//  {op:'basis', text, basis}
//  {op:'page', rel, line?, from, to}
// cite: {file, token, line?, lines?, at?}; with neither line nor lines the token must stand on one line.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const WT = '/Users/nikhilpareek/Documents/futureAGI/code/core/unified-docs-release';
const BACKEND = '/Users/nikhilpareek/Documents/futureAGI/code/core/future-agi';
const PIN = '/tmp/r5pin';
const [OPS, ...flags] = process.argv.slice(2);
const dry = flags.includes('--dry');
const { normaliseSentence, sentenceHash } = await import(path.join(WT, 'src/lib/api/page-text.mjs'));
const { LEDGER_FILE, formatLedger } = await import(path.join(WT, 'src/lib/api/truth-ledger.mjs'));
const lfile = path.join(WT, LEDGER_FILE);
const ledger = JSON.parse(fs.readFileSync(lfile, 'utf8'));
const S = ledger.sentences;
const problems = [];
const fcache = new Map();
const src = (f) => {
  if (!fcache.has(f)) {
    let t = null;
    try { t = fs.readFileSync(path.join(PIN, f), 'utf8'); } catch { try { t = execFileSync('git', ['-C', BACKEND, 'show', `${ledger.commit}:${f}`], { encoding: 'utf8', maxBuffer: 1 << 28 }); } catch { t = null; } }
    fcache.set(f, t);
  }
  return fcache.get(f);
};
const locate = (c) => {
  const t = src(c.file);
  if (t === null) { problems.push(`${c.file}: not in the backend`); return null; }
  const lines = t.split('\n');
  let out;
  if (c.lines) out = { file: c.file, lines: c.lines, token: c.token };
  else if (c.line) out = { file: c.file, lines: [c.line, c.line], token: c.token };
  else {
    const hits = lines.flatMap((l, i) => (l.includes(c.token) ? [i + 1] : []));
    if (hits.length !== 1) { problems.push(`${c.file}: ${JSON.stringify(c.token)} stands on ${hits.length} lines`); return null; }
    out = { file: c.file, lines: [hits[0], hits[0]], token: c.token };
  }
  const span = lines.slice(out.lines[0] - 1, out.lines[1]).join('\n');
  if (!span.includes(out.token)) { problems.push(`${c.file}:${out.lines.join('-')}: ${JSON.stringify(out.token)} is not there (line reads ${JSON.stringify(lines[out.lines[0] - 1]?.trim())})`); return null; }
  if (c.token.includes('\n')) problems.push(`token has a newline: ${c.token}`);
  if (c.at) out.at = c.at;
  return out;
};
const pages = new Map();
const page = (rel) => { if (!pages.has(rel)) pages.set(rel, fs.readFileSync(path.join(WT, 'src/pages/docs/api', rel), 'utf8')); return pages.get(rel); };
function pageEdit(rel, line, from, to, tag) {
  const s = page(rel);
  if (line) {
    const ls = s.split('\n');
    const l = ls[line - 1];
    const n = l.split(from).length - 1;
    if (n !== 1) { problems.push(`${tag}: ${rel}:${line} has ${n} copies of ${JSON.stringify(from.slice(0, 80))}`); return; }
    ls[line - 1] = l.replace(from, () => to);
    pages.set(rel, ls.join('\n'));
  } else {
    const n = s.split(from).length - 1;
    if (n !== 1) { problems.push(`${tag}: ${rel} has ${n} copies of ${JSON.stringify(from.slice(0, 80))}`); return; }
    pages.set(rel, s.replace(from, () => to));
  }
}
const entry = (text, tag) => { const e = S[sentenceHash(text)]; if (!e) problems.push(`${tag}: "${String(text).slice(0, 70)}" is not in the ledger`); return e; };
const sameCite = (a, b) => a.file === b.file && a.token === b.token && a.lines[0] === b.lines[0] && a.lines[1] === b.lines[1];
function dropLoc(loc, text, tag) {
  const key = sentenceHash(text);
  const e = S[key];
  if (!e || !e.at.includes(loc)) { problems.push(`${tag}: "${normaliseSentence(text).slice(0, 70)}" is not listed for ${loc}`); return null; }
  const cites = e.cite.filter((c) => !c.at || c.at.includes(loc)).map(({ at, ...c }) => c);
  e.at = e.at.filter((l) => l !== loc);
  e.cite = e.cite.map((c) => (c.at ? { ...c, at: c.at.filter((l) => l !== loc) } : c)).filter((c) => !c.at || c.at.length);
  if (!e.at.length) delete S[key];
  else if (e.at.length === 1) e.cite = e.cite.map(({ at, ...c }) => c);
  return { basis: e.basis, cites, tests: e.tests };
}
function addLoc(loc, text, basis, cites, tag) {
  const t = normaliseSentence(text);
  const key = sentenceHash(t);
  const list = cites.map((c) => (c.lines && !c.line && c.token && !c.verify ? locate(c) : locate(c))).filter(Boolean);
  if (!S[key]) { S[key] = { text: t, basis, at: [loc], cite: list.map(({ at, ...c }) => c) }; return; }
  const e = S[key];
  if (e.basis !== basis) problems.push(`${tag}: "${t.slice(0, 70)}" is ${e.basis} in the ledger, not ${basis}`);
  if (e.at.includes(loc)) { problems.push(`${tag}: ${loc} already listed for "${t.slice(0, 60)}"`); return; }
  // Existing unscoped cites covered every old location; scope them to those so they do not claim the new one.
  if (e.at.length) e.cite = e.cite.map((c) => (c.at ? c : { ...c, at: [...e.at] }));
  e.at.push(loc);
  for (const c of list) {
    const { at, ...bare } = c;
    const have = e.cite.find((x) => sameCite(x, bare));
    if (have) { if (have.at && !have.at.includes(loc)) have.at.push(loc); continue; }
    e.cite.push({ ...bare, at: [loc] });
  }
}
const ops = JSON.parse(fs.readFileSync(OPS, 'utf8'));
for (const [i, op] of ops.entries()) {
  const tag = `op ${i} ${op.op} ${op.loc || ''}`;
  if (op.op === 'retext') {
    const old = dropLoc(op.loc, op.from, tag);
    if (!old) continue;
    addLoc(op.loc, op.to, op.basis || old.basis, op.cite || old.cites, tag);
    const [rf, rt] = op.raw || [op.from, op.to];
    if (!op.noPage) pageEdit(op.loc.split('#')[0], op.line, rf, rt, tag);
  } else if (op.op === 'drop') {
    const old = dropLoc(op.loc, op.text, tag);
    if (!old) continue;
    const [rf, rt] = op.raw || [`${op.text}. `, ''];
    if (!op.noPage) pageEdit(op.loc.split('#')[0], op.line, rf, rt, tag);
  } else if (op.op === 'add') {
    addLoc(op.loc, op.text, op.basis, op.cite || [], tag);
  } else if (op.op === 'recite') {
    const e = entry(op.text, tag);
    if (!e) continue;
    const scope = op.scope;
    if (scope && !e.at.includes(scope)) { problems.push(`${tag}: scope ${scope} is not a location of "${op.text.slice(0, 60)}"`); continue; }
    const covers = (c) => !scope || !c.at || c.at.includes(scope);
    const hit = (c) => (op.removeAll && covers(c)) || (op.remove || []).some((r) => r.file === c.file && (!r.token || r.token === c.token) && (!r.line || r.line === c.lines[0]));
    const kept = [];
    for (const c of e.cite) {
      if (!hit(c)) { kept.push(c); continue; }
      if (!scope || e.at.length === 1) continue;
      // Remove only for the scoped location.
      const others = c.at ? c.at.filter((l) => l !== scope) : e.at.filter((l) => l !== scope);
      if (others.length) kept.push({ ...c, at: others });
    }
    if (!op.removeAll && (op.remove || []).length && kept.length === e.cite.length) problems.push(`${tag}: no cite removed`);
    e.cite = kept;
    for (const c of op.add || []) {
      const l = locate(c);
      if (!l) continue;
      const { at, ...bare } = l;
      const sc = at || (scope && e.at.length > 1 ? [scope] : null);
      const have = e.cite.find((x) => sameCite(x, bare));
      if (have) { if (have.at && sc) for (const s of sc) if (!have.at.includes(s)) have.at.push(s); if (have.at && !sc) delete have.at; continue; }
      e.cite.push(sc ? { ...bare, at: sc } : bare);
    }
    for (const loc of e.at) if (!e.cite.some((c) => !c.at || c.at.includes(loc))) problems.push(`${tag}: no cite left for ${loc}`);
  } else if (op.op === 'basis') {
    const e = entry(op.text, tag);
    if (e) e.basis = op.basis;
  } else if (op.op === 'page') {
    pageEdit(op.rel, op.line, op.from, op.to, tag);
  } else problems.push(`unknown op ${op.op}`);
}
if (problems.length) { for (const p of problems) console.error(p); console.error(`${problems.length} problem(s); nothing written`); process.exit(1); }
if (dry) { console.log(`dry run ok: ${ops.length} ops`); process.exit(0); }
fs.writeFileSync(lfile, formatLedger(ledger));
for (const [rel, s] of pages) fs.writeFileSync(path.join(WT, 'src/pages/docs/api', rel), s);
console.log(`applied ${ops.length} ops; ledger ${Object.keys(S).length} entries; ${pages.size} page(s) touched`);
