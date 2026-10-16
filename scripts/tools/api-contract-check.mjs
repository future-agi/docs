#!/usr/bin/env node
/**
 * api-contract-check.mjs: every API endpoint page documents only query parameters the backend
 * accepts, and shows the response the backend sends (status, body shape, field types), with a
 * Response section that lists the same top-level fields as its example. api-route-check covers the
 * method and path; this covers what goes into the URL's query and what comes back.
 *
 * The backend is read as in api-route-check (scripts/tools/api-backend-source.mjs): the declared
 * contract per operation from swagger (src/lib/api/backend-contract.mjs). Where swagger does not say
 * what the view does, src/data/api/backend-evidence.json holds a per-page exception citing the view
 * code that proves it: a query parameter a view reads itself or hands to its paginator, a response
 * the view builds differently from its declared serializer. Every citation is a file, a
 * Class.method and a string that must occur in that method's source. With --git or --platform the
 * check reads those files and fails when a cited string is gone, so an exception cannot outlive the
 * code it describes. Without them (the default, offline, as in CI) the citations are not re-read and
 * the summary says so.
 *
 *   node scripts/tools/api-contract-check.mjs [--swagger f | --platform d | --git repo [--ref r]]
 *
 * Exit 0 clean, 1 on any problem (each is printed), 2 when there is nothing to compare.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { API_PAGES_DIR } from '../../src/lib/api/page-methods.mjs';
import { readPageContract } from '../../src/lib/api/page-contract.mjs';
import {
  contractsFromReference, contractsFromSwagger, opKey, schemaLookupFromReference, schemaLookupFromSwagger,
} from '../../src/lib/api/backend-contract.mjs';
import { comparePage, parseCompactShape } from '../../src/lib/api/contract-compare.mjs';
import { REPO, loadBackendSource, sourceOptionsFromArgv } from './api-backend-source.mjs';

export const EVIDENCE_FILE = 'src/data/api/backend-evidence.json';

/** Every endpoint page under `root`: [{ rel, ...readPageContract }]. */
export function readContractPages(root = REPO) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!/\.mdx?$/.test(e.name)) continue;
      const rel = path.relative(root, full).split(path.sep).join('/');
      const pg = readPageContract(fs.readFileSync(full, 'utf8'), rel);
      if (pg) out.push({ rel, ...pg });
    }
  };
  walk(path.join(root, API_PAGES_DIR));
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/**
 * The source of `symbol` in Python `text`, or null: "Class", "Class.method" (with its decorators),
 * or "name" (a module-level function or assignment, such as a settings dict). A class or assignment ends at the
 * next top-level statement; a method at the next decorator or def at its own indentation.
 */
export function pythonSymbolSource(text, symbol) {
  const [cls, meth] = String(symbol).split('.');
  const lines = text.split('\n');
  let start = lines.findIndex((l) => new RegExp(`^class ${cls}\\b`).test(l));
  if (start < 0 && !meth) start = lines.findIndex((l) => new RegExp(`^(?:${cls}\\s*=|(?:async )?def ${cls}\\()`).test(l));
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length && !/^[^\s)\]}]/.test(lines[end])) end++;
  const body = lines.slice(start, end);
  if (!meth) return body.join('\n');
  const blocks = [];
  let cur = null;
  for (const l of body.slice(1)) {
    const m = /^(\s+)(@|def |async def )/.exec(l);
    // A decorator or def at method indentation starts a block unless it continues one whose def has
    // not come yet (the decorators above a def belong to it).
    const opens = m && m[1].length === 4 && (!cur || cur.hasDef);
    if (opens) { cur = { lines: [], hasDef: false, name: null }; blocks.push(cur); }
    if (!cur) continue;
    cur.lines.push(l);
    const d = /^ {4}(?:async )?def (\w+)\(/.exec(l);
    if (d && !cur.hasDef) { cur.hasDef = true; cur.name = d[1]; }
  }
  const b = blocks.find((x) => x.name === meth);
  return b ? b.lines.join('\n') : null;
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
    }
  }
  return out;
}

/** Compare every page; returns { pages, checked, problems, verified }. */
export function checkContracts(pages, contracts, evidence, readFile = null, lookup = null) {
  const problems = checkEvidence(evidence, pages, readFile, lookup);
  let checked = 0;
  for (const pg of pages) {
    const op = contracts.get(opKey(pg.method, pg.endpoint));
    if (!op) continue;
    checked++;
    if (pg.paramError) problems.push(`${pg.rel}: the parameters prop does not evaluate (${pg.paramError})`);
    let found;
    try { found = comparePage(pg, op, evidence.pages?.[pg.rel], lookup); } catch (e) { found = [`evidence: ${e.message}`]; }
    for (const p of found) problems.push(`${pg.rel}: ${p}`);
  }
  return { pages: pages.length, checked, problems, verified: Boolean(readFile) };
}

export function loadEvidence(root = REPO) {
  return JSON.parse(fs.readFileSync(path.join(root, EVIDENCE_FILE), 'utf8'));
}

function main() {
  const b = loadBackendSource(sourceOptionsFromArgv());
  const contracts = b.kind === 'swagger' ? contractsFromSwagger(b.doc) : contractsFromReference(b.doc);
  const lookup = b.kind === 'swagger' ? schemaLookupFromSwagger(b.doc) : schemaLookupFromReference(b.doc);
  const pages = readContractPages(REPO);
  if (!pages.length || !contracts.size) {
    console.error(`api-contract-check: nothing to compare (${pages.length} endpoint pages, ${contracts.size} operations from ${b.source})`);
    process.exit(2);
  }
  const evidence = loadEvidence(REPO);
  const r = checkContracts(pages, contracts, evidence, b.readFile, lookup);
  for (const p of r.problems) console.error(`contract mismatch: ${p}`);
  const cited = Object.keys(evidence.pages || {}).length;
  const summary = `${r.checked} endpoint pages against ${contracts.size} operations from ${b.source}; ` +
    `${cited} pages with code-cited exceptions in ${EVIDENCE_FILE}, ` +
    (r.verified ? 'every citation re-read from that backend' : 'citations NOT re-read (run with --git or --platform for that)');
  console.log(r.problems.length ? `${r.problems.length} problem(s); ${summary}` : `ok: query parameters and responses match the backend; ${summary}`);
  process.exit(r.problems.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
