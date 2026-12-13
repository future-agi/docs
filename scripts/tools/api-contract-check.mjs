#!/usr/bin/env node
/**
 * api-contract-check.mjs: every API endpoint page says what the backend does. Per page it compares
 * with the backend: the query parameters (only ones the view accepts), the request body fields
 * (names, nesting, required flags, types, read-only fields) and the body Try it sends, the content
 * type, the authentication headers and whether they are required, every status code the page names,
 * and the response (status, body shape, field types, the Response section's fields). Every sentence
 * a reader sees on an API page passes the truth gate (src/lib/api/truth-gate.mjs, an allowlist): it is
 * generated from code facts by the reference generator (templates.mjs: value lists, defaults, max
 * lengths, ignored fields), or it is in the ledger docs-truth/sentences.json for that page and slot
 * with a code citation (truth-ledger.mjs) re-read under --git. The ranges prose states and the Try it
 * sample are compared with the validators too (src/lib/api/prose-claims.mjs). Ruling 138: a response
 * key the code does not provably always send carries the generated "May be absent or null." (the fill
 * rule's keys, response-keys.mjs, "Always included; may be null."), and no ledger sentence ties a
 * key's presence to a condition unless its entry names a backend test that drives both branches
 * (presence-claims.mjs; the test is re-read under --git). No ledger sentence lists the keys of a
 * response field's entries or object, or names another unit than the `len(x)` its count cites
 * (entry-keys.mjs): those keys come from the generator over a declared shape.
 * A code example sends only the query parameters, and reads only the keys, the page documents
 * (code-examples.mjs).
 * api-route-check covers the method, the path and the path parameters with their types.
 *
 * Backend sources (scripts/tools/api-backend-source.mjs): the platform swagger, which drf-yasg
 * generates from the Django views and their request/response serializers (backend-contract.mjs,
 * request-contract.mjs), and the Django URLconf, which names the view behind each page and its
 * permission classes (django-urls.mjs, committed as src/data/api/backend-views.json). Where the
 * swagger does not say what the view does, src/data/api/backend-evidence.json holds a per-page
 * exception citing the view code that proves it (a query parameter a view reads itself, a response
 * it builds differently, a body its swagger omits, a status code it sends or does not send, the
 * values or range a validate_* method enforces). Every citation is a file, a Class.method and a
 * string that must occur in that method's source; a value list can also cite the Django choices
 * class it comes from (`choices`), which is re-read and compared value by value.
 *
 * With --git or --platform the check reads those files: it fails when a cited string is gone, and
 * resolves every page's view again from that backend and compares with that. backend-views.json is
 * resolved at the commit the REST Reference data is (reference.lock.json): at that commit a
 * difference from it is a problem, at any other commit it is printed as a note (--write-views,
 * with --git at the Reference commit, rewrites it). Without them (the default, offline, as in CI)
 * it compares with the committed REST Reference data and backend-views.json, fails when their
 * commits differ, and the summary says the citations were not re-read.
 *
 *   node scripts/tools/api-contract-check.mjs [--swagger f | --platform d | --git repo [--ref r]] [--write-views]
 *     [--require-independent [--verifier-runs file]]
 *
 * --require-independent fails every ledger entry no verifier: review covers (ledger-review.mjs); with
 * --verifier-runs only the labels that file lists count.
 *
 * Exit 0 clean, 1 on any problem (each is printed), 2 when there is nothing to compare or the
 * command line is wrong.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { API_PAGES_DIR } from '../../src/lib/api/page-methods.mjs';
import { readPageContract } from '../../src/lib/api/page-contract.mjs';
import { readPageRequest } from '../../src/lib/api/page-request.mjs';
import {
  contractsFromReference, contractsFromSwagger, opKey, schemaLookupFromReference, schemaLookupFromSwagger,
} from '../../src/lib/api/backend-contract.mjs';
import { requestsFromReference, requestsFromSwagger } from '../../src/lib/api/request-contract.mjs';
import { comparePage, parseCompactShape } from '../../src/lib/api/contract-compare.mjs';
import { compareRequest } from '../../src/lib/api/request-compare.mjs';
import { VIEWS_FILE, authOf, checkViewsFile, diffViews, resolvePageViews } from '../../src/lib/api/backend-views.mjs';
import { checkLandingSource } from '../../src/lib/api/landing-page.mjs';
import { checkReviews, loadReviews, readVerifierRuns } from '../../src/lib/api/ledger-review.mjs';
import { contractsWithResponseFacts, responseSerializerFacts } from '../../src/lib/api/response-serializers.mjs';
import { pathParams } from '../../src/lib/api/path-ids.mjs';
import { choiceValues, pythonSymbolSource } from '../../src/lib/api/python-source.mjs';
import { checkHandled } from '../../src/lib/api/value-lists.mjs';
import { truthInputs } from '../../src/lib/api/truth-inputs.mjs';
import { checkTruth } from '../../src/lib/api/truth-gate.mjs';
import { LEDGER_FILE, checkCitations, checkLedgerShape, loadLedger } from '../../src/lib/api/truth-ledger.mjs';
import { checkClaimWords } from '../../src/lib/api/claim-words.mjs';
import { checkGlossWords } from '../../src/lib/api/gloss-words.mjs';
import { checkUiClaims } from '../../src/lib/api/ui-claims.mjs';
import { checkPresenceClaims } from '../../src/lib/api/presence-claims.mjs';
import { checkEntryKeys } from '../../src/lib/api/entry-keys.mjs';
import { codeExampleProblems } from '../../src/lib/api/code-examples.mjs';
import { evidencePresenceProblems } from '../../src/lib/api/evidence-presence.mjs';
import { checkCiteScope } from '../../src/lib/api/cite-scope.mjs';
import { apiNavGroups, shownTextProblems } from '../../src/lib/api/shown-text.mjs';
import { pageMarkupProblems } from '../../src/lib/api/page-markup.mjs';
import { checkEndpointRefs, checkRefEntries } from '../../src/lib/api/endpoint-refs.mjs';
import { checkConditionEntries, checkStatusConditions } from '../../src/lib/api/status-claims.mjs';
import { REPO, argvProblems, loadBackendSource, sourceOptionsFromArgv } from './api-backend-source.mjs';

export const EVIDENCE_FILE = 'src/data/api/backend-evidence.json';
export { pythonSymbolSource, checkLandingSource };

/** Every endpoint page under `root`: [{ rel, ...readPageContract, request: readPageRequest }]. */
export function readContractPages(root = REPO) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!/\.mdx?$/.test(e.name)) continue;
      const rel = path.relative(root, full).split(path.sep).join('/');
      const text = fs.readFileSync(full, 'utf8');
      const pg = readPageContract(text, rel);
      if (pg) out.push({ rel, ...pg, request: readPageRequest(text, rel) });
    }
  };
  walk(path.join(root, API_PAGES_DIR));
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/**
 * A claim's `enum` taken from a Django choices class (`choices: { file, symbol }`, symbol "Class" or
 * "Outer.Inner"): with the backend's files, the class's values must equal the enum.
 */
