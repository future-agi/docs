import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getModel, readShards } from './load.mjs';
import { BASE, buildModel, hrefOf, routeOf, sectionsOf, sourceUrl, summaryOf } from './model.mjs';
import { docHtml, formatSignature, markdownFallback, typeHtml, highlight, paramTableAdds } from './render.mjs';
import { viewFor, importLines, memberGroups } from './page.mjs';
import { markdownFor, llmsTxt } from './markdown.mjs';
import { rankSymbols } from './rank.mjs';
import { symbolRows } from './search.mjs';
import { sidebarHtml, moduleNavHtml, moduleNavUrl, INLINE_MODULES } from './sidebar.mjs';
import { auditModel } from './audit.mjs';
import { matchOperations, normPath } from './redirects.mjs';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '__fixtures__/shards');
const model = getModel({ dir, fixtures: true, fresh: true });
const SDK = 'typescript:omega-sdk';

test('fixtures build a model without route problems', () => {
  assert.deepEqual(model.problems, []);
  assert.ok(model.packages.size >= 7);
  assert.equal(model.routes.get(BASE).type, 'home');
});

test('a symbol id is its URL', () => {
  assert.equal(routeOf(`${SDK}/client/createClient`), '/reference/typescript/omega-sdk/client/createClient');
  assert.equal(model.routes.get('/reference/typescript/omega-sdk/client/createClient').type, 'symbol');
  assert.equal(model.routes.get('/reference/typescript/omega-sdk').type, 'package');
  assert.equal(model.routes.get('/reference/typescript/omega-sdk/client').type, 'module');
  assert.equal(model.routes.get('/reference/rest/futureagi/schemas/Dataset').type, 'symbol');
});

test('CLI commands are anchors on their family page, not pages', () => {
  assert.equal(model.routes.get('/reference/cli/omega/mcp/serve'), undefined);
  assert.equal(hrefOf(model, 'cli:omega/mcp/serve'), '/reference/cli/omega/mcp#serve');
  assert.equal(hrefOf(model, 'cli:omega/mcp'), '/reference/cli/omega/mcp');
});

test('route collisions are case-insensitive problems', () => {
  const shard = (name) => ({ schemaVersion: 1, source: { id: 'x', repo: 'a/b', commit: 'a'.repeat(40), publicSourceLinks: false, generator: { name: 'g', version: '1' } },
    package: { id: 'typescript:p', language: 'typescript', name: 'p', slug: 'p', project: 'typescript', summary: '' },
    modules: [{ id: 'typescript:p/index', slug: 'index', importPath: 'p' }],
    symbols: [{ id: 'typescript:p/index/Foo', name: 'Foo', slug: 'Foo', kind: 'class', module: 'typescript:p/index' }, { id: 'typescript:p/index/foo', name: 'foo', slug: 'foo', kind: 'function', module: 'typescript:p/index' }] });
  const m = buildModel([shard()]);
  assert.ok(m.problems.some((p) => /collision/.test(p)));
});

test('big modules get category cards and listing routes', () => {
  const symbols = Array.from({ length: 450 }, (_, i) => ({ id: `typescript:big/index/S${i}`, name: `S${i}`, slug: `S${i}`, kind: 'function', module: 'typescript:big/index', source: { path: `packages/big/src/${i % 3 ? 'a' : 'b'}/f${i}.ts` } }));
  const m = buildModel([{ schemaVersion: 1, source: { id: 'x', repo: 'a/b', commit: 'a'.repeat(40), publicSourceLinks: false, generator: { name: 'g', version: '1' } },
    package: { id: 'typescript:big', language: 'typescript', name: 'big', slug: 'big', project: 'typescript', summary: '' }, modules: [{ id: 'typescript:big/index', slug: 'index', importPath: 'big' }], symbols }]);
  const v = viewFor(m, '/reference/typescript/big/index');
  assert.equal(v.categories.length, 2);
  assert.equal(v.sections.length, 0);
  assert.equal(m.routes.get('/reference/typescript/big/index/-/a').type, 'listing');
  const lv = viewFor(m, '/reference/typescript/big/index/-/a');
  assert.equal(lv.total, 300);
});

