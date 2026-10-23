// Ruling 105 data pass: take out of the pages (and the ledger) every hand sentence the new gate refuses
// by rule, restore the verdict-named accurate texts from 97e16d97 with their citations, and prune ledger
// locations no page carries. Decisions are data (r105/decisions.json), not judgement in code:
//   keepWrapper   [loc#text]  reviewed sentences kept at a wrapper slot (cardinality, order, paging,
//                             nullness, conditional presence), each re-read against the handler
//   restore       [{ loc, text }]  the 97e16d97 sentence put back at loc (its 97e16d97 entry's cites at loc)
//   reviewTitles  [loc]       title entries turned from gloss to reviewed (a title names its endpoint)
// Drops: a tautology (tautology.mjs), a gloss or unkept reviewed sentence on a wrapper slot, a UI sentence,
// a gloss with an ungrounded word (gloss-words.mjs), a reviewed field sentence cited only to naming lines
// with an ungrounded word. Prints counts; writes pages, docs-truth/sentences.json and r105/clean-log.json.
//   node r105-clean.mjs <worktree> <decisions.json> [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [WT, DEC] = process.argv.slice(2);
const DRY = process.argv.includes('--dry');
const m = (p) => import(path.join(WT, p));
const { loadBackendSource } = await m('scripts/tools/api-backend-source.mjs');
const { inputsAt } = await m('scripts/tools/docs-truth.mjs');
const { pageSentences } = await m('src/lib/api/page-sentences.mjs');
const { renderTemplates, rewritePage, rewriteTryit } = await m('src/lib/api/templates.mjs');
const { sentenceHash, normaliseSentence } = await m('src/lib/api/page-text.mjs');
const { isTautology, tokenClassNames, FIELD_SLOT } = await m('src/lib/api/tautology.mjs');
const { ungroundedWords, isNamingLine } = await m('src/lib/api/gloss-words.mjs');
const { uiSurfaces } = await m('src/lib/api/ui-claims.mjs');
const { responseSections } = await m('src/lib/api/page-contract.mjs');
const { formatLedger } = await m('src/lib/api/truth-ledger.mjs');
process.chdir(WT);
const dec = JSON.parse(fs.readFileSync(DEC, 'utf8'));
const keep = new Set(dec.keepWrapper || []);
const ledgerFile = 'docs-truth/sentences.json';
const ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
const views = JSON.parse(fs.readFileSync('src/data/api/backend-views.json', 'utf8')).pages;
const old = JSON.parse(execFileSync('git', ['show', `97e16d97:${ledgerFile}`], { encoding: 'utf8', maxBuffer: 64 << 20 })).sentences;
const inputs = inputsAt(WT, loadBackendSource({ root: WT }));
const log = { dropped: [], restored: [], titles: [], pruned: 0, entriesRemoved: 0 };
const restoreAt = new Map((dec.restore || []).map((r) => [r.loc, r.text]));
const FIELD = /#(?:body|query|path|header|response|param|tryit)\./;

for (const pg of inputs.pages) {
  const name = pg.rel.replace('src/pages/docs/api/', '');
  const facts = inputs.factsOf(pg.rel);
  const drop = new Map();
  const add = (slot, text, why) => { if (!drop.has(slot)) drop.set(slot, new Set()); drop.get(slot).add(text); log.dropped.push({ loc: `${name}#${slot}`, text, why }); };
  for (const s of pageSentences(pg.source).sentences) {
    const f = facts.get(s.slot);
    if (f && renderTemplates(f, pg.fields.get(s.slot) || {}).includes(s.text)) continue;
    const loc = `${name}#${s.slot}`;
    const e = ledger.sentences[sentenceHash(s.text)];
    const tokens = (e?.cite || []).filter((c) => !c.at || c.at.includes(loc)).map((c) => c.token);
    // At a restore location only the restored text itself is taken out (and put back by gen below); the
    // degraded sentence it replaces goes by the tautology rule, and any other sentence stays. (The first
    // run of this pass took every sentence out of createagentdefinition body.api_key; its two requirement
    // sentences were put back with r105/ops-api-key.json.)
    if (restoreAt.has(loc) && normaliseSentence(restoreAt.get(loc)) === s.text) { add(s.slot, s.text, 'replaced by the restored text'); continue; }
    if (uiSurfaces(s.text).length) { add(s.slot, s.text, 'ui'); continue; }
    if (FIELD_SLOT.test(s.slot) && isTautology(s.text, s.slot, s.type, [...tokenClassNames(tokens), ...(pg.handlerClass ? [pg.handlerClass] : [])])) { add(s.slot, s.text, 'tautology'); continue; }
    if (f?.holds && !keep.has(`${loc}#${s.text}`)) { add(s.slot, s.text, `wrapper (${e?.basis || 'unlisted'})`); continue; }
    if (f?.pathId && e?.basis === 'gloss') { add(s.slot, s.text, 'gloss on a looked-up path parameter'); continue; }
    if ((dec.drop || []).includes(`${loc}#${s.text}`)) { add(s.slot, s.text, 'decision: unproven at this location'); continue; }
    if (!e) continue;
    const view = views[pg.rel] || null;
    if (e.basis === 'gloss' && s.slot !== 'title' && ungroundedWords(s.text, loc, tokens, view).length) { add(s.slot, s.text, 'gloss with an ungrounded word'); continue; }
    if (e.basis !== 'gloss' && FIELD.test(loc) && tokens.length && tokens.every(isNamingLine) && ungroundedWords(s.text, loc, tokens, view).length) { add(s.slot, s.text, 'reviewed, cited to naming lines only'); continue; }
  }
  const restoreHere = (slot) => restoreAt.get(`${name}#${slot}`);
  if (!drop.size && ![...restoreAt.keys()].some((l) => l.startsWith(`${name}#`))) continue;
  const order = { body: [...pg.fields.keys()].filter((k) => k.startsWith('body.')), query: [...pg.fields.keys()].filter((k) => k.startsWith('query.')), response: responseSections(pg.source).flatMap((x) => x.fields.map((f) => `response.${f.path}`)) };
  const gen = (slot) => {
    if (!slot) return null;
    const f = facts.get(slot);
    const sentences = f ? renderTemplates(f, pg.fields.get(slot) || {}) : [];
    const r = restoreHere(slot);
    if (!drop.has(slot) && !r) return null;
    return { sentences: r ? [normaliseSentence(r), ...sentences] : sentences, ignored: Boolean(f?.ignored), slot, drop: drop.get(slot) || new Set() };
  };
  let src = rewritePage(pg.source, (kind, nm, i) => gen(kind === 'path' ? `path.${nm}` : kind === 'header' ? `header.${nm}` : order[kind]?.[i])).source;
  src = rewriteTryit(src, (where, nm) => gen(`tryit.${where}.${nm}`));
  if (!DRY && src !== pg.source) fs.writeFileSync(pg.rel, src);
}