export function checkChoices(where, claim, readFile) {
  const c = claim.choices;
  if (!c?.file || !c?.symbol) return [`${where}: choices needs file and symbol`];
  const list = Array.isArray(claim.enum) ? claim.enum : Array.isArray(claim.suggested) ? claim.suggested : null;
  if (!list) return [`${where}: choices needs the enum or the suggested values it proves`];
  if (!readFile) return [];
  let text;
  try { text = readFile(c.file); } catch { return [`${where}: ${c.file} is not in the backend`]; }
  const values = choiceValues(text, c.symbol);
  if (values === null) return [`${where}: ${c.symbol} is not a choices class in ${c.file}`];
  const same = values.length === list.length && values.every((v) => list.includes(v));
  return same ? [] : [`${where}: ${c.file} ${c.symbol} now has ${values.join(', ')}; the evidence says ${list.join(', ')}`];
}

/** Problems in the evidence file itself: unknown pages, stale entries, malformed shapes, gone code. */
export function checkEvidence(evidence, pages, readFile, lookup = null) {
  const out = [];
  const byRel = new Map(pages.map((p) => [p.rel, p]));
  const proofs = (where, list) => {
    if (!Array.isArray(list) || !list.length) { out.push(`${where}: no proof`); return; }
    for (const pr of list) {
      if (!pr?.file || !pr?.symbol || !pr?.needle) { out.push(`${where}: a proof needs file, symbol and needle`); continue; }
      if (!readFile) continue;
      let text;
      try { text = readFile(pr.file); } catch { out.push(`${where}: ${pr.file} is not in the backend`); continue; }
      const src = pythonSymbolSource(text, pr.symbol);
      if (src === null) out.push(`${where}: ${pr.symbol} is not in ${pr.file}`);
      else if (!src.includes(pr.needle)) out.push(`${where}: ${pr.file} ${pr.symbol} no longer contains ${JSON.stringify(pr.needle)}`);
    }
  };
  out.push(...checkRefEntries(evidence.endpointRefs, EVIDENCE_FILE));
  for (const [ref, e] of Object.entries(evidence.endpointRefs || {})) {
    proofs(`${EVIDENCE_FILE}: endpointRefs ${ref}`, e?.proof);
    for (const [key, pr] of Object.entries(e?.keys || {})) proofs(`${EVIDENCE_FILE}: endpointRefs ${ref} key ${key}`, [pr]);
  }
  for (const [rel, ev] of Object.entries(evidence.pages || {})) {
    const page = byRel.get(rel);
    if (!page) { out.push(`${EVIDENCE_FILE}: ${rel} is not an endpoint page`); continue; }
    for (const [name, q] of Object.entries(ev.query || {})) {
      if (!page.query.includes(name)) out.push(`${EVIDENCE_FILE}: ${rel} query ${name}: the page does not document it`);
      proofs(`${EVIDENCE_FILE}: ${rel} query ${name}`, q.proof);
    }
    if (ev.response) {
      try { parseCompactShape(ev.response.shape, lookup); } catch (e) { out.push(`${EVIDENCE_FILE}: ${rel} response: ${e.message}`); }
      if (!Number.isInteger(ev.response.status)) out.push(`${EVIDENCE_FILE}: ${rel} response: status must be an integer`);
      proofs(`${EVIDENCE_FILE}: ${rel} response`, ev.response.proof);
      // The return rule (ruling 138 on code-cited shapes): with the backend's files, every key the shape
      // documents as always sent is in every success return of its builder, and every key a return
      // surely builds is in the shape (offline, truth-inputs.mjs checks the marks' form).
      if (readFile) out.push(...evidencePresenceProblems(rel, ev.response, readFile, undefined, lookup).filter((p) => !/names no builder|maybe must be|maybe names|builder must be|is cited by no proof/.test(p)));
    }
    if (ev.body) {
      try { parseCompactShape(ev.body.shape, lookup); } catch (e) { out.push(`${EVIDENCE_FILE}: ${rel} body: ${e.message}`); }
      if (!ev.body.why) out.push(`${EVIDENCE_FILE}: ${rel} body: no why`);
      if ('multipart' in ev.body && typeof ev.body.multipart !== 'boolean') out.push(`${EVIDENCE_FILE}: ${rel} body: multipart must be true or false`);
      proofs(`${EVIDENCE_FILE}: ${rel} body`, ev.body.proof);
    }
    for (const [scope, claims] of Object.entries(ev.claims || {})) {
      const fields = scope === 'body' ? page.request?.body || [] : scope === 'query' ? page.request?.query || [] : null;
      const known = fields ? new Set(fields.map((field) => field.path)) : null;
      if (!known) { out.push(`${EVIDENCE_FILE}: ${rel} claims ${scope}: expected body or query`); continue; }
      for (const [field, claim] of Object.entries(claims || {})) {
        const where = `${EVIDENCE_FILE}: ${rel} claims ${scope}.${field}`;
        if (!known.has(field)) out.push(`${where}: the page does not document this field`);
        if (!claim || typeof claim !== 'object') { out.push(`${where}: claim must be an object`); continue; }
        if (!claim.why) out.push(`${where}: no why`);
        if ('required' in claim && typeof claim.required !== 'boolean') out.push(`${where}: required must be true or false`);
        if ('enum' in claim && (!Array.isArray(claim.enum) || !claim.enum.length)) out.push(`${where}: enum must be a non-empty array`);
        // An enum with no choices class is an inline list (choices=[...]): every value must be quoted in a
        // proof needle, so --git re-reads each one (None for null).
        if (Array.isArray(claim.enum) && !claim.choices) {
          const needles = (claim.proof || []).map((p) => String(p?.needle || ''));
          for (const v of claim.enum) {
            const said = v === null ? needles.some((n) => /\bNone\b/.test(n)) : needles.some((n) => n.includes(`"${v}"`) || n.includes(`'${v}'`) || (typeof v !== 'string' && new RegExp(`\\b${v}\\b`).test(n)));
            if (!said) out.push(`${where}: enum value ${JSON.stringify(v)} is not quoted in any proof needle (cite the choices class, or the line that lists it)`);
          }
        }
        if ('suggested' in claim && (!Array.isArray(claim.suggested) || !claim.suggested.length)) out.push(`${where}: suggested must be a non-empty array`);
        if ('suggested' in claim && !claim.choices) out.push(`${where}: suggested needs the choices class it comes from`);
        if ('minItems' in claim && !Number.isInteger(claim.minItems)) out.push(`${where}: minItems must be an integer`);
        if ('read' in claim && claim.read !== true) out.push(`${where}: read must be true (a field nothing reads is removed or said to be ignored)`);
        if ('handled' in claim) out.push(...checkHandled(where, claim));
        if ('ignored' in claim && claim.ignored !== true) out.push(`${where}: ignored must be true (a field the handler reads has no ignored claim)`);
        if ('use' in claim && typeof claim.use !== 'string') out.push(`${where}: use must name the documented field that carries the value`);
        for (const bound of ['minimum', 'maximum', 'minLength', 'maxLength']) if (bound in claim && typeof claim[bound] !== 'number') out.push(`${where}: ${bound} must be a number`);
        if (claim.rule && typeof claim.rule !== 'string') out.push(`${where}: rule must be a string`);
        if ('pattern' in claim) { try { new RegExp(claim.pattern); } catch { out.push(`${where}: pattern must be a regular expression`); } }
        if (claim.choices) out.push(...checkChoices(where, claim, readFile));
        proofs(where, claim.proof);
      }
    }
    for (const [param, e] of Object.entries(ev.pathIds || {})) {
      if (!pathParams(page.endpoint).includes(param)) continue;
      proofs(`${EVIDENCE_FILE}: ${rel} pathIds ${param}`, e?.proof);
    }
    if (ev.statusConditions) {
      out.push(...checkConditionEntries(`${EVIDENCE_FILE}: ${rel}`, ev.statusConditions));
      for (const [code, c] of Object.entries(ev.statusConditions)) proofs(`${EVIDENCE_FILE}: ${rel} statusConditions ${code}`, c?.proof);
    }
    for (const [code, s] of Object.entries(ev.statuses || {})) {
      const where = `${EVIDENCE_FILE}: ${rel} status ${code}`;
      if (!/^\d{3}$/.test(code)) out.push(`${where}: not a status code`);
      if (typeof s?.sent !== 'boolean') out.push(`${where}: sent must be true or false`);
      if (!s?.why) out.push(`${where}: no why`);
      if (s?.sent === true && page.request && !page.request.statuses.includes(Number(code))) out.push(`${where}: the page does not name it`);
      proofs(where, s?.proof);
    }
  }
  return out;
}

