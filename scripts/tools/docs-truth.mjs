#!/usr/bin/env node
/**
 * docs-truth.mjs: the reference generator and ledger tools for the API pages' truth gate
 * (src/lib/api/truth-gate.mjs, run by api-contract-check.mjs).
 *
 *   node scripts/tools/docs-truth.mjs --write [--git repo --ref r]
 *       Render every generated sentence (src/lib/api/templates.mjs) from the code facts into the
 *       pages (request fields, wrapper Response fields, looked-up path parameters and their Try it twins), dropping any other sentence with a template's lead, and set each
 *       collapsible title to "Show N properties". Prints each dropped sentence that the generator
 *       does not render word for word, for the author to restate (in the ledger) or let go.
 *   node scripts/tools/docs-truth.mjs --stubs [page.mdx ...]
 *       Print, as ledger entries without a citation, every sentence the gate would refuse: the
 *       starting point for a review. A stub is not an entry until its `cite` is filled in from code.
 *   node scripts/tools/docs-truth.mjs --sign <writer:lane | verifier:run> [--only hashes.txt]
 *       Record a review in docs-truth/reviews.json (src/lib/api/ledger-review.mjs) for every ledger
 *       entry no review covers (or only the entry hashes listed in the file), as read by `by`, and drop
 *       reviews of entries that are gone. Sign only what you read against its cited lines. A verifier
 *       must pass --only (the entries it read: one entry hash per line, or a unique prefix of at least
 *       12 hex digits); its review replaces the writer's for those entries.
 *       Exit 1 when the file lists a hash that is no current entry.
 *   node scripts/tools/docs-truth.mjs --reanchor --git repo --ref <new pin>
 *       Move each citation's line range to where its token stands at the new pin, set the ledger's
 *       commit, and list the citations that need a new review (token gone or ambiguous).
 *
 * Exit 0 on success, 1 when --reanchor leaves citations unresolved, 2 on a wrong command line.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO, argvProblems, loadBackendSource, sourceOptionsFromArgv } from './api-backend-source.mjs';
import { readApiSources, readContractPages, loadEvidence, loadViews } from './api-contract-check.mjs';
import { requestsFromReference, requestsFromSwagger } from '../../src/lib/api/request-contract.mjs';
import { contractsFromReference, contractsFromSwagger, schemaLookupFromReference, schemaLookupFromSwagger } from '../../src/lib/api/backend-contract.mjs';
import { truthInputs } from '../../src/lib/api/truth-inputs.mjs';
import { committedResponseFacts, contractsWithResponseFacts } from '../../src/lib/api/response-serializers.mjs';
import { pageSentences } from '../../src/lib/api/page-sentences.mjs';
import { fixCollapsibleTitles, isTemplateShaped, renderTemplates, rewritePage, rewriteTryitPaths } from '../../src/lib/api/templates.mjs';
import { responseSections } from '../../src/lib/api/page-contract.mjs';
import { checkTruth } from '../../src/lib/api/truth-gate.mjs';
import { LEDGER_FILE, formatLedger, loadLedger, reanchor } from '../../src/lib/api/truth-ledger.mjs';
import { sentenceHash } from '../../src/lib/api/page-text.mjs';
import { REVIEWS_FILE, loadReviews, signReviews } from '../../src/lib/api/ledger-review.mjs';

/** The truth inputs for the tree at `root`, from the backend source `b`. */
export function inputsAt(root, b) {
  const swagger = b.kind === 'swagger';
  const requests = swagger ? requestsFromSwagger(b.doc) : requestsFromReference(b.doc);
  const views = loadViews(root);
  // The committed serializer facts (backend-views.json, written by api-contract-check --write-views),
  // with the evidence's responseKeys decisions, as the gate applies them.
  const lookup = swagger ? schemaLookupFromSwagger(b.doc) : schemaLookupFromReference(b.doc);
  const evidence = loadEvidence(root);
  const applied = contractsWithResponseFacts(swagger ? contractsFromSwagger(b.doc) : contractsFromReference(b.doc), lookup, committedResponseFacts(views, evidence));
  return truthInputs(readContractPages(root), readApiSources(root), requests, views.pages || {}, evidence, lookup, applied.contracts, { lossyShapes: !swagger, responseLookup: applied.lookup });
}

/** Rewrite the pages under `root`; returns { changed: [rel], dropped: [string], skipped: [string] }. */
export function writePages(root, inputs) {
  const changed = [];
  const dropped = [];
  const skipped = [];
  for (const pg of inputs.pages) {
    const facts = inputs.factsOf(pg.rel);
    const order = {
      body: [...pg.fields.keys()].filter((k) => k.startsWith('body.')),
      query: [...pg.fields.keys()].filter((k) => k.startsWith('query.')),
      response: responseSections(pg.source).flatMap((sec) => sec.fields.map((f) => `response.${f.path}`)),
    };
    const before = pageSentences(pg.source);
    const generated = (slot) => {
      const f = slot && facts.get(slot);
      // No facts, or an object this source declares without children: leave its text as it is, unless
      // the code facts say whether its key is sent (a free-form value under a declared object, such as
      // an evidence shape's "any" key in "maybe"): the gate asks for that sentence, so it is generated.
      if (!f || f.presenceUnknown || (f.freeform && !f.presence)) return null;
      const sentences = renderTemplates(f, pg.fields.get(slot));
      for (const s of before.sentences.filter((x) => x.slot === slot)) {
        if ((isTemplateShaped(s.text, slot) || f.ignored) && !sentences.includes(s.text)) dropped.push(`${pg.rel}:${s.line} ${slot}: "${s.text}"`);
      }
      return { sentences, ignored: Boolean(f.ignored), slot };
    };
    const r = rewritePage(pg.source, (kind, name, i) => generated(kind === "path" ? `path.${name}` : order[kind]?.[i]));
    r.source = rewriteTryitPaths(r.source, (name) => generated(`tryit.path.${name}`)?.sentences || null);
    for (const line of r.skipped) skipped.push(`${pg.rel}:${line}: a multi-paragraph description; put the generated sentences in by hand`);
    const next = fixCollapsibleTitles(r.source, pageSentences(r.source).collapsibles);
    if (next !== pg.source) {
      fs.writeFileSync(path.join(root, pg.rel), next);
      changed.push(pg.rel);
    }
  }
  return { changed, dropped, skipped };
}

