/**
 * The truth ledger, docs-truth/sentences.json: every hand-written sentence an API page may carry,
 * reviewed against backend or frontend code and cited. The gate (truth-gate.mjs) lets a sentence
 * stand only where it is generated (templates.mjs) or listed here for that page and slot.
 *
 *   { "$comment", "repo": "future-agi/future-agi", "commit": "<sha>", "sentences": {
 *       "<sha256 of the normalised sentence>": {
 *         "text": "<the normalised sentence>",
 *         "basis": "reviewed" | "evidence" | "gloss",
 *         "at": ["personas/createpersona.mdx#body.name", ...],       page (under src/pages/docs/api/) # slot
 *         "cite": [{ "file": "futureagi/...", "lines": [a, b], "token": "<text in those lines>", "at"?: [...] }]
 *       } } }
 *
 * `basis` says how the sentence was checked: "reviewed" (a reviewer read the cited lines and they do
 * what the sentence says), "evidence" (the proof src/data/api/backend-evidence.json held for this
 * sentence before ruling 77), or "gloss" (the sentence only names what a field, parameter or
 * response field is, or a title names its endpoint, and the citation is the line that declares or
 * reads it; a gloss stands only in such a slot). Nothing else is an entry.
 *
 * `commit` is the backend commit every citation was read at; it must be the future-agi commit that
 * reference.lock.json pins (the REST Reference data and backend-views.json are read there too).
 * Offline the shape is checked; with the backend's files (--git, --platform) each token must stand
 * within its lines at `commit`, and at any other commit read it must still be in the file (a moved
 * line is a note; `docs-truth.mjs --reanchor` moves the line ranges at a new pin).
 */
import fs from 'node:fs';
import path from 'node:path';
import { normaliseSentence, sentenceHash } from './page-text.mjs';

export const LEDGER_FILE = 'docs-truth/sentences.json';
export const LOCATION = /^[a-z0-9][\w./-]*\.mdx#(?:title|description|note|prose|(?:body|query|path|header|status|response|param|tryit)\.\S+)$/;
const MAX_SPAN = 80;
export const BASES = new Set(['reviewed', 'evidence', 'gloss']);
const GLOSS_SLOT = /#(?:title|(?:body|query|path|header|response|param|tryit)\.\S+)$/;

export function loadLedger(root) {
  const file = path.join(root, LEDGER_FILE);
  if (!fs.existsSync(file)) return { commit: null, sentences: {} };
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Problems with the ledger's own shape: keys, texts, locations and citations (no file reads). */
export function checkLedgerShape(ledger, pinnedCommit) {
  const out = [];
  if (!ledger || typeof ledger.sentences !== 'object') return [`${LEDGER_FILE}: no sentences object`];
  if (pinnedCommit && ledger.commit !== pinnedCommit) out.push(`${LEDGER_FILE}: cites commit ${ledger.commit}, but reference.lock.json pins future-agi ${pinnedCommit}; re-read every citation there (docs-truth.mjs --reanchor) and update commit`);
  for (const [key, e] of Object.entries(ledger.sentences)) {
    const where = `${LEDGER_FILE}: ${key.slice(0, 12)}`;
    if (typeof e?.text !== 'string' || !e.text) { out.push(`${where}: no text`); continue; }
    if (normaliseSentence(e.text) !== e.text) out.push(`${where}: text is not normalised ("${e.text.slice(0, 60)}")`);
    if (sentenceHash(e.text) !== key) out.push(`${where}: key is not the sha256 of "${e.text.slice(0, 60)}"`);
    if (!BASES.has(e.basis)) out.push(`${where}: basis ${JSON.stringify(e.basis)} is not one of ${[...BASES].join(', ')} ("${e.text.slice(0, 60)}" needs a review against the code it cites)`);
    if (e.basis === 'gloss') for (const loc of e.at || []) if (!GLOSS_SLOT.test(loc)) out.push(`${where}: a gloss names a field or an endpoint; ${loc} is not a field or title slot`);
    if (!Array.isArray(e.at) || !e.at.length) out.push(`${where}: no locations (at)`);
    for (const loc of e.at || []) if (!LOCATION.test(loc)) out.push(`${where}: location ${JSON.stringify(loc)} is not page.mdx#slot`);
    if (new Set(e.at || []).size !== (e.at || []).length) out.push(`${where}: a location is listed twice`);
    if (!Array.isArray(e.cite) || !e.cite.length) { out.push(`${where}: no citation`); continue; }
    // A citation without `at` proves the sentence wherever it stands; one with `at` proves it at
    // those locations only (a page-specific fact, such as the handler that sends a 404).
    for (const loc of e.at || []) if (!e.cite.some((c) => !c?.at || c.at.includes(loc))) out.push(`${where}: no citation covers ${loc}`);
    e.cite.forEach((c, i) => {
      const w = `${where} cite ${i}`;
      if (c?.at && (!Array.isArray(c.at) || !c.at.length || c.at.some((l) => !(e.at || []).includes(l)))) out.push(`${w}: at must list locations of this entry`);
      if (!c?.file || typeof c.file !== 'string' || c.file.startsWith('/')) out.push(`${w}: file must be a path from the repository root`);
      const [a, b] = Array.isArray(c?.lines) ? c.lines : [];
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < a) out.push(`${w}: lines must be [first, last], 1-based`);
      else if (b - a > MAX_SPAN) out.push(`${w}: lines ${a}-${b} span more than ${MAX_SPAN} lines; cite the lines that prove it`);
      if (typeof c?.token !== 'string' || !c.token.trim() || c.token.includes('\n')) out.push(`${w}: token must be one line of the cited text`);
    });
  }
  return out;
}

