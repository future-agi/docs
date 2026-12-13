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
 * verifier signs "verifier:" after reading the entry against its cited lines at the pinned commit,
 * naming the entries it read (`docs-truth.mjs --sign verifier:<run> --only <hashes>`); its review
 * replaces the writer's for those entries. `--require-independent` (api-contract-check) fails every
 * entry without a verifier's review. The label is a free string anyone can type, so with
 * `--verifier-runs <file>` (one label per line, a file the orchestrator keeps outside the writer's
 * tree) only the labels listed there count as independent.
 *
 * Launch review (DOCS-API-SWEEP verify after ruling 105, 2026-10-23, finding 3, P2): the documented
 * `--sign verifier:<run> --only <hashes>` recorded 0 reviews, because every entry already carried a
 * writer: review and an existing review was always kept, so --require-independent could never pass.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const REVIEWS_FILE = 'docs-truth/reviews.json';
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

/** The content hash of a ledger entry: text, basis, sorted locations, citations (each with sorted `at`). */
export function entryHash(e) {
  const cite = (e?.cite || []).map((c) => ({ file: c.file, lines: c.lines, token: c.token, ...(c.at ? { at: [...c.at].sort() } : {}) }));
  // `tests` (presence-claims.mjs) joins the hash only when present, so older entries keep theirs.
  return sha(JSON.stringify({ text: e?.text, basis: e?.basis, at: [...(e?.at || [])].sort(), cite, ...(e?.tests ? { tests: e.tests } : {}) }));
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
export function checkReviews(ledger, reviews, { requireIndependent = false, verifierRuns = null, ledgerFile = 'docs-truth/sentences.json' } = {}) {
  const problems = [];
  const recs = reviews?.reviews || {};
  const live = new Map(Object.entries(ledger?.sentences || {}).map(([, e]) => [entryHash(e), e]));
  let reviewed = 0;
  let independent = 0;
  for (const [h, e] of live) {
    const r = recs[h];
    if (!r) { problems.push(`${ledgerFile}: "${String(e.text).slice(0, 80)}" (${e.at?.[0]}${e.at?.length > 1 ? ', ...' : ''}) is not reviewed: no review in ${REVIEWS_FILE} covers this text, basis, locations and citations; read it against the cited code, then record the review`); continue; }
    reviewed++;
    const by = String(r.by || '');
    const listed = !verifierRuns || verifierRuns.has(by);
    if (/^verifier:/.test(by) && listed) independent++;
    else if (requireIndependent) problems.push(`${ledgerFile}: "${String(e.text).slice(0, 80)}" is reviewed by ${r.by || 'nobody named'} only; ${/^verifier:/.test(by) ? 'that label is not in the verifier runs file, so no independent verifier has read it' : 'an independent verifier has not read it'}`);
    if (!/^(?:writer|verifier):\S+$/.test(String(r.by || ''))) problems.push(`${REVIEWS_FILE}: ${h.slice(0, 12)}: by must be writer:<lane> or verifier:<run>`);
  }
  for (const h of Object.keys(recs)) if (!live.has(h)) problems.push(`${REVIEWS_FILE}: ${h.slice(0, 12)} ("${String(recs[h]?.text || '').slice(0, 60)}") reviews no current entry (stale: remove it, or review the entry that replaced it)`);
  if (reviews?.ledger && reviews.ledger !== ledgerHash(ledger) && !problems.length) problems.push(`${REVIEWS_FILE}: ledger hash ${String(reviews.ledger).slice(0, 12)} is not the ledger's (${ledgerHash(ledger).slice(0, 12)})`);
  return { problems, stats: { entries: live.size, reviewed, independent } };
}

/**
 * The reviews with `by` recorded for the entries `keys` (entry hashes; all unreviewed ones when null),
 * stale reviews dropped and the ledger hash set. A writer's signature never overwrites a review. A
 * verifier's signature needs `keys` (it names what it read) and replaces a writer's review of those
 * entries; an earlier verifier's review stands. `keys` holds full entry hashes or unique prefixes of
 * at least 12 hex digits. Returns the review file, with `signed` (the hashes recorded as `by`) and
 * `unknown` (keys that name no current entry, or several) beside it, not in it.
 */
export function signReviews(ledger, reviews, by, keys = null) {
  const verifier = /^verifier:/.test(String(by));
  if (verifier && !keys) throw new Error('a verifier signs only the entries it read: pass their hashes (--only <file>)');
  const recs = {};
  const signed = [];
  const old = reviews?.reviews || {};
  const all = Object.values(ledger?.sentences || {}).map(entryHash);
  // A key is a full entry hash, or a prefix of at least 12 hex digits that names one entry (verdicts
  // quote 16-digit prefixes); one that names none or several is reported, not signed.
  const unknown = [];
  let wanted = null;
  if (keys) {
    wanted = new Set();
    for (const k of keys) {
      const hits = /^[0-9a-f]{12,64}$/.test(k) ? all.filter((h) => h.startsWith(k)) : [];
      if (hits.length === 1) wanted.add(hits[0]);
      else unknown.push(hits.length ? `${k} (names ${hits.length} entries)` : k);
    }
  }
  const live = new Set();
  for (const e of Object.values(ledger?.sentences || {})) {
    const h = entryHash(e);
    live.add(h);
    const mine = !wanted || wanted.has(h);
    const prior = old[h];
    if (prior && !(verifier && mine && !/^verifier:/.test(String(prior.by || '')))) recs[h] = prior;
    else if (mine) { recs[h] = { by, text: e.text }; signed.push(h); }
  }
  const sorted = Object.fromEntries(Object.entries(recs).sort(([a], [b]) => a.localeCompare(b)));
  const file = { $comment: reviews?.$comment || 'Ledger reviews (src/lib/api/ledger-review.mjs): every docs-truth/sentences.json entry, by content hash, with who read it against its cited code.', ledger: ledgerHash(ledger), reviews: sorted };
  Object.defineProperty(file, 'signed', { value: signed, enumerable: false });
  Object.defineProperty(file, 'unknown', { value: unknown, enumerable: false });
  return file;
}

/** The verifier labels a runs file lists (one per line; blank lines and # comments ignored). */
export const readVerifierRuns = (text) => new Set(String(text).split('\n').map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean));