/**
 * Compare every page; returns { pages, checked, problems, verified }. `requests` (request-contract.mjs)
 * and `views` (the backend-views.json entries) add the request, authentication and status checks.
 */
export function checkContracts(pages, contracts, evidence, readFile = null, lookup = null, extra = {}) {
  const { requests = null, views = null, responseLookup = lookup } = extra;
  const problems = checkEvidence(evidence, pages, readFile, lookup);
  let checked = 0;
  for (const pg of pages) {
    const key = opKey(pg.method, pg.endpoint);
    const op = contracts.get(key);
    if (!op) { problems.push(`${pg.rel}: no backend operation ${key}, so nothing on the page was compared (api-route-check names the route problem)`); continue; }
    checked++;
    if (pg.paramError) problems.push(`${pg.rel}: the parameters prop does not evaluate (${pg.paramError})`);
    const ev = evidence.pages?.[pg.rel] || {};
    let found = [];
    let view = null;
    try { view = views?.[pg.rel] ? { ...views[pg.rel], auth: authOf(views[pg.rel]) } : null; } catch (e) { found.push(`authentication: ${e.message}`); }
    try { found.push(...comparePage(pg, op, ev, responseLookup, view)); } catch (e) { found.push(`evidence: ${e.message}`); }
    if (requests) {
      try { found.push(...compareRequest(pg.request, requests.get(key), ev, view, lookup)); } catch (e) { found.push(`evidence: ${e.message}`); }
    }
    for (const p of found) problems.push(`${pg.rel}: ${p}`);
  }
  // Sentences that name another endpoint (endpoint-refs.mjs), and endpointRefs no page uses.
  const usedRefs = new Set();
  for (const pg of pages) {
    if (!pg.request?.source) continue;
    const r = checkEndpointRefs({ rel: pg.rel, source: pg.request.source, request: pg.request }, contracts, evidence.endpointRefs, evidence.pages?.[pg.rel]?.claims);
    problems.push(...r.problems);
    for (const u of r.used) usedRefs.add(u);
    const fields = new Set([...(pg.request.body || []), ...(pg.request.query || [])].map((f) => f.path));
    problems.push(...checkStatusConditions(pg.rel, pg.request.source, fields, evidence.pages?.[pg.rel]?.statusConditions));
    // Code examples name only the query parameters and keys the page documents (code-examples.mjs).
    problems.push(...codeExampleProblems({ rel: pg.rel, source: pg.request.source, endpoint: pg.endpoint, query: [...pg.query, ...(pg.proseQuery || [])], example: pg.example?.present && !pg.example?.error ? pg.example.value : undefined }));
  }
  if (pages.length > 1) for (const ref of Object.keys(evidence.endpointRefs || {})) if (!usedRefs.has(ref)) problems.push(`${EVIDENCE_FILE}: endpointRefs ${ref} is on no API page`);
  return { pages: pages.length, checked, problems, verified: Boolean(readFile) };
}

