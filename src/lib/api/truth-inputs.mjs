/**
 * What the truth gate (truth-gate.mjs) and the generator (scripts/tools/docs-truth.mjs) read for
 * each API page: its source, the request fields' attributes by slot, and the code facts by slot
 * (field-facts.mjs), from the same backend contract, views and evidence the contract check uses.
 */
import { opKey } from './backend-contract.mjs';
import { pageFacts } from './field-facts.mjs';

/**
 * `contractPages`: api-contract-check's readContractPages; `sources`: readApiSources (every API page,
 * the landing page too); `requests`: request-contract.mjs's Map; `views`: backend-views.json pages;
 * `evidence`: backend-evidence.json. Returns { pages: [{ rel, source, fields }], factsOf, problems }.
 */
export function truthInputs(contractPages, sources, requests, views, evidence, lookup = null) {
  const byRel = new Map(contractPages.map((p) => [p.rel, p]));
  const facts = new Map();
  const problems = [];
  const pages = sources.map(({ rel, source }) => {
    const pg = byRel.get(rel);
    const fields = new Map();
    if (pg?.request) {
      for (const f of pg.request.body || []) fields.set(`body.${f.path}`, f);
      for (const f of pg.request.query || []) fields.set(`query.${f.path}`, f);
      const r = pageFacts(pg, requests?.get(opKey(pg.method, pg.endpoint)), evidence.pages?.[rel] || {}, views?.[rel] || null, lookup);
      facts.set(rel, r.facts);
      for (const p of r.problems) problems.push(`src/data/api/backend-evidence.json: ${rel} ${p}`);
    }
    return { rel, source, fields };
  });
  return { pages, factsOf: (rel) => facts.get(rel) || new Map(), problems };
}