/** Ledger stubs for every sentence the gate refuses as unlisted: [{ key, text, at }]. */
export function stubs(inputs, ledger, only = []) {
  const pages = only.length ? inputs.pages.filter((p) => only.some((o) => p.rel.endsWith(o))) : inputs.pages;
  const out = new Map();
  for (const pg of pages) {
    const name = pg.rel.replace(/^src\/pages\/docs\/api\//, '');
    const facts = inputs.factsOf(pg.rel);
    for (const s of pageSentences(pg.source).sentences) {
      const f = facts.get(s.slot);
      if (f && renderTemplates(f, pg.fields.get(s.slot)).includes(s.text)) continue;
      const key = sentenceHash(s.text);
      const loc = `${name}#${s.slot}`;
      if (ledger.sentences?.[key]?.at?.includes(loc)) continue;
      if (!out.has(key)) out.set(key, { key, text: s.text, at: [] });
      if (!out.get(key).at.includes(loc)) out.get(key).at.push(loc);
    }
  }
  return [...out.values()];
}

function main() {
  const args = process.argv.slice(2);
  const bad = argvProblems(args.filter((a) => !/\.mdx$/.test(a)), { '--write': 0, '--stubs': 0, '--reanchor': 0, '--sign': 1, '--only': 1 });
  const modes = ['--write', '--stubs', '--reanchor', '--sign'].filter((m) => args.includes(m));
  if (bad.length || modes.length !== 1) {
    console.error(`docs-truth: ${bad.join('; ') || 'pick one of --write, --stubs, --reanchor, --sign'}\nusage: node scripts/tools/docs-truth.mjs --write | --stubs [page.mdx ...] | --reanchor --git repo --ref r | --sign <writer:lane|verifier:run> [--only hashes.txt]`);
    process.exit(2);
  }
  if (modes[0] === '--sign') {
    const by = args[args.indexOf('--sign') + 1];
    if (!/^(?:writer|verifier):\S+$/.test(by || '')) { console.error('docs-truth: --sign takes writer:<lane> or verifier:<run>'); process.exit(2); }
    const only = args.includes('--only') ? new Set(fs.readFileSync(args[args.indexOf('--only') + 1], 'utf8').split(/\s+/).filter(Boolean)) : null;
    const ledger = loadLedger(REPO);
    const before = loadReviews(REPO);
    let next;
    try { next = signReviews(ledger, before, by, only); } catch (e) { console.error(`docs-truth: ${e.message}`); process.exit(2); }
    fs.writeFileSync(path.join(REPO, REVIEWS_FILE), `${JSON.stringify(next, null, 1)}\n`);
    const replaced = next.signed.filter((h) => before.reviews?.[h]).length;
    console.log(`${REVIEWS_FILE}: ${next.signed.length} review(s) recorded as ${by}${replaced ? ` (${replaced} replacing a writer's review)` : ''}; ${Object.keys(next.reviews).length} of ${Object.keys(ledger.sentences).length} entries reviewed`);
    for (const h of next.unknown) console.error(`docs-truth: ${h} names no single current ledger entry (not signed)`);
    process.exit(next.unknown.length ? 1 : 0);
  }
  const b = loadBackendSource(sourceOptionsFromArgv());
  if (modes[0] === '--reanchor') {
    if (!b.readFile) { console.error('docs-truth: --reanchor needs --git (the backend files at the new pin)'); process.exit(2); }
    const r = reanchor(loadLedger(REPO), b.readFile, b.commit);
    fs.writeFileSync(path.join(REPO, LEDGER_FILE), formatLedger(r.ledger));
    console.log(`${LEDGER_FILE}: ${r.moved} citation(s) moved to ${b.commit}; ${r.unresolved.length} need a new review`);
    for (const u of r.unresolved) console.error(`unresolved: ${u}`);
    process.exit(r.unresolved.length ? 1 : 0);
  }
  const inputs = inputsAt(REPO, b);
  if (modes[0] === '--write') {
    const r = writePages(REPO, inputs);
    for (const d of r.dropped) console.log(`dropped: ${d}`);
    for (const s of r.skipped) console.log(`skipped: ${s}`);
    const after = inputsAt(REPO, b);
    const left = checkTruth(after.pages, after.factsOf, loadLedger(REPO)).problems.filter((p) => /generator/.test(p));
    console.log(`${r.changed.length} page(s) rewritten; ${r.dropped.length} sentence(s) dropped; ${left.length} generator problem(s) left`);
    process.exit(0);
  }
  const only = args.filter((a) => /\.mdx$/.test(a));
  console.log(JSON.stringify(stubs(inputs, loadLedger(REPO), only), null, 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