test('typeHtml links known targets, leaves unknown ones as plain ids and escapes', () => {
  const tt = { text: 'Promise<A> & <b>', refs: [{ start: 8, end: 9, target: `${SDK}/client/AgentId` }, { start: 0, end: 7, external: { name: 'Promise' } }] };
  const h = typeHtml(tt, model);
  assert.match(h, /<a class="t-ref" href="\/reference\/typescript\/omega-sdk\/client\/AgentId">A<\/a>/);
  assert.match(h, /<span class="t-id">Promise<\/span>/);
  assert.match(h, /&lt;/);
  assert.doesNotMatch(h, /<b>/);
});

test('a ref with a missing target is not linked', () => {
  const h = typeHtml({ text: 'Gone', refs: [{ start: 0, end: 4, target: 'typescript:nope/index/Gone' }] }, model);
  assert.doesNotMatch(h, /<a /);
});

test('formatSignature breaks long signatures one parameter per line and keeps refs aligned', () => {
  const text = 'createAgent<TState>(name: string, options: AgentOptions<TState>, signal?: AbortSignal): Promise<Agent>';
  const start = text.indexOf('AgentOptions');
  const tt = { text, refs: [{ start, end: start + 12, target: `${SDK}/client/ClientOptions` }, { start: text.indexOf('Promise'), end: text.indexOf('Promise') + 7, external: { name: 'Promise' } }] };
  const f = formatSignature(tt, 40);
  assert.match(f.text, /\(\n  name: string,\n  options: AgentOptions<TState>,\n  signal\?: AbortSignal\n\)/);
  for (const r of f.refs) {
    const orig = tt.refs.find((x) => text.slice(x.start, x.end) === f.text.slice(r.start, r.end));
    assert.ok(orig, `ref ${r.start}-${r.end} still points at its label`);
  }
  assert.equal(formatSignature({ text: 'f(a: string)' }, 80).text, 'f(a: string)');
});

test('formatSignature ignores commas inside generics and strings', () => {
  const f = formatSignature({ text: 'run(map: Map<string, number>, mode: "a,b" | "c"): void' }, 20);
  assert.match(f.text, /\n  map: Map<string, number>,\n  mode: "a,b" \| "c"\n\)/);
});

test('highlight classifies keywords, strings and numbers and escapes', () => {
  const h = highlight('const x: string = "a<b" + 12');
  assert.match(h, /<span class="t-kw">const<\/span>/);
  assert.match(h, /<span class="t-str">&quot;a&lt;b&quot;<\/span>/);
  assert.match(h, /<span class="t-num">12<\/span>/);
});

