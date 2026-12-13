/**
 * What the truth gate (truth-gate.mjs) and the generator (scripts/tools/docs-truth.mjs) read for
 * each API page: its source, the request fields' attributes by slot, the handler's class, and the
 * code facts by slot, from the same backend contract, views and evidence the contract check uses:
 * request fields (field-facts.mjs), wrapper Response fields (response-holds.mjs) and path parameters
 * the handler looks up by (path-ids.mjs).
 */
import { opKey } from './backend-contract.mjs';
import { pageFacts } from './field-facts.mjs';
import { evidenceChildProblems, pageResponseShape, responseHoldsFacts } from './response-holds.mjs';
import { evidencePresenceProblems } from './evidence-presence.mjs';
import { checkPathIdEntries, pathIdFacts } from './path-ids.mjs';

/**
 * `contractPages`: api-contract-check's readContractPages; `sources`: readApiSources (every API page,
 * the landing page too); `requests`: request-contract.mjs's Map; `views`: backend-views.json pages;
 * `evidence`: backend-evidence.json; `contracts`: backend-contract.mjs's Map (for the response
 * shapes, with response-serializers.mjs facts applied); `lossyShapes`: those come from the REST
 * Reference data (see response-holds.mjs); `responseLookup`: the schema lookup for response shapes
 * (the facts applied; `lookup` stays the declared one, for request bodies). Returns { pages: [{ rel,
 * source, fields, handlerClass }], factsOf, problems }.
 */
export function truthInputs(contractPages, sources, requests, views, evidence, lookup = null, contracts = null, { lossyShapes = false, responseLookup = lookup } = {}) {
  const byRel = new Map(contractPages.map((p) => [p.rel, p]));
  const facts = new Map();
  const problems = [];
  const pages = sources.map(({ rel, source }) => {
    const pg = byRel.get(rel);
    const fields = new Map();
    const ev = evidence.pages?.[rel] || {};
    const f = new Map();
    if (pg?.request) {
      for (const x of pg.request.body || []) fields.set(`body.${x.path}`, x);
      for (const x of pg.request.query || []) fields.set(`query.${x.path}`, x);
      const r = pageFacts(pg, requests?.get(opKey(pg.method, pg.endpoint)), ev, views?.[rel] || null, lookup);
      for (const [k, v] of r.facts) f.set(k, v);
      for (const p of r.problems) problems.push(`src/data/api/backend-evidence.json: ${rel} ${p}`);
    }
    if (pg) {
      const root = pageResponseShape(pg, contracts?.get(opKey(pg.method, pg.endpoint)), ev, responseLookup);
      for (const [k, v] of responseHoldsFacts(pg.sections, root, lossyShapes)) f.set(k, { ...(f.get(k) || {}), ...v });
      problems.push(...evidenceChildProblems(rel, ev.response, undefined, responseLookup));
      // Offline: each key documented as always sent names its builder (the return rule runs under --git,
      // in api-contract-check's checkEvidence).
      problems.push(...evidencePresenceProblems(rel, ev.response, null, undefined, responseLookup));
      problems.push(...checkPathIdEntries(rel, ev.pathIds, pg.endpoint, undefined, views?.[rel] || null));
      for (const [k, v] of pathIdFacts(ev.pathIds)) f.set(k, { ...(f.get(k) || {}), ...v });
    }
    facts.set(rel, f);
    const symbol = String(views?.[rel]?.symbol || '');
    return { rel, source, fields, handlerClass: symbol ? symbol.split('.')[0] : null };
  });
  return { pages, factsOf: (rel) => facts.get(rel) || new Map(), problems };
}
