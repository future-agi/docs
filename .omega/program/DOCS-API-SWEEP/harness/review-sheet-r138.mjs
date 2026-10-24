// Ruling 138 item 4: the sheet for the independent ledger review (--require-independent). Every
// docs-truth/sentences.json entry that remains after the conservative presence wording, by content
// hash (ledger-review.mjs entryHash), with its locations and citations, and whether this round wrote
// it. A verifier reads each entry against its cited lines at the ledger's commit, then signs the
// hashes it confirmed:
//   node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <file of hashes>
// and the orchestrator lists <run> in the verifier-runs file outside the worktree, so that
//   node scripts/tools/api-contract-check.mjs --require-independent --verifier-runs <that file>
// exits 0. usage: node review-sheet-r138.mjs <worktree> <base commit> <out.json> <all-hashes.txt> [<verified commit> [<confirmed hashes file> ...]]
// Fix round 3 after ruling 138: with <verified commit> (the head the last verify read), a row the ledger
// there did not have is marked changedSinceVerify and listed first; with confirmed hashes files (outside
// the worktree, one entry hash per line, from the verifiers' records), a row they list is marked
// independentlyConfirmed. The sheet records them; only a verifier's --sign makes them count.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [WT, BASE, OUT, HASHES, VERIFIED, ...CONFIRMED] = process.argv.slice(2);
const { entryHash } = await import(path.join(WT, 'src/lib/api/ledger-review.mjs'));
const now = JSON.parse(fs.readFileSync(path.join(WT, 'docs-truth/sentences.json'), 'utf8'));
const before = JSON.parse(execFileSync('git', ['-C', WT, 'show', `${BASE}:docs-truth/sentences.json`], { encoding: 'utf8', maxBuffer: 1 << 28 }));
const old = new Set(Object.values(before.sentences).map(entryHash));
const atCommit = (c) => new Set(Object.values(JSON.parse(execFileSync('git', ['-C', WT, 'show', `${c}:docs-truth/sentences.json`], { encoding: 'utf8', maxBuffer: 1 << 28 })).sentences).map(entryHash));
const verified = VERIFIED ? atCommit(VERIFIED) : null;
const confirmed = new Set(CONFIRMED.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)));
const rows = Object.values(now.sentences).map((e) => ({
  hash: entryHash(e), changedThisRound: !old.has(entryHash(e)),
  ...(verified ? { changedSinceVerify: !verified.has(entryHash(e)) } : {}),
  ...(CONFIRMED.length ? { independentlyConfirmed: confirmed.has(entryHash(e)) } : {}),
  text: e.text, basis: e.basis, at: e.at,
  cite: e.cite.map((c) => `${c.file}:${c.lines.join('-')} ${c.token}`), ...(e.tests ? { tests: e.tests } : {}),
})).sort((a, b) => Number(Boolean(b.changedSinceVerify)) - Number(Boolean(a.changedSinceVerify)) || Number(b.changedThisRound) - Number(a.changedThisRound) || a.at[0].localeCompare(b.at[0]));
const count = (k) => rows.filter((r) => r[k]).length;
fs.writeFileSync(OUT, JSON.stringify({
  commit: now.commit, entries: rows.length, base: BASE, changedThisRound: count('changedThisRound'),
  ...(verified ? { verifiedHead: VERIFIED, changedSinceVerify: count('changedSinceVerify') } : {}),
  ...(CONFIRMED.length ? { independentlyConfirmed: count('independentlyConfirmed'), confirmedNotCurrent: [...confirmed].filter((h) => !rows.some((r) => r.hash === h)) } : {}),
  sign: 'node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <hashes confirmed>', rows,
}, null, 1) + '\n');
fs.writeFileSync(HASHES, rows.map((r) => r.hash).join('\n') + '\n');
console.log(`${rows.length} entries (${rows.filter((r) => r.changedThisRound).length} written this round) -> ${OUT}`);