test('docHtml prefers ingested html and falls back to safe markdown', () => {
  assert.equal(docHtml({ html: '<p>x</p>', markdown: 'y' }), '<p>x</p>');
  const h = docHtml({ markdown: 'See `a<b>` and [link](https://x.dev).\n\n- one\n- two\n\n```ts\nlet a = 1 < 2;\n```' });
  assert.match(h, /<code>a&lt;b&gt;<\/code>/);
  assert.match(h, /<a href="https:\/\/x.dev">link<\/a>/);
  assert.match(h, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
  assert.match(h, /<pre><code class="language-ts">let a = 1 &lt; 2;<\/code><\/pre>/);
  assert.doesNotMatch(markdownFallback('<script>alert(1)</script>'), /<script>/);
  assert.doesNotMatch(markdownFallback('[x](javascript:alert(1))'), /href="javascript/);
});

test('summaryOf takes the first sentence of the markdown when there is no summary', () => {
  assert.equal(summaryOf({ markdown: 'First one. Second one.\n\nMore.' }), 'First one.');
  assert.equal(summaryOf(undefined), '');
});

test('symbol view: import lines shortest first, members grouped, inherited collapsed', () => {
  const v = viewFor(model, '/reference/typescript/omega-sdk/client/OmegaClient');
  assert.deepEqual(v.imports, ['import { OmegaClient } from "@omega/sdk";', 'import { OmegaClient } from "@omega/sdk/client";']);
  assert.deepEqual(v.mem.groups.map((g) => g.heading), ['Constructors', 'Properties', 'Methods']);
  assert.equal(v.mem.inherited[0].members.length, 2);
  assert.ok(v.toc.some((t) => t.id === 'used-in-docs'));
  assert.equal(importLines({ name: 'create_agent', importPaths: ['omega_agents'] }, { language: 'python' })[0], 'from omega_agents import create_agent');
  assert.deepEqual(importLines({ name: 'X', importPaths: ['a'] }, { language: 'cli' }), []);
});

test('interfaces import as types', () => {
  const v = viewFor(model, '/reference/typescript/omega-sdk/client/ClientOptions');
  assert.match(v.imports[0], /^import type \{ ClientOptions \}/);
});

test('private repo: no source link; public repo: pinned link', () => {
  const v = viewFor(model, '/reference/typescript/omega-sdk/client/createClient');
  assert.equal(v.srcUrl, null);
  const p = viewFor(model, '/reference/python/agent-learning-kit/evals/metrics/Groundedness');
  assert.match(p.srcUrl, /^https:\/\/github\.com\/future-agi\/agent-learning-kit\/blob\/[0-9a-f]{40}\/python\/fi\/evals\/metrics\/groundedness\.py#L30$/);
  assert.equal(sourceUrl({ publicSourceLinks: true, repo: 'a/b', commit: 'c' }, { path: 'x.ts', line: 3, endLine: 9 }), 'https://github.com/a/b/blob/c/x.ts#L3-L9');
});

test('REST cross-links go both ways and the MCP tool is found', () => {
  const op = viewFor(model, '/reference/rest/futureagi/datasets/listDatasets');
  assert.equal(op.tools.length, 1);
  assert.equal(op.callers.length, 1);
  const caller = viewFor(model, '/reference/python/agent-learning-kit/evals/metrics/Groundedness');
  assert.equal(caller.calls.length, 1);
});

test('package page lists modules; module page sections follow the agreed order', () => {
  const v = viewFor(model, '/reference/typescript/omega-sdk');
  assert.deepEqual(v.mods.map((m) => m.mod.slug), ['client', 'index']);
  const mv = viewFor(model, '/reference/typescript/omega-sdk/client');
  assert.deepEqual(mv.sections.map(([h]) => h), ['Classes', 'Functions', 'Interfaces', 'Types']);
  assert.deepEqual(sectionsOf([]), []);
});

test('markdown twins exist for every route and carry the essentials', () => {
  for (const route of model.routes.keys()) assert.ok(markdownFor(model, route), route);
  const md = markdownFor(model, '/reference/rest/futureagi/datasets/createDataset');
  assert.match(md, /`POST \/model-hub\/develops\/create-empty-dataset\/`/);
  assert.match(md, /## Responses/);
  assert.match(llmsTxt(model), /\[@omega\/sdk\]\(https:\/\/docs\.futureagi\.com\/reference\/typescript\/omega-sdk\.md\)/);
});

test('identifier search: exact beats prefix beats substring; snake and camel meet', () => {
  const { rows } = symbolRows(model);
  assert.equal(rankSymbols(rows, 'createClient')[0][0], 'createClient');
  assert.equal(rankSymbols(rows, 'createclient')[0][0], 'createClient');
  assert.equal(rankSymbols(rows, 'create_agent')[0][0], 'create_agent');
  assert.equal(rankSymbols(rows, 'createAgent')[0][0], 'create_agent');
  assert.equal(rankSymbols(rows, 'listDatasets')[0][0], 'listDatasets');
  assert.equal(rankSymbols(rows, 'InMemoryMem')[0][0], 'InMemoryMemoryStore');
  assert.equal(rankSymbols(rows, 'Store')[0][0], 'InMemoryMemoryStore');
  assert.deepEqual(rankSymbols(rows, 'x'), []);
  assert.ok(rankSymbols(rows, 'create', { kind: 'class' }).every((r) => r[1] === 'class'));
});

test('sidebar is grouped by function, never by Omega-vs-platform, and opens the current package', () => {
  const h = sidebarHtml(model, { route: '/reference/typescript/omega-sdk/client', language: 'typescript', pkgId: SDK, moduleId: `${SDK}/client`, kind: 'module' });
  assert.match(h, /Agent framework/);
  assert.doesNotMatch(h, /Platform<|Omega vs/i);
  assert.match(h, /class="sidebar-link is-current" href="\/reference\/typescript\/omega-sdk\/client" aria-current="page"/);
  assert.match(h, /<details class="ref-group" open>/);
  assert.doesNotMatch(h, /createClient/); // never lists symbols
});

test('a large package keeps its module list out of each page: current module, "All N modules", and a JSON list', () => {
  const big = getModel({ dir, fixtures: true, fresh: true });
  const e = big.packages.get(SDK);
  for (let i = 0; e.modules.length <= INLINE_MODULES; i++) e.modules.push({ mod: { id: `${SDK}/extra${i}`, slug: `extra${i}` }, route: `${e.route}/extra${i}` });
  const ctx = { route: '/reference/typescript/omega-sdk/client/createClient', language: 'typescript', pkgId: SDK, moduleId: `${SDK}/client`, kind: 'symbol' };
  const h = sidebarHtml(big, ctx);
  assert.match(h, new RegExp(`<ul class="ref-nav ref-modules" data-ref-modules="${moduleNavUrl(e)}">`));
  assert.equal(moduleNavUrl(e), '/reference/-/nav/typescript/omega-sdk.json');
  assert.match(h, /href="\/reference\/typescript\/omega-sdk\/client">client<\/a>/); // the current module, without JS
  assert.match(h, new RegExp(`href="/reference/typescript/omega-sdk#modules">All ${e.modules.length} modules</a>`)); // the no-JS path
  assert.doesNotMatch(h, /extra3/);
  const list = moduleNavHtml(big, SDK);
  assert.equal((list.match(/<li>/g) || []).length, e.modules.length);
  assert.doesNotMatch(list, /aria-current/); // the client marks the current page
  // A small package still inlines its list.
  assert.doesNotMatch(sidebarHtml(model, ctx), /data-ref-modules/);
});

test('a parameter table appears only when it adds to the signature', () => {
  const sig = { text: { text: 'f(a: string, b: number = 3)' } };
  const p = (x) => ({ name: 'a', type: { text: 'string' }, ...x });
  assert.equal(paramTableAdds(sig, [p(), p({ name: 'b', default: '3' })]), false); // names, types, defaults: all in the code block
  assert.equal(paramTableAdds(sig, [p({ doc: { markdown: 'What a is.' } })]), true);
  assert.equal(paramTableAdds(sig, [p({ properties: [p({ name: 'x' })] })]), true); // an inline options object expands
  assert.equal(paramTableAdds(sig, [p({ name: 'env', default: 'process.env' })]), true); // a default the code block lacks
  assert.equal(paramTableAdds(sig, [p({ doc: { markdown: '' } })]), false);
  assert.equal(paramTableAdds(sig, []), false);
  // The toc follows: no "Parameters" entry when the table is left out.
  const ids = (id) => viewFor(model, routeOf(id)).toc.map((t) => t.id);
  assert.ok(!ids(`${SDK}/index/connectLegacy`).includes('parameters'));
  assert.ok(ids(`${SDK}/client/createClient`).includes('parameters'));
});

test('"On this page" links only to sections the page renders (real-data shapes)', () => {
  const shards = structuredClone(readShards(dir));
  const all = shards.flatMap((sh) => sh.symbols);
  const op = all.find((x) => x.id === 'rest:futureagi/datasets/listDatasets');
  op.signatures = [{ text: { text: 'GET /datasets' }, parameters: [{ name: 'page', type: { text: 'integer' } }], returns: { type: { text: 'DatasetList' } } }];
  const schema = all.find((x) => x.id === 'rest:futureagi/schemas/Dataset');
  delete schema.schema;
  const fn = all.find((x) => x.id === 'typescript:omega-sdk/client/createClient');
  const sig = fn.signatures[0];
  fn.signatures = [{ ...sig, returns: undefined, throws: undefined }, { ...sig, returns: { type: { text: 'OmegaClient' } }, throws: [{ type: { text: 'Error' } }] }];
  const m = buildModel(shards, { fixtures: true });
  const ids = (route) => viewFor(m, route).toc.map((t) => t.id);
  const opIds = ids('/reference/rest/futureagi/datasets/listDatasets');
  for (const gone of ['signature', 'parameters', 'returns']) assert.ok(!opIds.includes(gone), `REST operation toc has no #${gone} (no signature section)`);
  assert.ok(!ids('/reference/rest/futureagi/schemas/Dataset').includes('schema'), 'a schema without a field tree has no #schema');
  const fnIds = ids('/reference/typescript/omega-sdk/client/createClient');
  assert.ok(fnIds.includes('o1-returns') && !fnIds.includes('returns'), 'returns links to the first overload that has one');
  assert.ok(fnIds.includes('o1-throws') && !fnIds.includes('throws'));
});

test('memberGroups handles no members', () => {
  assert.deepEqual(memberGroups(undefined), { groups: [], inherited: [] });
});

test('route table contains no duplicates ignoring case and every symbol has a route (cli aside)', () => {
  const seen = new Set();
  for (const r of model.routes.keys()) { assert.ok(!seen.has(r.toLowerCase())); seen.add(r.toLowerCase()); }
  for (const id of model.symbols.keys()) if (!id.startsWith('cli:')) assert.ok(model.routes.has(routeOf(id)), id);
});

test('link audit: fixtures resolve, and a dangling target is reported', () => {
  assert.deepEqual(auditModel(model), []);
  const broken = structuredClone([...model.symbols.values()].find((x) => x.id.endsWith('/createClient') && x.signatures));
  broken.signatures[0].text.refs[0].target = 'typescript:omega-sdk/client/Nope';
  const m2 = { ...model, symbols: new Map(model.symbols).set(broken.id, broken) };
  assert.equal(auditModel(m2).length, 1);
});

test('old API pages match REST operations by method and path template', () => {
  assert.equal(normPath('/a/{dataset_id}/'), normPath('/a/:id'));
  const { map, unmatched } = matchOperations(model, [
    { route: '/docs/api/datasets/createdataset', method: 'post', endpoint: '/model-hub/develops/create-empty-dataset/' },
    { route: '/docs/api/datasets/deletedataset', method: 'delete', endpoint: '/model-hub/develops/delete_dataset/{id}/' },
    { route: '/docs/api/x/y', method: 'get', endpoint: '/nope/' },
  ]);
  assert.equal(map['/docs/api/datasets/createdataset'], '/reference/rest/futureagi/datasets/createDataset');
  assert.equal(map['/docs/api/datasets/deletedataset'], '/reference/rest/futureagi/datasets/deleteDataset');
  assert.deepEqual(unmatched, ['/docs/api/x/y']);
});

test('search rows link CLI commands to their family anchor', () => {
  const { rows } = symbolRows(model);
  assert.equal(rows.find((r) => r[0] === 'omega mcp serve')[4], '/cli/omega/mcp#serve');
  assert.equal(rankSymbols(rows, 'omega mcp serve')[0][0], 'omega mcp serve');
});

test('no listing links a CLI command to a page that does not exist', () => {
  const md = markdownFor(model, '/reference/cli/omega');
  assert.doesNotMatch(md, /\/reference\/cli\/omega\/mcp\/serve\)/);
  assert.match(md, /omega\/mcp\.md#serve|omega\/mcp#serve/);
});
