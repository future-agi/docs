// Ruling 138 item 4: the sheet for the independent ledger review (--require-independent). Every
// docs-truth/sentences.json entry that remains after the conservative presence wording, by content
// hash (ledger-review.mjs entryHash), with its locations and citations, and whether this round wrote
// it. A verifier reads each entry against its cited lines at the ledger's commit, then signs the
// hashes it confirmed:
//   node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <file of hashes>
// and the orchestrator lists <run> in the verifier-runs file outside the worktree, so that
//   node scripts/tools/api-contract-check.mjs --require-independent --verifier-runs <that file>
// exits 0. usage: node review-sheet-r138.mjs <worktree> <base commit> <out.json> <all-hashes.txt>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [WT, BASE, OUT, HASHES] = process.argv.slice(2);
const { entryHash } = await import(path.join(WT, 'src/lib/api/ledger-review.mjs'));
const now = JSON.parse(fs.readFileSync(path.join(WT, 'docs-truth/sentences.json'), 'utf8'));
const before = JSON.parse(execFileSync('git', ['-C', WT, 'show', `${BASE}:docs-truth/sentences.json`], { encoding: 'utf8', maxBuffer: 1 << 28 }));
const old = new Set(Object.values(before.sentences).map(entryHash));
const rows = Object.values(now.sentences).map((e) => ({
  hash: entryHash(e), changedThisRound: !old.has(entryHash(e)), text: e.text, basis: e.basis, at: e.at,
  cite: e.cite.map((c) => `${c.file}:${c.lines.join('-')} ${c.token}`), ...(e.tests ? { tests: e.tests } : {}),
})).sort((a, b) => Number(b.changedThisRound) - Number(a.changedThisRound) || a.at[0].localeCompare(b.at[0]));
fs.writeFileSync(OUT, JSON.stringify({ commit: now.commit, entries: rows.length, changedThisRound: rows.filter((r) => r.changedThisRound).length, sign: 'node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <hashes confirmed>', rows }, null, 1) + '\n');
fs.writeFileSync(HASHES, rows.map((r) => r.hash).join('\n') + '\n');
console.log(`${rows.length} entries (${rows.filter((r) => r.changedThisRound).length} written this round) -> ${OUT}`);
