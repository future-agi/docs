// Ruling 105 item 4: propose a pathIds evidence entry (model + proofs) for every path parameter of every
// API page, read from the handler's code at the pin. The writer reviews each proposal before it goes into
// src/data/api/backend-evidence.json (apply with --write). Unresolved parameters are printed.
//   node propose-path-ids.mjs <worktree> <future-agi checkout> [--write]
import fs from 'node:fs';
import path from 'node:path';
const [WT, FA] = process.argv.slice(2);
const WRITE = process.argv.includes('--write');
const m = (p) => import(path.join(WT, p));
const { loadBackendSource } = await m('scripts/tools/api-backend-source.mjs');
const { pythonSymbolSource } = await m('src/lib/api/python-source.mjs');
const { handlerReach, topLevelBlocks, classMembers } = await m('src/lib/api/cite-scope.mjs');
const { pathParams } = await m('src/lib/api/path-ids.mjs');
const views = JSON.parse(fs.readFileSync(path.join(WT, 'src/data/api/backend-views.json'), 'utf8')).pages;
const evFile = path.join(WT, 'src/data/api/backend-evidence.json');
const evidence = JSON.parse(fs.readFileSync(evFile, 'utf8'));
const b = loadBackendSource({ git: FA, ref: JSON.parse(fs.readFileSync(path.join(WT, 'src/data/api/backend-views.json'), 'utf8')).commit });
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const out = {};
const unresolved = [];
for (const [rel, v] of Object.entries(views)) {
  const params = pathParams(v.endpoint);
  if (!params.length) continue;
  const text = b.readFile(v.file);
  const [cls, meth] = String(v.symbol).split('.');
  const handler = meth || v.handler;
  const r = handlerReach(text, cls, handler);
  const lines = text.split('\n');
  // Sources of the reached methods, with their symbol names (for proofs).
  const reached = [];
  for (const name of r.reachedMethods) {
    const mm = r.methods.get(name);
    if (mm) reached.push({ symbol: `${mm.owner}.${name}`, source: pythonSymbolSource(text, `${mm.owner}.${name}`) || '' });
  }
  const classSrc = pythonSymbolSource(text, cls) || '';
  const lookupField = /^\s{4}lookup_field\s*=\s*["'](\w+)["']/m.exec(classSrc)?.[1] || null;
  const lookupKwarg = /^\s{4}lookup_url_kwarg\s*=\s*["'](\w+)["']/m.exec(classSrc)?.[1] || null;
  // Top-level functions and classes the handler reaches by name are read too (helpers such as _get_queue).
  for (const name of r.reachedBlocks) {
    if (r.chain.includes(name)) continue;
    const src0 = pythonSymbolSource(text, name);
    if (src0) reached.push({ symbol: name, source: src0 });
  }
  const handlerSrc = pythonSymbolSource(text, `${cls}.${handler}`) || '';
  const sig = /def\s+\w+\(([^)]*)\)/.exec(handlerSrc.replace(/\s+/g, ' '))?.[1] || '';
  for (const p of params) {
    const found = [];
    // The name the code gives the parameter: the page's, or pk when the handler takes pk.
    const sigNames = sig.split(',').map((x) => x.trim().split(/[=:]/)[0].trim()).filter((x) => x && !/^(?:self|request|\*.*)$/.test(x));
    const free = sigNames.filter((x) => !params.includes(x));
    const unmatched = params.filter((x) => !sigNames.includes(x));
    const code = sigNames.includes(p) ? p : free[unmatched.indexOf(p)] || (/\bpk\b/.test(sig) ? 'pk' : p);
    const byId = new RegExp(String.raw`(?<![\w.])(?:id|pk)\s*=\s*${esc(code)}\b`);
    for (const { symbol, source } of reached) {
      const ls = source.split('\n');
      ls.forEach((l, i) => {
        if (!/get_object_or_404\(|\b[A-Z]\w*\.\w*objects\b/.test(l) || /^\s*#/.test(l)) return;
        // The statement from this line until its brackets close (at most 8 lines).
        let depth = 0;
        const win = [];
        for (let j = i; j < Math.min(ls.length, i + 8); j++) {
          win.push(ls[j]);
          for (const ch of ls[j].replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '')) { if ('([{'.includes(ch)) depth++; else if (')]}'.includes(ch)) depth--; }
          if (depth <= 0 && j > i - 1 && !/^\s*\./.test(ls[j + 1] || '')) break;
        }
        const joined = win.join(' ');
        const g = /get_object_or_404\(\s*([A-Z]\w*)\s*,/.exec(joined) || /get_object_or_404\(\s*\w+\(\s*([A-Z]\w*)\.\w*objects/.exec(joined);
        const q = /\b([A-Z]\w*)\.\w*objects\b[^;]*?\b(?:get|filter|get_or_create|select_for_update)\(/.exec(joined);
        const model = g?.[1] || q?.[1];
        if (!model || !byId.test(joined)) return;
        const modelLine = win.find((x) => new RegExp(String.raw`\b${model}\b`).test(x));
        const idLine = win.find((x) => byId.test(x));
        const proof = [];
        if (win[0] !== modelLine) proof.push({ file: v.file, symbol, needle: win[0].trim() });
        proof.push({ file: v.file, symbol, needle: modelLine.trim() });
        if (idLine !== modelLine) proof.push({ file: v.file, symbol, needle: idLine.trim() });
        found.push({ model, proof });
      });
      // A queryset helper: `_request_dataset_queryset(request).filter(id=dataset_id)`, the helper a
      // reached top-level function whose code names Model.objects.
      ls.forEach((l) => {
        const h = new RegExp(String.raw`\b(\w+)\([^()]*\)\s*\.\s*(?:filter|get)\([^)]*(?<![\w.])(?:id|pk)\s*=\s*${esc(code)}\b`).exec(l);
        if (!h) return;
        const helper = reached.find((x) => x.symbol === h[1]);
        const hm = helper ? /^\s*[^#\s].*\b([A-Z]\w*)\.\w*objects\b.*$/m.exec(helper.source) : null;
        if (hm) found.push({ model: hm[1], proof: [{ file: v.file, symbol, needle: l.trim() }, { file: v.file, symbol: h[1], needle: hm[0].trim() }] });
      });
    }
    // The router's lookup kwarg, looked up by get_object.
    // The last path parameter of a detail route or a detail action is the router's lookup kwarg.
    const isKwarg = p === params[params.length - 1] && !sigNames.includes(p) && ['detail', 'action'].includes(v.kind);
    if (!found.length && isKwarg && r.reachedMethods.has('get_object')) {
      const getObj = reached.find((x) => /self\.get_object\(/.test(x.source));
      const qs = /^\s{4}queryset\s*=\s*([A-Z]\w*)\.\w*objects.*$/m.exec(classSrc);
      const gq = r.methods.get('get_queryset');
      const gqSrc = gq ? pythonSymbolSource(text, `${gq.owner}.get_queryset`) : null;
      const gqm = gqSrc ? /^\s*[^#\s].*\b([A-Z]\w*)\.\w*objects\b.*$/m.exec(gqSrc.replace(/("""|''')[\s\S]*?\1/g, (x) => x.replace(/[^\n]/g, ' '))) : null;
      const model = gqm?.[1] || qs?.[1];
      if (model) {
        const proof = [];
        if (getObj) proof.push({ file: v.file, symbol: getObj.symbol, needle: getObj.source.split('\n').find((l) => /self\.get_object\(/.test(l)).trim() });
        if (lookupField) proof.push({ file: v.file, symbol: cls, needle: `lookup_field = "${lookupField}"` });
        if (gqm) proof.push({ file: v.file, symbol: `${gq.owner}.get_queryset`, needle: gqm[0].trim() });
        else proof.push({ file: v.file, symbol: cls, needle: qs[0].trim() });
        found.push({ model, proof, via: 'get_object' });
      }
    }
    const models = [...new Set(found.map((f) => f.model))];
    if (models.length === 1) {
      const f = found[0];
      (out[rel] ||= {})[p] = { model: f.model, why: f.via ? `${cls}.${handler} looks ${p} up with get_object over the class's queryset of ${f.model}.` : `${cls}.${handler} looks ${p} up as a ${f.model}.`, proof: f.proof };
    } else unresolved.push(`${rel} ${p}: ${models.length ? `several models ${models.join(', ')}` : 'no lookup found'} (${v.symbol}, ${v.file})`);
  }
}
console.log(JSON.stringify(out, null, 1));
console.error(`resolved ${Object.values(out).reduce((n, x) => n + Object.keys(x).length, 0)}; unresolved ${unresolved.length}`);
for (const u of unresolved) console.error(`UNRESOLVED ${u}`);
if (WRITE) {
  for (const [rel, ids] of Object.entries(out)) (evidence.pages[rel] ||= {}).pathIds = ids;
  fs.writeFileSync(evFile, JSON.stringify(evidence, null, 2) + '\n');
}
void topLevelBlocks; void classMembers;
