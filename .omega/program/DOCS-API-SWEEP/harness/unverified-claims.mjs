// Scratch: requestClaims enum/default claims that no backend enum/default verifies.
import path from 'node:path';
const ROOT = process.argv[2];
const m = (p) => import(path.join(ROOT, p));
const { readContractPages, loadEvidence, loadViews } = await m('scripts/tools/api-contract-check.mjs');
const { loadBackendSource } = await m('scripts/tools/api-backend-source.mjs');
const { requestsFromReference } = await m('src/lib/api/request-contract.mjs');
const { opKey } = await m('src/lib/api/backend-contract.mjs');
const { fieldAt, applyRequestClaims } = await m('src/lib/api/request-compare.mjs');
const { parseCompactShape } = await m('src/lib/api/contract-compare.mjs');
const b = loadBackendSource({ root: ROOT });
const reqs = requestsFromReference(b.doc);
const ev = loadEvidence(ROOT);
const views = loadViews(ROOT).pages;
let n = 0;
for (const pg of readContractPages(ROOT)) {
  const req = reqs.get(opKey(pg.method, pg.endpoint));
  const e = ev.pages?.[pg.rel] || {};
  let body = e.body ? parseCompactShape(e.body.shape, null) : req?.body;
  if (body) body = applyRequestClaims(body, e.claims?.body || {});
  for (const f of pg.request?.claims || []) {
    let shape;
    if (f.kind === 'body') { const r = body ? fieldAt(body, f.path) : { missing: true }; shape = r.missing ? null : r.shape; }
    else shape = req?.query?.get(f.path) || views[pg.rel]?.queryContract?.parameters?.[f.path] || null;
    const items = shape?.kind === 'array' ? shape.items : null;
    const cited = e.claims?.[f.kind]?.[f.path] || {};
    // suggested and handled lists are cited too (value-lists.mjs compares the prose with them).
    const be = shape?.enum || items?.enum || cited.enum || cited.suggested || cited.handled;
    const bd = shape && Object.prototype.hasOwnProperty.call(shape, 'default') ? shape.default : e.claims?.[f.kind]?.[f.path]?.default;
    const miss = [];
    if (f.claim.enum && !be) miss.push(`enum ${JSON.stringify(f.claim.enum)}`);
    if ('default' in f.claim && bd === undefined) miss.push(`default ${JSON.stringify(f.claim.default)}`);
    if (miss.length) { n++; console.log(`${pg.rel} ${f.kind}.${f.path} [${shape ? shape.kind : 'no-shape'}]: ${miss.join('; ')}`); }
  }
}
console.log('unverified', n);
