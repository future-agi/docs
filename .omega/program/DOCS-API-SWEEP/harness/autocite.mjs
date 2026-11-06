// Migration aid (ruling 77): candidate citations for every sentence the truth gate refuses.
// It finds where in the backend a page's field is declared or read; it does not judge a sentence.
// Every candidate is reviewed before it enters docs-truth/sentences.json (review.mjs builds it).
//
//   node autocite.mjs <worktree> <future-agi checkout> <out.json>
//
// Reads the backend with `git show <pin>:<path>` (read-only), the pin being reference.lock.json's.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [WT, BE, OUT] = process.argv.slice(2);
const m = (p) => import(path.join(WT, p));
const { inputsAt } = await m('scripts/tools/docs-truth.mjs');
const { loadBackendSource } = await m('scripts/tools/api-backend-source.mjs');
const { pageSentences } = await m('src/lib/api/page-sentences.mjs');
const { renderTemplates } = await m('src/lib/api/templates.mjs');
const { sentenceHash } = await m('src/lib/api/page-text.mjs');
const { pythonSymbolSource } = await m('src/lib/api/python-source.mjs');
const { loadLedger } = await m('src/lib/api/truth-ledger.mjs');

const lock = JSON.parse(fs.readFileSync(path.join(WT, 'reference.lock.json'), 'utf8'));
const PIN = lock.sources['future-agi'].commit;
const files = new Map();
const show = (p) => {
  if (!files.has(p)) { try { files.set(p, execFileSync('git', ['-C', BE, 'show', `${PIN}:${p}`], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })); } catch { files.set(p, null); } }
  return files.get(p);
};
// Class name -> [file] over the backend's Python files.
const classIndex = new Map();
for (const l of execFileSync('git', ['-C', BE, 'grep', '-n', '-E', '^\\s*class [A-Za-z_][A-Za-z0-9_]*', PIN, '--', 'futureagi/*.py'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n')) {
  const mm = /^[^:]+:([^:]+):\d+:\s*class ([A-Za-z_]\w*)/.exec(l);
  if (!mm || /\/tests?\/|test_|migrations\//.test(mm[1])) continue;
  if (!classIndex.has(mm[2])) classIndex.set(mm[2], []);
  classIndex.get(mm[2]).push(mm[1]);
}

/** A region of code: { file, start (1-based line of its first line), lines: [string] }. */
function region(file, symbol) {
  const text = show(file);
  if (text === null) return null;
  if (!symbol) return { file, start: 1, lines: text.split('\n') };
  const src = pythonSymbolSource(text, symbol);
  if (src === null) return null;
  const at = text.indexOf(src);
  return { file, start: text.slice(0, at).split('\n').length, lines: src.split('\n'), symbol };
}
function classRegion(name) {
  for (const f of classIndex.get(name) || []) { const r = region(f, name); if (r) return r; }
  return null;
}
const modelOf = (r) => {
  const mm = r && /class Meta:[\s\S]*?\bmodel\s*=\s*([A-Za-z_]\w*)/.exec(r.lines.join('\n'));
  return mm ? classRegion(mm[1]) : null;
};
const serializersIn = (r) => (r ? [...new Set([...r.lines.join('\n').matchAll(/\b([A-Z]\w*Serializer)\b/g)].map((x) => x[1]))] : []);

function pageRegions(rel, view, ev, op) {
  const out = [];
  const add = (r, kind) => { if (r && !out.some((x) => x.file === r.file && x.start === r.start)) out.push({ ...r, kind }); };
  if (view) {
    const handler = region(view.file, view.symbol);
    add(handler, 'handler');
    const cls = view.handlerFrom && view.handlerFrom.includes(':') ? region(view.handlerFrom.split(':')[0], view.handlerFrom.split(':')[1]) : null;
    for (const name of [...serializersIn(handler), ...serializersIn(cls)]) { const r = classRegion(name); add(r, 'serializer'); add(modelOf(r), 'model'); }
    if (view.validates?.querySerializer) { const r = classRegion(view.validates.querySerializer.replace(/^_Bounded/, '')); add(r, 'serializer'); add(classRegion(view.validates.querySerializer), 'serializer'); }
    if (view.queryContract?.serializer) add(classRegion(view.queryContract.serializer), 'serializer');
    add(cls, 'class');
  }
  for (const def of [op?.requestDef, ...(op?.responseDefs || [])].filter(Boolean)) {
    const r = classRegion(`${def}Serializer`) || classRegion(def);
    add(r, 'serializer');
    add(modelOf(r), 'model');
  }
  // Fallbacks: the view's whole module, then the modules of every serializer it names.
  if (view) {
    const file = region(view.file, null);
    add(file, 'module');
    for (const name of serializersIn(file)) { const r = classRegion(name); add(r, 'serializer2'); add(modelOf(r), 'model2'); }
  }
  const proofs = [];
  const walk = (o) => { if (!o || typeof o !== 'object') return; if (o.file && o.symbol && o.needle) proofs.push(o); for (const v of Object.values(o)) walk(v); };
  walk(ev);
  for (const p of proofs) add(region(p.file, p.symbol), 'proof');
  return out;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function findName(regions, name, kinds = null) {
  const n = esc(name);
  const pats = [
    ['decl', new RegExp(`^\\s*${n}\\s*=\\s*[\\w.]+\\(`)],
    ['key', new RegExp(`["']${n}["']\\s*:`)],
    ['read', new RegExp(`(?:\\.get\\(|\\[)\\s*["']${n}["']`)],
    ['quoted', new RegExp(`["']${n}["']`)],
    ['kwarg', new RegExp(`(?:^|[(,\\s])${n}\\s*=(?!=)`)],
    ['word', new RegExp(`\\b${n}\\b`)],
  ];
  // Near code first (the handler, its serializers and models, the evidence's proofs), then the
  // view's whole module and the serializers it names; within a tier, the strongest pattern wins.
  const FAR = new Set(['module', 'serializer2', 'model2']);
  for (const tier of [regions.filter((r) => !FAR.has(r.kind)), regions.filter((r) => FAR.has(r.kind))]) {
    for (const [how, re] of pats) {
      for (const r of tier) {
        if (kinds && !kinds.includes(r.kind)) continue;
        const i = r.lines.findIndex((l) => re.test(l) && !/^\s*#/.test(l));
        if (i >= 0) return { how: FAR.has(r.kind) ? `${how}-far` : how, kind: r.kind, file: r.file, line: r.start + i, token: r.lines[i].trim().slice(0, 150) };
      }
    }
  }
  return null;
}
// A path parameter: the handler's def line that takes it (the URLconf passes it by that name).
function argLine(regions, name) {
  const re = new RegExp(`^\\s*(?:async\\s+)?def\\s+\\w+\\(self,[^)]*\\b${esc(name)}\\b`);
  for (const r of regions.filter((x) => ['handler', 'class'].includes(x.kind))) {
    const i = r.lines.findIndex((l) => re.test(l));
    if (i >= 0) return { how: 'handler-arg', kind: r.kind, file: r.file, line: r.start + i, token: r.lines[i].trim().slice(0, 150) };
  }
  return null;
}
const STATUS = {
  400: /bad_request|HTTP_400|status=400|ValidationError|raise_exception=True/, 402: /check_ee_feature|FeatureUnavailable|HTTP_402|402/,
  403: /HTTP_403|PermissionDenied|forbidden|status=403/, 404: /not_found|HTTP_404|Http404|get_object_or_404|DoesNotExist|status=404|get_object\(/,
  409: /HTTP_409|conflict|status=409/, 429: /too_many_requests|dataset_add_refusal|HTTP_429/, 500: /internal_server_error|HTTP_500|status=500/,
  202: /HTTP_202|status=202/, 503: /HTTP_503|503/,
};
function findStatus(regions, code) {
  const re = STATUS[code] || new RegExp(`\\b${code}\\b`);
  for (const r of regions.filter((x) => ['handler', 'proof', 'class'].includes(x.kind))) {
    const i = r.lines.findIndex((l) => re.test(l) && !/^\s*#/.test(l));
    if (i >= 0) return { how: 'status', kind: r.kind, file: r.file, line: r.start + i, token: r.lines[i].trim().slice(0, 150) };
  }
  return null;
}

// Review aid: the lines of the page's code that share the most distinctive words with a sentence
// (code spans, numbers, quoted words and longer words), near code first. Shown to the reviewer next
// to the located candidate; a line is only a citation once the reviewer picks it.
const STOP = new Set(['the', 'this', 'that', 'with', 'from', 'when', 'into', 'than', 'then', 'only', 'each', 'every', 'which', 'their', 'there', 'have', 'been', 'will', 'does', 'must', 'also', 'more', 'most', 'other', 'value', 'values', 'field', 'fields', 'returns', 'returned', 'request', 'response', 'object', 'objects', 'string', 'number', 'array', 'list', 'true', 'false', 'null', 'uuid', 'whether', 'used', 'used', 'your', 'about', 'after', 'before', 'where', 'what', 'they', 'them', 'some', 'same', 'such']);
function keywords(text) {
  const out = new Set();
  for (const mm of text.matchAll(/`([^`]+)`/g)) for (const w of mm[1].split(/[^A-Za-z0-9_]+/)) if (w.length >= 3 && !STOP.has(w.toLowerCase())) out.add(w.toLowerCase());
  for (const w of text.replace(/`[^`]*`/g, ' ').split(/[^A-Za-z0-9_]+/)) if ((w.length >= 4 || /^\d+$/.test(w)) && !STOP.has(w.toLowerCase())) out.add(w.toLowerCase().replace(/(?:ies)$/, 'y').replace(/(?:es|s)$/, ''));
  return [...out];
}
function alternatives(regions, text, skip) {
  const kws = keywords(text);
  if (!kws.length) return [];
  const FAR = new Set(['module', 'serializer2', 'model2']);
  const seen = new Set(skip ? [`${skip.file}:${skip.line}`] : []);
  const scored = [];
  for (const r of regions) {
    r.lines.forEach((l, i) => {
      const t = l.trim();
      if (!t || t.startsWith('#') || t.length < 6) return;
      const low = t.toLowerCase();
      const hits = kws.filter((k) => low.includes(k)).length;
      if (!hits) return;
      const key = `${r.file}:${r.start + i}`;
      if (seen.has(key)) return;
      seen.add(key);
      scored.push({ score: hits + (FAR.has(r.kind) ? 0 : 0.5) + (/["']/.test(t) ? 0.25 : 0), file: r.file, line: r.start + i, token: t.slice(0, 160) });
    });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 3).map(({ file, line, token }) => ({ file, line, token }));
}

const pagination = region('futureagi/tfc/utils/pagination.py', 'ExtendedPageNumberPagination');
const pline = (re) => { const i = pagination.lines.findIndex((l) => re.test(l)); return { how: 'pagination', kind: 'pagination', file: pagination.file, line: pagination.start + i, token: pagination.lines[i].trim() }; };
const PAGINATION = {
  count: pline(/super\(\)\.get_paginated_response/), next: pline(/super\(\)\.get_paginated_response/), previous: pline(/super\(\)\.get_paginated_response/), results: pline(/super\(\)\.get_paginated_response/),
  total_pages: pline(/"total_pages"/), current_page: pline(/"current_page"/),
};
const b = loadBackendSource({ root: WT });
const inputs = inputsAt(WT, b);
const views = JSON.parse(fs.readFileSync(path.join(WT, 'src/data/api/backend-views.json'), 'utf8')).pages;
const evidence = JSON.parse(fs.readFileSync(path.join(WT, 'src/data/api/backend-evidence.json'), 'utf8'));
const opDefs = new Map();
for (const s of b.doc.symbols || []) {
  if (s.kind !== 'operation' || !s.rest?.path) continue;
  const ref = (x) => /schemas\/([A-Za-z_]\w*)$/.exec(x?.schema?.refs?.[0]?.target || '')?.[1] || null;
  opDefs.set(`${s.rest.method.toUpperCase()} ${s.rest.path}`, { requestDef: ref(s.rest.requestBody), responseDefs: (s.rest.responses || []).filter((r) => /^2/.test(String(r.status))).map(ref).filter(Boolean) });
}
// Sentence-bound proofs the evidence file already held (requirements, uiClaims, statusConditions):
// each proof (file, symbol, needle) resolved to the line its needle's first line stands on.
const { normaliseSentence } = await m('src/lib/api/page-text.mjs');
const harvest = new Map();
function resolveProof(pr) {
  const r = region(pr.file, pr.symbol || null);
  if (!r) return null;
  const first = String(pr.needle).split('\n')[0].trim();
  const i = r.lines.findIndex((l) => l.includes(first));
  return i < 0 ? null : { how: 'harvest', kind: 'evidence', file: r.file, line: r.start + i, token: r.lines[i].trim().slice(0, 200) };
}
const addHarvest = (text, proofs, why) => {
  const key = normaliseSentence(text);
  for (const pr of proofs || []) { const c = resolveProof(pr); if (c) { if (!harvest.has(key)) harvest.set(key, []); harvest.get(key).push({ ...c, why }); } }
};
for (const u of evidence.uiClaims || []) addHarvest(u.text, u.proof, u.why);
for (const pgEv of Object.values(evidence.pages || {})) {
  if (pgEv.requirements) for (const t of pgEv.requirements.sentences || []) addHarvest(t, pgEv.requirements.proof, pgEv.requirements.why);
  for (const scope of ['body', 'query']) for (const c of Object.values(pgEv.claims?.[scope] || {})) for (const t of c.requirements || []) addHarvest(t, c.proof, c.why);
  for (const c of Object.values(pgEv.statusConditions || {})) for (const t of c.sentences || []) addHarvest(t, c.proof, c.why);
}
const ledger = loadLedger(WT);
const rows = new Map();
for (const pg of inputs.pages) {
  const name = pg.rel.replace(/^src\/pages\/docs\/api\//, '');
  const view = views[pg.rel] || null;
  const op = view ? opDefs.get(`${view.method} ${view.endpoint}`) : null;
  const regions = pageRegions(pg.rel, view, evidence.pages?.[pg.rel] || {}, op);
  const facts = inputs.factsOf(pg.rel);
  for (const s of pageSentences(pg.source).sentences) {
    const f = facts.get(s.slot);
    if (f && renderTemplates(f, pg.fields.get(s.slot)).includes(s.text)) continue;
    const key = sentenceHash(s.text);
    const loc = `${name}#${s.slot}`;
    if (ledger.sentences?.[key]?.at?.includes(loc)) continue;
    let cand = null;
    const [kind, ...rest] = s.slot.split('.');
    const leaf = rest.length ? rest[rest.length - 1] : null;
    if (kind === 'response' && PAGINATION[leaf] && regions.some((x) => x.lines.some((l) => /ExtendedPageNumberPagination|paginate_queryset/.test(l)))) cand = PAGINATION[leaf];
    else if ((kind === 'path' || s.slot.startsWith('tryit.path.')) && leaf && argLine(regions, leaf)) cand = argLine(regions, leaf);
    else if (['body', 'query', 'response', 'path', 'tryit'].includes(kind) && leaf) cand = findName(regions, leaf, kind === 'response' ? ['serializer', 'model', 'proof', 'handler', 'serializer2', 'model2', 'module'] : null);
    else if (kind === 'status') cand = findStatus(regions, Number(leaf));
    else if (['title', 'description'].includes(kind) && view) {
      const r = regions.find((x) => x.kind === 'handler');
      const d = r ? Math.max(0, r.lines.findIndex((l) => /^\s*(?:async\s+)?def\s/.test(l))) : 0;
      if (r) cand = { how: 'handler', kind: 'handler', file: r.file, line: r.start + d, token: r.lines[d].trim() };
    }
    if (!rows.has(key)) rows.set(key, { key, text: s.text, at: [], cands: [] });
    const row = rows.get(key);
    if (!row.at.includes(loc)) row.at.push(loc);
    const h = harvest.get(s.text);
    if (h) row.harvest = h;
    // pageLine: where the sentence stands on the page (a drop edits that line); line: the cited code line.
    row.cands.push({ loc, pageLine: s.line, ...(cand || { how: 'none', line: null }) });
    if (!row.alts) row.alts = alternatives(regions, s.text, cand);
  }
}
fs.writeFileSync(OUT, JSON.stringify([...rows.values()], null, 1));
const c = {};
for (const r of rows.values()) for (const x of r.cands) c[x.how] = (c[x.how] || 0) + 1;
console.log(`${rows.size} sentences, ${[...rows.values()].reduce((n, r) => n + r.at.length, 0)} placements`, c);