// Restored sentences: the 97e16d97 entry's citations at that location, merged into the current ledger.
for (const { loc, text } of dec.restore || []) {
  const t = normaliseSentence(text);
  const o = old[sentenceHash(t)];
  if (!o) { console.error(`restore: "${t}" was not a 97e16d97 entry`); continue; }
  // The citation: given in the decision (re-read against the handler), or the 97e16d97 entry's at loc.
  const given = (dec.restore.find((r) => r.loc === loc)?.cite) || null;
  const cites = (given || (o.cite || []).filter((c) => !c.at || c.at.includes(loc))).map((c) => ({ file: c.file, lines: c.lines, token: c.token, at: [loc] }));
  const k = sentenceHash(t);
  const cur = ledger.sentences[k] || { text: t, basis: dec.restore.find((r) => r.loc === loc)?.basis || o.basis, at: [], cite: [] };
  if (dec.restore.find((r) => r.loc === loc)?.basis) cur.basis = dec.restore.find((r) => r.loc === loc).basis;
  if (!cur.at.includes(loc)) cur.at.push(loc);
  cur.cite = cur.cite.filter((c) => !(c.at && c.at.length === 1 && c.at[0] === loc));
  cur.cite.push(...cites);
  ledger.sentences[k] = cur;
  log.restored.push({ loc, text: t, basis: o.basis, cites: cites.length });
}
for (const loc of dec.reviewTitles || []) {
  for (const e of Object.values(ledger.sentences)) if (e.at.includes(loc) && e.basis === 'gloss') { e.basis = 'reviewed'; log.titles.push({ loc, text: e.text }); }
}
// Prune: a location whose page no longer carries the sentence at that slot.
if (!DRY) {
  const after = inputsAt(WT, loadBackendSource({ root: WT }));
  const carried = new Set();
  for (const pg of after.pages) for (const s of pageSentences(pg.source).sentences) carried.add(`${sentenceHash(s.text)}@${pg.rel.replace('src/pages/docs/api/', '')}#${s.slot}`);
  for (const [k, e] of Object.entries(ledger.sentences)) {
    const at = e.at.filter((l) => carried.has(`${k}@${l}`));
    log.pruned += e.at.length - at.length;
    if (!at.length) { delete ledger.sentences[k]; log.entriesRemoved++; continue; }
    e.at = at;
    e.cite = e.cite.filter((c) => !c.at || c.at.some((l) => at.includes(l))).map((c) => (c.at ? { ...c, at: c.at.filter((l) => at.includes(l)) } : c));
  }
  fs.writeFileSync(ledgerFile, formatLedger(ledger));
}
const byWhy = {};
for (const d of log.dropped) byWhy[d.why] = (byWhy[d.why] || 0) + 1;
console.log(JSON.stringify({ dropped: log.dropped.length, byWhy, restored: log.restored.length, titles: log.titles.length, pruned: log.pruned, entriesRemoved: log.entriesRemoved }));
if (!DRY) fs.writeFileSync(path.join(path.dirname(DEC), 'clean-log.json'), JSON.stringify(log, null, 1));
