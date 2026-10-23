// Every sentence a page carried at <base> and does not carry now, classified by the rule that takes it
// out today (or "unexplained": a sentence the current gate would accept back). Ruling 105 data pass audit.
//   node lost-sweep.mjs <worktree> <base> <decisions.json> <out.json>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [WT, BASE, DEC, OUT] = process.argv.slice(2);
const m = (p) => import(path.join(WT, p));
const { loadBackendSource } = await m('scripts/tools/api-backend-source.mjs');
const { inputsAt } = await m('scripts/tools/docs-truth.mjs');
const { pageSentences } = await m('src/lib/api/page-sentences.mjs');
const { renderTemplates, isTemplateShaped } = await m('src/lib/api/templates.mjs');
const { sentenceHash } = await m('src/lib/api/page-text.mjs');
const { isTautology, tokenClassNames, FIELD_SLOT } = await m('src/lib/api/tautology.mjs');
const { ungroundedWords, isNamingLine } = await m('src/lib/api/gloss-words.mjs');
const { uiSurfaces } = await m('src/lib/api/ui-claims.mjs');
process.chdir(WT);
const git = (args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const oldLedger = JSON.parse(git(['show', `${BASE}:docs-truth/sentences.json`])).sentences;
const views = JSON.parse(fs.readFileSync('src/data/api/backend-views.json', 'utf8')).pages;
const dec = JSON.parse(fs.readFileSync(DEC, 'utf8'));
const drops = new Set(dec.drop || []);
const hand = new Map((dec.handEdits || []).map((h) => [`${h.loc}#${h.text}`, h.why]));
const restored = new Map((dec.restore || []).map((r) => [r.loc, r.text]));
const inputs = inputsAt(WT, loadBackendSource({ root: WT }));
const out = { base: BASE, lost: 0, byRule: {}, unexplained: [] };
for (const pg of inputs.pages) {
  const name = pg.rel.replace('src/pages/docs/api/', '');
  let oldSrc;
  try { oldSrc = git(['show', `${BASE}:${pg.rel}`]); } catch { continue; }
  const now = new Set(pageSentences(pg.source).sentences.map((s) => `${s.slot}\u0000${s.text}`));
  const facts = inputs.factsOf(pg.rel);
  for (const s of pageSentences(oldSrc).sentences) {
    if (now.has(`${s.slot}\u0000${s.text}`)) continue;
    out.lost++;
    const loc = `${name}#${s.slot}`;
    const e = oldLedger[sentenceHash(s.text)];
    const tokens = (e?.cite || []).filter((c) => !c.at || c.at.includes(loc)).map((c) => c.token);
    const f = facts.get(s.slot);
    let rule = null;
    if (f && renderTemplates(f, pg.fields.get(s.slot) || {}).length && isTemplateShaped(s.text, s.slot)) rule = 'template text replaced by the generated sentence';
    else if (restored.has(loc)) rule = 'replaced by the restored text';
    else if (uiSurfaces(s.text).length) rule = 'UI claim';
    else if (FIELD_SLOT.test(s.slot) && isTautology(s.text, s.slot, s.type, [...tokenClassNames(tokens), ...(pg.handlerClass ? [pg.handlerClass] : [])])) rule = 'tautology';
    else if (f?.holds) rule = `hand sentence on a wrapper (${e?.basis || 'unlisted'})`;
    else if (f?.pathId && (!e || e.basis === 'gloss')) rule = 'gloss on a looked-up path parameter';
    else if (isTemplateShaped(s.text, s.slot)) rule = 'path lead with no lookup fact';
    else if (drops.has(`${loc}#${s.text}`)) rule = 'decision: unproven at this location';
    else if (hand.has(`${loc}#${s.text}`)) rule = 'hand edit (decisions.json handEdits)';
    else if (e?.basis === 'gloss' && s.slot !== 'title' && ungroundedWords(s.text, loc, tokens, views[pg.rel] || null).length) rule = 'gloss with an ungrounded word';
    else if (e && e.basis !== 'gloss' && /#(?:body|query|path|header|response|param|tryit)\./.test(`#${s.slot}`) && tokens.length && tokens.every(isNamingLine) && ungroundedWords(s.text, loc, tokens, views[pg.rel] || null).length) rule = 'reviewed, cited to naming lines only';
    if (!rule) { rule = 'unexplained'; out.unexplained.push({ loc, text: s.text, basis: e?.basis || null }); }
    out.byRule[rule] = (out.byRule[rule] || 0) + 1;
  }
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ lost: out.lost, byRule: out.byRule, unexplained: out.unexplained.length }));