/**
 * The truth gate (truth-gate.mjs, an allowlist) over every API page, and the ledger's own shape:
 * every sentence a reader sees is generated from code facts or a cited ledger sentence for its page
 * and slot; the text it shows outside sentences (attribute values, code block titles, card titles)
 * comes from a fixed set or the navigation (shown-text.mjs); and a ledger sentence's units, bounds and
 * emptiness claims are cited where they are computed (claim-words.mjs). `pages`: readContractPages;
 * `sources`: readApiSources; `pin`: the future-agi commit reference.lock.json pins (the ledger's
 * citations are read there); `nav`: apiNavGroups of src/lib/navigation.ts. Returns { problems, stats }.
 */
export function checkApiTruth({ pages, sources, requests, views, evidence, lookup = null, responseLookup = lookup, ledger, pin = null, nav = null, contracts = null, reviews = null, requireIndependent = false, verifierRuns = null, lossyShapes = false }) {
  const inputs = truthInputs(pages, sources, requests, views || {}, evidence, lookup, contracts, { lossyShapes, responseLookup });
  const rv = reviews ? checkReviews(ledger, reviews, { requireIndependent, verifierRuns }) : { problems: [], stats: null };
  const r = checkTruth(inputs.pages, inputs.factsOf, ledger);
  const shown = sources.flatMap(({ rel, source }) => [...shownTextProblems(rel, source, nav), ...pageMarkupProblems(rel, source)]);
  return { problems: [...inputs.problems, ...checkLedgerShape(ledger, pin), ...checkClaimWords(ledger), ...checkGlossWords(ledger, views || {}), ...checkUiClaims(ledger), ...checkPresenceClaims(ledger), ...checkEntryKeys(ledger), ...rv.problems, ...r.problems, ...shown], stats: { ...r.stats, reviews: rv.stats } };
}