/** The text of lines [a, b] (1-based, inclusive) of a file, or null when the file is shorter. */
export const linesOf = (text, [a, b]) => {
  const all = String(text).split('\n');
  return b > all.length ? null : all.slice(a - 1, b).join('\n');
};

/**
 * Re-read every citation. `atPin(file)` reads the file at the ledger's commit; `atRef(file)`, when
 * the backend read is another commit, reads it there. Returns { problems, notes }.
 */
export function checkCitations(ledger, atPin, atRef = null, refName = null) {
  const problems = [];
  const notes = [];
  const cache = new Map();
  const read = (reader, file, tag) => {
    const k = `${tag}:${file}`;
    if (!cache.has(k)) { try { cache.set(k, reader(file)); } catch { cache.set(k, null); } }
    return cache.get(k);
  };
  let moved = 0;
  for (const [key, e] of Object.entries(ledger.sentences || {})) {
    for (const [i, c] of (e.cite || []).entries()) {
      const where = `${LEDGER_FILE}: "${e.text.slice(0, 50)}" cite ${i} (${c.file}:${c.lines?.join('-')})`;
      const pinned = read(atPin, c.file, 'pin');
      if (pinned === null) { problems.push(`${where}: the file is not in the backend at ${String(ledger.commit).slice(0, 10)}`); continue; }
      const span = linesOf(pinned, c.lines || [1, 0]);
      if (span === null || !span.includes(c.token)) { problems.push(`${where}: ${JSON.stringify(c.token.slice(0, 60))} is not in those lines at ${String(ledger.commit).slice(0, 10)}`); continue; }
      if (!atRef) continue;
      const now = read(atRef, c.file, 'ref');
      if (now === null || !now.includes(c.token)) problems.push(`${where}: ${JSON.stringify(c.token.slice(0, 60))} is gone from ${c.file} at ${refName}; the sentence may no longer be true there`);
      else if (!String(linesOf(now, c.lines) ?? '').includes(c.token)) moved++;
    }
    void key;
  }
  if (moved) notes.push(`${moved} cited token(s) moved to other lines at ${refName} (still in the same file); --reanchor moves the ranges when the pin moves`);
  return { problems, notes };
}

/**
 * Line ranges moved to where each token now stands at a new commit (`read(file)` reads it there):
 * a token found once in the file moves; one found nowhere, or more than once outside its old range,
 * is reported. Returns { ledger, moved, unresolved: [string] }.
 */
export function reanchor(ledger, read, commit) {
  const unresolved = [];
  let moved = 0;
  const cache = new Map();
  const next = { ...ledger, commit, sentences: {} };
  for (const [key, e] of Object.entries(ledger.sentences || {})) {
    const cite = (e.cite || []).map((c) => {
      if (!cache.has(c.file)) { try { cache.set(c.file, read(c.file)); } catch { cache.set(c.file, null); } }
      const text = cache.get(c.file);
      if (text === null) { unresolved.push(`${c.file}: not in the backend at ${commit} ("${e.text.slice(0, 50)}")`); return c; }
      const span = c.lines[1] - c.lines[0];
      if (String(linesOf(text, c.lines) ?? '').includes(c.token)) return c;
      const hits = String(text).split('\n').flatMap((l, i) => (l.includes(c.token) ? [i + 1] : []));
      if (hits.length !== 1) { unresolved.push(`${c.file}: ${JSON.stringify(c.token.slice(0, 50))} found ${hits.length} times ("${e.text.slice(0, 50)}")`); return c; }
      moved++;
      return { ...c, lines: [hits[0], hits[0] + span] };
    });
    next.sentences[key] = { ...e, cite };
  }
  return { ledger: next, moved, unresolved };
}

/** The ledger written back with sorted keys and one location per line, for reviewable diffs. */
export function formatLedger(ledger) {
  const sorted = Object.fromEntries(Object.entries(ledger.sentences).sort(([, a], [, b]) => (a.at[0] || '').localeCompare(b.at[0] || '') || a.text.localeCompare(b.text)));
  return `${JSON.stringify({ ...ledger, sentences: sorted }, null, 1)}\n`;
}
