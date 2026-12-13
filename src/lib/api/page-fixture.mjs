/**
 * Test fixture for the API page checks: every problem the contract gate reports for one committed
 * page with an edit applied, offline (the REST Reference data, backend-views.json, the evidence file
 * and the truth ledger docs-truth/sentences.json), the way scripts/tools/api-contract-check.mjs runs
 * them: the contract compare (checkContracts) and the truth gate (checkApiTruth, an allowlist).
 * Tests import it; the site and the gate do not.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkApiTruth, checkContracts, loadEvidence, loadNav, loadViews } from '../../../scripts/tools/api-contract-check.mjs';
import { loadBackendSource } from '../../../scripts/tools/api-backend-source.mjs';
import { requestsFromReference } from './request-contract.mjs';
import { contractsFromReference, schemaLookupFromReference } from './backend-contract.mjs';
import { readPageContract } from './page-contract.mjs';
import { readPageRequest } from './page-request.mjs';
import { loadLedger } from './truth-ledger.mjs';
import { committedResponseFacts, contractsWithResponseFacts } from './response-serializers.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const API = 'src/pages/docs/api/';

let cached = null;
/** The offline backend, views, evidence and ledger, read once. */
export function backend() {
  if (cached) return cached;
  const b = loadBackendSource({ root: ROOT });
  const views = loadViews(ROOT);
  const lookup = schemaLookupFromReference(b.doc);
  // The committed serializer facts with the evidence's decisions, as the gate applies them.
  const evidence = loadEvidence(ROOT);
  const applied = contractsWithResponseFacts(contractsFromReference(b.doc), lookup, committedResponseFacts(views, evidence));
  cached = {
    contracts: applied.contracts, requests: requestsFromReference(b.doc), lookup, responseLookup: applied.lookup,
    views: views.pages, evidence, ledger: loadLedger(ROOT), nav: loadNav(ROOT),
  };
  return cached;
}

export const pageSource = (rel) => fs.readFileSync(path.join(ROOT, API + rel), 'utf8');

/** Every problem for page `rel` (under src/pages/docs/api/) with its source `text`, as one string. */
export function problemsFor(rel, text, { ledger = null, evidence = null } = {}) {
  const be = backend();
  const file = API + rel;
  const page = { rel: file, ...readPageContract(text, file), request: readPageRequest(text, file) };
  const ev = evidence || be.evidence;
  const pageEvidence = { endpointRefs: ev.endpointRefs, pages: { [file]: ev.pages?.[file] || {} } };
  const contract = checkContracts([page], be.contracts, pageEvidence, null, be.lookup, { requests: be.requests, views: be.views, responseLookup: be.responseLookup }).problems;
  const truth = checkApiTruth({ pages: [page], sources: [{ rel: file, source: text }], requests: be.requests, views: be.views, evidence: ev, lookup: be.lookup, responseLookup: be.responseLookup, ledger: ledger || be.ledger, nav: be.nav, contracts: be.contracts, lossyShapes: true }).problems;
  return [...contract, ...truth].join('\n');
}

/** Problems for page `rel` with `old` replaced by `next` (`old` must stand there exactly once). */
export function edited(rel, old, next, opts) {
  const source = pageSource(rel);
  assert.equal(source.split(old).length, 2, `${rel}: ${String(old).slice(0, 80)}`);
  return problemsFor(rel, source.replace(old, next), opts);
}

/** Problems for the committed page `rel`, unedited ('' when it passes). */
export const committed = (rel, opts) => problemsFor(rel, pageSource(rel), opts);
