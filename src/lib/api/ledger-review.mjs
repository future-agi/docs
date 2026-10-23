/**
 * Ledger review (ruling 105, item 6). Every sentence that is neither generated nor a template is a
 * ledger entry, and an entry stands only when a reviewer has read it against the code it cites. The
 * review is recorded in docs-truth/reviews.json, keyed by the entry's content hash: the sha256 of its
 * text, basis, locations and citations (entryHash). Changing any of them (a new sentence, a new
 * location, a citation moved to other code) makes a new hash that no review covers, so the gate
 * fails until someone reads it again; a review whose entry is gone is stale and fails too. Word lists
 * and the structural checks (gloss-words, tautology, cite-scope, ui-claims) are the backstop, not the
 * proof.
 *
 *   { "$comment", "ledger": "<sha256 of every entry hash, sorted>", "reviews": {
 *       "<entry hash>": { "by": "writer:<lane>" | "verifier:<run>", "text": "<the sentence, for the diff>" } } }
 *
 * `by` says who read it. The writer of a change signs its own reading ("writer:"); an independent
 * verifier signs "verifier:" after reading the entry against its cited lines at the pinned commit.
 * `--require-independent` (api-contract-check) fails every entry without a verifier's review.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const REVIEWS_FILE = 'docs-truth/reviews.json';
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

/** The content hash of a ledger entry: text, basis, sorted locations, citations (each with sorted `at`). */
export function entryHash(e) {
  const cite = (e?.cite || []).map((c) => ({ file: c.file, lines: c.lines, token: c.token, ...(c.at ? { at: [...c.at].sort() } : {}) }));
  return sha(JSON.stringify({ text: e?.text, basis: e?.basis, at: [...(e?.at || [])].sort(), cite }));
}

/** The hash of the whole ledger: of its entry hashes, sorted. */
export const ledgerHash = (ledger) => sha(Object.values(ledger?.sentences || {}).map(entryHash).sort().join('\n'));

export function loadReviews(root) {
  const file = path.join(root, REVIEWS_FILE);
  if (!fs.existsSync(file)) return { reviews: {} };
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * Problems and counts: an entry no review covers, a stale review, a wrong ledger hash, and with
 * `requireIndependent` an entry only its writer read. Returns { problems, stats: { entries, reviewed, independent } }.
 */
export function checkReviews(ledger, reviews, { requireIndependent = false, ledgerFile = 'docs-truth/sentences.json' } = {}) {
  const problems = [];
  const recs = reviews?.reviews || {};
  const live = new Map(Object.entries(ledger?.sentences || {}).map(([, e]) => [entryHash(e), e]));
  let reviewed = 0;
  let independent = 0;
  for (const [h, e] of live) {
    const r = recs[h];
    if (!r) { problems.push(`${ledgerFile}: "${String(e.text).slice(0, 80)}" (${e.at?.[0]}${e.at?.length > 1 ? ', ...' : ''}) is not reviewed: no review in ${REVIEWS_FILE} covers this text, basis, locations and citations; read it against the cited code, then record the review`); continue; }
    reviewed++;
    if (/^verifier:/.test(String(r.by || ''))) independent++;
    else if (requireIndependent) problems.push(`${ledgerFile}: "${String(e.text).slice(0, 80)}" is reviewed by ${r.by || 'nobody named'} only; an independent verifier has not read it`);
    if (!/^(?:writer|verifier):\S+$/.test(String(r.by || ''))) problems.push(`${REVIEWS_FILE}: ${h.slice(0, 12)}: by must be writer:<lane> or verifier:<run>`);
  }
  for (const h of Object.keys(recs)) if (!live.has(h)) problems.push(`${REVIEWS_FILE}: ${h.slice(0, 12)} ("${String(recs[h]?.text || '').slice(0, 60)}") reviews no current entry (stale: remove it, or review the entry that replaced it)`);
  if (reviews?.ledger && reviews.ledger !== ledgerHash(ledger) && !problems.length) problems.push(`${REVIEWS_FILE}: ledger hash ${String(reviews.ledger).slice(0, 12)} is not the ledger's (${ledgerHash(ledger).slice(0, 12)})`);
  return { problems, stats: { entries: live.size, reviewed, independent } };
}

/**
 * The reviews with `by` recorded for the entries `keys` (entry hashes; all unreviewed ones when null),
 * stale reviews dropped and the ledger hash set. An existing review is kept as it is.
 */
export function signReviews(ledger, reviews, by, keys = null) {
  const recs = {};
  const old = reviews?.reviews || {};
  for (const e of Object.values(ledger?.sentences || {})) {
    const h = entryHash(e);
    if (old[h]) recs[h] = old[h];
    else if (!keys || keys.has(h)) recs[h] = { by, text: e.text };
  }
  const sorted = Object.fromEntries(Object.entries(recs).sort(([a], [b]) => a.localeCompare(b)));
  return { $comment: reviews?.$comment || 'Ledger reviews (src/lib/api/ledger-review.mjs): every docs-truth/sentences.json entry, by content hash, with who read it against its cited code.', ledger: ledgerHash(ledger), reviews: sorted };
}