export const NAV_FILE = 'src/lib/navigation.ts';
/** The rendered API navigation groups (href -> group title). */
export const loadNav = (root = REPO) => apiNavGroups(fs.readFileSync(path.join(root, NAV_FILE), 'utf8'));

export function loadEvidence(root = REPO) {
  return JSON.parse(fs.readFileSync(path.join(root, EVIDENCE_FILE), 'utf8'));
}

export function loadViews(root = REPO) {
  return JSON.parse(fs.readFileSync(path.join(root, VIEWS_FILE), 'utf8'));
}

export function checkLandingPage(root = REPO, views = null) {
  const file = path.join(root, 'src/pages/docs/api/index.mdx');
  return checkLandingSource(fs.readFileSync(file, 'utf8'), path.relative(root, file), views);
}

/** Every page under the API docs (endpoint pages and the landing page): [{ rel, source }]. */
export function readApiSources(root = REPO) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.mdx?$/.test(e.name)) out.push({ rel: path.relative(root, full).split(path.sep).join('/'), source: fs.readFileSync(full, 'utf8') });
    }
  };
  walk(path.join(root, API_PAGES_DIR));
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function main() {
  const args = process.argv.slice(2);
  const bad = argvProblems(args, { '--write-views': 0, '--require-independent': 0, '--verifier-runs': 1 });
  if (bad.length) {
    console.error(`api-contract-check: ${bad.join('; ')}\nusage: node scripts/tools/api-contract-check.mjs [--swagger f | --platform d | --git repo [--ref r]] [--write-views] [--require-independent [--verifier-runs file]]`);
    process.exit(2);
  }
  // The verifier labels that count as independent (ledger-review.mjs): a file the orchestrator keeps.
  let verifierRuns = null;
  if (args.includes('--verifier-runs')) {
    try { verifierRuns = readVerifierRuns(fs.readFileSync(args[args.indexOf('--verifier-runs') + 1], 'utf8')); } catch (e) { console.error(`api-contract-check: --verifier-runs: ${e.message}`); process.exit(2); }
  }
  const b = loadBackendSource(sourceOptionsFromArgv());
  const swagger = b.kind === 'swagger';
  const declared = swagger ? contractsFromSwagger(b.doc) : contractsFromReference(b.doc);
  const requests = swagger ? requestsFromSwagger(b.doc) : requestsFromReference(b.doc);
  const declaredLookup = swagger ? schemaLookupFromSwagger(b.doc) : schemaLookupFromReference(b.doc);
  let contracts = declared;
  const pages = readContractPages(REPO);
  if (!pages.length || !contracts.size) {
    console.error(`api-contract-check: nothing to compare (${pages.length} endpoint pages, ${contracts.size} operations from ${b.source})`);
    process.exit(2);
  }
  const problems = [];
  const notes = [];
  const committed = loadViews(REPO);
  let views = committed.pages || {};
  const refCommit = loadBackendSource({ root: REPO }).commit;
  const evidence = loadEvidence(REPO);
  let rs;
  if (b.readFile) {
    const fresh = resolvePageViews(pages, b.readFile);
    problems.push(...fresh.problems);
    const drift = diffViews(views, fresh.entries);
    // What each response serializer never sends, or sends only sometimes (response-serializers.mjs).
    rs = responseSerializerFacts({ pages, contracts: declared, evidence, lookup: declaredLookup, views: fresh.entries, readFile: b.readFile, committed: committed.responseSerializers, sameCommit: b.commit === committed.commit });
    if (args.includes('--write-views')) {
      if (b.commit !== refCommit) {
        console.error(`api-contract-check: --write-views must read the commit the REST Reference data is (${refCommit}), not ${b.commit}; use --git <repo> --ref ${refCommit}`);
        process.exit(2);
      }
      fs.writeFileSync(path.join(REPO, VIEWS_FILE), JSON.stringify({ $comment: committed.$comment, commit: b.commit, pages: fresh.entries, responseSerializers: rs.facts }, null, 2) + '\n');
      console.log(`wrote ${VIEWS_FILE}: ${Object.keys(fresh.entries).length} pages and ${Object.keys(rs.facts).length} response serializers at ${b.commit}`);
      rs = { ...rs, problems: rs.problems.filter((p) => !/run with --write-views/.test(p)) };
    } else if (b.commit === committed.commit) problems.push(...drift);
    else if (drift.length) notes.push(`${drift.length} difference(s) from ${VIEWS_FILE} (resolved at ${String(committed.commit).slice(0, 10)}); this backend is ${String(b.commit).slice(0, 10)}:`, ...drift);
    views = fresh.entries;
  } else {
    if (args.includes('--write-views')) {
      console.error('api-contract-check: --write-views needs --git (the Django URLconf is read from the backend source)');
      process.exit(2);
    }
    if (committed.commit !== refCommit) problems.push(`${VIEWS_FILE} was resolved at ${committed.commit}, the REST Reference data is ${refCommit}; run with --git <repo> --ref ${refCommit} --write-views`);
    rs = responseSerializerFacts({ committed: committed.responseSerializers, evidence, views });
  }
  problems.push(...rs.problems);
  notes.push(...rs.notes);
  // Every response shape below loses its serializer's write-only keys and marks its conditional ones
  // (with the evidence's responseKeys decisions). A request body read through the same schema keeps
  // them: `lookup` stays the declared one.
  const applied = contractsWithResponseFacts(declared, declaredLookup, rs.applied);
  contracts = applied.contracts;
  const lookup = declaredLookup;
  const responseLookup = applied.lookup;
  problems.push(...checkViewsFile({ pages: views }, pages));
  problems.push(...checkLandingPage(REPO, { pages: views }));
  const r = checkContracts(pages, contracts, evidence, b.readFile, lookup, { requests, views, responseLookup });
  problems.push(...r.problems);
  const ledger = loadLedger(REPO);
  const truth = checkApiTruth({ pages, sources: readApiSources(REPO), requests, views, evidence, lookup, responseLookup, ledger, pin: refCommit, nav: loadNav(REPO), contracts, reviews: loadReviews(REPO), requireIndependent: args.includes('--require-independent'), verifierRuns, lossyShapes: !swagger });
  problems.push(...truth.problems);
  let cites = 'NOT re-read (run with --git or --platform for that)';
  if (b.readFile) {
    // Each citation's token must stand in its lines at the ledger's commit (the pin), and, when this
    // backend is another commit, still be in the file there.
    const atPin = b.commit === ledger.commit ? b.readFile : b.readAt?.(ledger.commit) || null;
    if (!atPin) problems.push(`${LEDGER_FILE}: this backend source cannot read files at the ledger's commit ${ledger.commit}; use --git <repo>`);
    else {
      const c = checkCitations(ledger, atPin, b.commit === ledger.commit ? null : b.readFile, String(b.commit).slice(0, 10));
      problems.push(...c.problems);
      // A citation into the page's view file stands in code the page's handler reaches (cite-scope.mjs).
      problems.push(...checkCiteScope(ledger, committed.pages || {}, atPin, undefined, evidence.endpointRefs || {}));
      // A conditional-presence sentence stands only on a test that drives both branches (ruling 138):
      // each named test must be defined at the pin and quote the keys the sentence names (offline,
      // checkApiTruth checks the shape).
      problems.push(...checkPresenceClaims(ledger, atPin).filter((p) => /test file|defines no|quotes none of|no cited test quotes/.test(p)));
      notes.push(...c.notes);
      cites = `re-read at ${String(ledger.commit).slice(0, 10)}${b.commit === ledger.commit ? '' : ` and found again at ${String(b.commit).slice(0, 10)}`}`;
    }
  }
  if (r.checked < r.pages) problems.push(`only ${r.checked} of ${r.pages} endpoint pages were compared`);
  for (const n of notes) console.log(`note: ${n}`);
  for (const p of problems) console.error(`contract mismatch: ${p}`);
  const cited = Object.keys(evidence.pages || {}).length;
  const summary = `${r.checked} endpoint pages plus the API landing page against ${contracts.size} operations from ${b.source}; ` +
    `views ${b.readFile ? 'resolved from that backend\'s URLconf' : `from ${VIEWS_FILE}`}; ` +
    `${cited} pages with code-cited exceptions in ${EVIDENCE_FILE}, ` +
    (r.verified ? 'every citation re-read from that backend' : 'citations NOT re-read (run with --git or --platform for that)') +
    `; truth gate: ${truth.stats.sentences} sentences, ${truth.stats.generated} generated${truth.stats.unverifiedHolds ? ` (${truth.stats.unverifiedHolds} "Holds" sentence(s) on objects this source declares without children: checked only with --git)` : ''}, ${truth.stats.ledger} from ${LEDGER_FILE} (${Object.keys(ledger.sentences || {}).length} entries, citations ${cites}; ` +
    `reviews: ${truth.stats.reviews?.reviewed ?? 0} of ${truth.stats.reviews?.entries ?? 0} entries reviewed, ${truth.stats.reviews?.independent ?? 0} by an independent verifier${verifierRuns ? ` listed in the runs file (${verifierRuns.size} label(s))` : ''}${args.includes('--require-independent') ? ', required' : ''})`;
  console.log(problems.length
    ? `${problems.length} problem(s); ${summary}`
    : `ok: query parameters, request bodies, authentication, status codes and responses match the backend, and every sentence is generated or cited; ${summary}`);
  process.exit(problems.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
