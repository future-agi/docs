import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readShards, resolveDataDir } from './load.mjs';
import { tmpdir } from 'node:os';
import { BASE, buildModel, hrefOf, routeOf, sectionsOf, sourceUrl, summaryOf, kindLabelOf } from './model.mjs';
import { legacyRouteOf, legacyRoutes, readmeRouteOf } from './routes.mjs';
import { formatSignature, typeHtml, highlight } from './render.mjs';
import { bodyWithoutLede, docHtml, inlineHtml, ledeAndBody, ledeOf, oldDocsTarget, splitExamples, summaryText, textOf, withHeadingIds } from './docs.mjs';
import { viewFor, importLines, memberGroups, tagTitle, installOf } from './page.mjs';
import { tocEntries, versionOf } from './page-symbol.mjs';
import vm from 'node:vm';
import { El } from './__fixtures__/mini-dom.mjs';
import { markdownFor, llmsTxt, packageLlmsTxt, legacyMarkdown } from './markdown.mjs';
import { rankSymbols, FLAG } from './rank.mjs';
import { symbolRows } from './search.mjs';
import { sidebarHtml } from './sidebar.mjs';
import { auditModel } from './audit.mjs';
import { matchOperations, normPath } from './redirects.mjs';
import { globRe, matchTopic } from './topics.mjs';
import { counterpartSymbol, interfaceTabs, squash } from './counterparts.mjs';
import { declarationHtml, paramTable, propertiesTable, restTitle, wrapUnion } from './blocks.mjs';
import { lintText } from './publish.mjs';
import { bodySchemaOf, fieldTreeHtml, restExample } from './rest-body.mjs';
import fs from 'node:fs';
import { loader } from '../__fixtures__/hidden-routes-loader.mjs';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '__fixtures__/shards');
const CONFIG = {
  apiBaseUrl: 'https://api.futureagi.com',
  groupRules: [{ match: '^(@traceai/|traceai)', group: 'Tracing' }],
  groupLabels: { 'Platform client': 'Platform SDK' },
  packageDocs: { 'typescript:fixture-sdk': '/docs/fixture/source-guide' },
  groupDocs: { 'omega:Core': '/docs/omega', 'platform:Evaluation': '/docs/evaluation' },
  topics: { 'typescript:fixture-core': [{ slug: 'memory', title: 'Memory', files: ['memory*'] }, { slug: 'more', title: 'More', files: ['**'] }] },
  counterparts: [['python:fixture-python', 'typescript:fixture-sdk']],
  publish: { lint: { deny: ['\\bRSI\\b', '\\b[A-Z]{2,5}-[A-Z]{2,5}-\\d{3}\\b'], allow: ['SHA-256', 'CWE-\\d+'] } },
};
// Renderer fixtures use a test-only route namespace, not held production IDs.
// Keep their names/docs/symbols intact; the real-policy suite covers original
// generated SDK/core/Python IDs and fails if they enter indexing or rendered output.
function rendererShards() {
  const remap = (value) => {
    if (typeof value === 'string') return value
      .replaceAll('typescript:omega-sdk', 'typescript:fixture-sdk')
      .replaceAll('typescript:omega-core', 'typescript:fixture-core')
      .replaceAll('python:omega-agents', 'python:fixture-python')
      .replace(/^cli:omega(?=\/|$)/, 'cli:fixture-cli');
    if (Array.isArray(value)) return value.map(remap);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remap(v)]));
    return value;
  };
  return remap(readShards(dir));
}
const model = buildModel(rendererShards(), { fixtures: true, config: CONFIG });
const SDK = 'typescript:fixture-sdk';

test('redirect lookup works when the caller cwd is not the docs repository', () => {
  const moduleUrl = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'docs.mjs')).href;
  const script = `import { oldDocsTarget } from ${JSON.stringify(moduleUrl)}; console.log(oldDocsTarget('/future-agi/get-started/evaluation/running-your-first-eval'));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: '/tmp', encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), '/docs/evaluation/guides/running-evaluations');
});

test('fixtures build a model without route problems', () => {
  assert.deepEqual(model.problems, []);
  assert.ok(model.packages.size >= 7);
  assert.equal(model.routes.get(BASE).type, 'home');
});

test('route v2: the root module segment is dropped; module and subpath routes stay', () => {
  assert.equal(routeOf(`${SDK}/index/createClient`), '/reference/typescript/fixture-sdk/createClient');
  assert.equal(routeOf(`${SDK}/client/createClient`), '/reference/typescript/fixture-sdk/client/createClient');
  assert.equal(routeOf('python:fixture-python/index/Agent'), '/reference/python/fixture-python/Agent');
  assert.equal(routeOf(`${SDK}/index`), '/reference/typescript/fixture-sdk');
  assert.equal(model.routes.get('/reference/typescript/fixture-sdk/createClient').type, 'symbol');
  assert.equal(model.routes.get('/reference/typescript/fixture-sdk').type, 'package');
  assert.equal(model.routes.get('/reference/typescript/fixture-sdk/client').type, 'module');
  assert.equal(model.routes.get('/reference/typescript/fixture-sdk/index'), undefined, 'a root module has no page');
  assert.equal(model.routes.get('/reference/rest/futureagi/schemas/Dataset').type, 'symbol');
});

test('legacy v1 routes map to their v2 pages and never shadow a live route', () => {
  assert.equal(legacyRouteOf(`${SDK}/index/createClient`), '/reference/typescript/fixture-sdk/index/createClient');
  const legacy = legacyRoutes(model);
  assert.equal(legacy.get('/reference/typescript/fixture-sdk/index/createClient'), '/reference/typescript/fixture-sdk/createClient');
  assert.equal(legacy.get('/reference/typescript/fixture-sdk/index'), '/reference/typescript/fixture-sdk');
  assert.equal(legacy.get('/reference/python/fixture-python/index/Agent'), '/reference/python/fixture-python/Agent');
  for (const [from, to] of legacy) { assert.ok(!model.routes.has(from), from); assert.ok(model.routes.has(to.split('#')[0]), to); }
  assert.match(legacyMarkdown('/reference/python/fixture-python/Agent'), /^Moved: https:\/\/docs\.futureagi\.com\/reference\/python\/fixture-python\/Agent\.md\n/);
});

test('CLI commands are anchors on their family page, not pages', () => {
  assert.equal(model.routes.get('/reference/cli/fixture-cli/mcp/serve'), undefined);
  assert.equal(hrefOf(model, 'cli:fixture-cli/mcp/serve'), '/reference/cli/fixture-cli/mcp#serve');
  assert.equal(hrefOf(model, 'cli:fixture-cli/mcp'), '/reference/cli/fixture-cli/mcp');
});

test('route collisions are case-insensitive problems', () => {
  const shard = () => ({ schemaVersion: 1, source: { id: 'x', repo: 'a/b', commit: 'a'.repeat(40), publicSourceLinks: false, generator: { name: 'g', version: '1' } },
    package: { id: 'typescript:p', language: 'typescript', name: 'p', slug: 'p', project: 'typescript', summary: '' },
    modules: [{ id: 'typescript:p/index', slug: 'index', importPath: 'p' }],
    symbols: [{ id: 'typescript:p/index/Foo', name: 'Foo', slug: 'Foo', kind: 'class', module: 'typescript:p/index' }, { id: 'typescript:p/index/foo', name: 'foo', slug: 'foo', kind: 'function', module: 'typescript:p/index' }] });
  assert.ok(buildModel([shard()], { config: CONFIG }).problems.some((p) => /collision/.test(p)));
});

test('topics: glob matching, first match wins, catch-all last, topic and all listings get routes', () => {
  assert.ok(globRe('agent*').test('agent-loop.ts'));
  assert.ok(!globRe('agent*').test('agents/x.ts'));
  assert.ok(globRe('harness-os/**').test('harness-os/a/b.ts'));
  const topics = [{ slug: 'a', modules: ['fi.alk.harness*'] }, { slug: 'b', files: ['x*'] }, { slug: 'more', files: ['**'] }];
  assert.equal(matchTopic(topics, { source: { path: 'src/fi/alk/harness/run.py' } }, 'fi.alk.harness.run').slug, 'a');
  assert.equal(matchTopic(topics, { source: { path: 'packages/p/src/xyz.ts' } }, 'p').slug, 'b');
  assert.equal(matchTopic(topics, { source: { path: 'packages/p/src/q.ts' } }, 'p').slug, 'more');
  const symbols = Array.from({ length: 450 }, (_, i) => ({ id: `typescript:big/index/S${i}`, name: `S${i}`, slug: `S${i}`, kind: 'function', module: 'typescript:big/index', source: { path: `packages/big/src/${i % 3 ? 'a' : 'b'}-${i}.ts` } }));
  const cfg = { ...CONFIG, topics: { 'typescript:big': [{ slug: 'alpha', title: 'Alpha', files: ['a*'] }, { slug: 'more', title: 'More', files: ['**'] }] } };
  const m = buildModel([{ schemaVersion: 1, source: { id: 'x', repo: 'a/b', commit: 'a'.repeat(40), publicSourceLinks: false, generator: { name: 'g', version: '1' } },
    package: { id: 'typescript:big', language: 'typescript', name: 'big', slug: 'big', project: 'typescript', summary: '' }, modules: [{ id: 'typescript:big/index', slug: 'index', importPath: 'big' }], symbols }], { config: cfg });
  assert.equal(m.routes.get('/reference/typescript/big/-/alpha').type, 'topic');
  assert.equal(m.routes.get('/reference/typescript/big/-/all').type, 'all');
  assert.equal(viewFor(m, '/reference/typescript/big/-/alpha').total, 300);
  assert.equal(viewFor(m, '/reference/typescript/big/S1').crumbs[3].name, 'Alpha', 'root symbols get their topic as a crumb');
});

test('docs pipeline: {@link}, RST roles and literals, lists after text, headings shifted, fences highlighted, HTML escaped', () => {
  const ctx = { model, pkgId: SDK };
  const h = docHtml({ markdown: 'Use {@link createClient} or {@link OmegaClient | the client}.\nSee :meth:`~omega.OmegaClient.close` and ``raw``.\nOptions:\n- one\n- two\n\n#### Example\n\n```ts\nlet a = 1 < 2;\n```\n\n<script>alert(1)</script> [x](javascript:alert(1))' }, ctx);
  assert.match(h, /<a href="\/reference\/typescript\/fixture-sdk\/(client\/)?createClient"><code>createClient<\/code><\/a>/);
  // Short inline code with a space stays on one line (recheck r2: 'omega help --all' broke after a '-').
  assert.match(h, /<code class="ref-nw">the client<\/code>/);
  assert.match(h, /<code>raw<\/code>/);
  assert.match(h, /<ul>\s*<li>one<\/li>/);
  assert.match(h, /<h4>Example<\/h4>/);
  assert.match(h, /class="ref-code"[^>]*data-lang="typescript"/);
  assert.doesNotMatch(h, /\{@link|<script>|href="javascript/);
  assert.match(docHtml({ markdown: '!!! note "Heads up"\n    Read this.' }), /<aside class="ref-callout" data-tone="note"><p class="ref-callout-title">Heads up<\/p><p>Read this.<\/p>/);
  assert.match(docHtml({ markdown: 'Args:\n    name (str): The name.\n    tools: The tools.' }), /<h4>Args<\/h4>\s*<ul>\s*<li><code>name<\/code> \(str\): The name.<\/li>/);
  assert.match(docHtml({ markdown: 'See [the boundary](../../docs/X.md).' }), /See the boundary\./);
  // An old docs URL keeps its page, not its heading anchor (the redirect target has other headings).
  // It goes to the page the site's redirect reaches, and a link that shows its URL shows the new one (recheck r2).
  assert.equal(oldDocsTarget('/future-agi/get-started/evaluation/running-your-first-eval'), '/docs/evaluation/guides/running-evaluations');
  const oldLink = docHtml({ markdown: 'Start: https://docs.futureagi.com/future-agi/get-started/evaluation/running-your-first-eval#evaluate-using-sdk' });
  assert.match(oldLink, /<a href="https:\/\/docs\.futureagi\.com\/docs\/evaluation\/guides\/running-evaluations" rel="noopener">https:\/\/docs\.futureagi\.com\/docs\/evaluation\/guides\/running-evaluations<\/a>/);
  assert.doesNotMatch(oldLink, /evaluate-using-sdk|running-your-first-eval/);
  assert.match(docHtml({ markdown: 'See [the guide](https://docs.futureagi.com/future-agi/unknown-page#x).' }), /<a href="https:\/\/docs\.futureagi\.com\/future-agi\/unknown-page" rel="noopener">the guide<\/a>/);
});

test('plain text, lede and examples: no markup in summaries, the lede is not repeated, example sections move out', () => {
  assert.equal(textOf('Use `x` with {@link Foo | the foo} and **bold** [docs](/d).'), 'Use x with the foo and bold docs.');
  assert.equal(ledeOf({ summary: 'Manager class for handling datasets This client can be used in two ways: 1.', markdown: 'Manager class for handling datasets\n\nThis client can be used in two ways:' }), 'Manager class for handling datasets');
  assert.equal(bodyWithoutLede('Create an agent. Pass a model.\n\nMore.', 'Create an agent.'), 'Pass a model.\n\nMore.');
  // "It ..." right after the lede needs the lede: it goes under the lede (intro), and the description starts after
  // it, so neither the dangling pronoun nor a second copy of the lede opens the Description (R1-3, recheck r2).
  assert.deepEqual(ledeAndBody('Create an agent. It runs.\n\nMore.', 'Create an agent.'), { intro: 'It runs.', body: 'More.' });
  assert.equal(bodyWithoutLede('Create an agent. It runs.\n\nMore.', 'Create an agent.'), 'More.');
  assert.equal(bodyWithoutLede('Create an agent.', 'Create an agent.'), '');
  // The pronoun opens the next paragraph (defineTool), or the doc itself.
  assert.deepEqual(ledeAndBody('Define a tool from a full definition.\n\nIt returns the definition unchanged.\n\nMore.', 'Define a tool from a full definition.'), { intro: 'It returns the definition unchanged.', body: 'More.' });
  assert.deepEqual(ledeAndBody('This never retries.', 'Run once'), { intro: 'This never retries.', body: '' });
  // An intro that ends with a colon keeps the list it introduces; a plain paragraph after it stays in the body.
  assert.deepEqual(ledeAndBody('Wrap spans.\n\nThis processor:\n\n- adds FI attributes\n- exports\n\nMore.', 'Wrap spans.'), { intro: 'This processor:\n\n- adds FI attributes\n- exports', body: 'More.' });
  assert.deepEqual(ledeAndBody('Wrap spans.\n\nThese are:\n\nMore.', 'Wrap spans.'), { intro: 'These are:', body: 'More.' });
  assert.equal(bodyWithoutLede('Create an agent.\n\nThe model is required.', 'Create an agent.'), 'The model is required.');
  assert.deepEqual(ledeAndBody('Create an agent.\n\nThe model is required.', 'Create an agent.'), { intro: '', body: 'The model is required.' });
  // An OpenAPI description that only repeats its summary leaves no description.
  assert.deepEqual(ledeAndBody('List all knowledge bases.\n\nList all knowledge bases.', 'List all knowledge bases.'), { intro: '', body: '' });
  // A summary that runs past its paragraph, or stops at the start of a list, is cut to a sentence.
  assert.equal(summaryText({ summary: 'Client for API key operations This client can be used in two ways: 1.', markdown: 'Client for API key operations\n\nThis client can be used in two ways:' }), 'Client for API key operations');
  assert.equal(summaryText({ summary: 'Score a run in two passes: 1.', markdown: 'Score a run in two passes: 1. Grade. 2. Rank.' }), 'Score a run in two passes.');
  assert.equal(summaryText({ summary: 'Build a brief by: 1.', markdown: 'Build a brief by: 1. Reading. 2. Writing.' }), 'Build a brief.');
  // A first paragraph that introduces a list is a sentence as a lede; the list is the description (recheck r2).
  const intro = { summary: 'Whether a connector ships in a package: - `available`: every tool ships.', markdown: 'Whether a connector ships in a package:\n\n- `available`: every tool ships.\n- `partial`: some do.' };
  assert.equal(ledeOf(intro), 'Whether a connector ships in a package.');
  assert.equal(summaryText(intro), 'Whether a connector ships in a package.');
  assert.deepEqual(ledeAndBody(intro.markdown, ledeOf(intro)), { intro: '', body: '- `available`: every tool ships.\n- `partial`: some do.' });
  assert.equal(summaryText({ summary: 'Constraints: minimum: 1.', markdown: 'Constraints: minimum: 1.' }), 'Constraints: minimum: 1.', 'a value, not a list');
  const cut = { summary: 'Build a ModelProvider from a vendor:model string (e.g.', markdown: 'Build a ModelProvider from a vendor:model string (e.g.\n`openai:gpt-4o`). Results are cached.' };
  assert.equal(ledeOf(cut), 'Build a ModelProvider from a vendor:model string (e.g. `openai:gpt-4o`).', 'a summary cut at an abbreviation becomes the whole sentence');
  assert.equal(bodyWithoutLede(cut.markdown, ledeOf(cut)), 'Results are cached.');
  // A quoted '> **example**' section (Python docstrings) is an Example section too.
  // A bold '**Example**' line (TSDoc rendered by the platform extractor) opens an Example section too.
  const bold = splitExamples('Body.\n\n**Example**\n\n```typescript\nrun();\n```');
  assert.deepEqual([bold.markdown, bold.examples.length, bold.examples[0].code, bold.examples[0].lang], ['Body.', 1, 'run();', 'typescript']);
  const quoted = splitExamples('Body.\n\n> **example**\n> ```python\n> run()\n> ```');
  assert.deepEqual([quoted.markdown, quoted.examples.length, quoted.examples[0].code], ['Body.', 1, 'run()']);
  const { markdown, examples } = splitExamples('Body.\n\n#### Example\n\nRun it:\n\n```ts\nrun();\n```\n\n#### Remarks\n\nKeep.');
  assert.equal(examples.length, 1);
  assert.equal(examples[0].title, 'Run it');
  assert.match(markdown, /Body\.[\s\S]*#### Remarks[\s\S]*Keep\./);
  assert.equal(inlineHtml('Call `run()` now.'), 'Call <code>run()</code> now.');
  assert.equal(summaryOf(undefined), '');
});

test('Python imports are printed as stored (no "from from"); TypeScript interfaces import as types', () => {
  assert.equal(importLines({ name: 'Dataset', importPaths: ['from fi.datasets import Dataset'] }, { language: 'python' })[0], 'from fi.datasets import Dataset');
  const v = viewFor(model, '/reference/python/fixture-python/create_agent');
  assert.deepEqual(v.imports, ['from omega_agents import create_agent']);
  assert.doesNotMatch(markdownFor(model, '/reference/python/fixture-python/create_agent'), /from from/);
  assert.match(viewFor(model, `/reference/typescript/fixture-sdk/client/ClientOptions`).imports[0], /^import type \{ ClientOptions \}/);
  assert.deepEqual(importLines({ name: 'X', importPaths: ['a'] }, { language: 'cli' }), []);
});

test('symbol view: frame blocks, members grouped, inherited collapsed, Learn always present', () => {
  const v = viewFor(model, '/reference/typescript/fixture-sdk/client/OmegaClient');
  const ids = v.toc.map((t) => t.id);
  // Section ids carry 'sec-' so a member named 'description' keeps its own anchor.
  for (const id of ['sec-signature', 'sec-methods', 'sec-learn']) assert.ok(ids.includes(id), id);
  assert.ok(v.memberToc.every((m) => m.glyph && m.group.startsWith('sec-')));
  // The import is a caption on the declaration card, and a class lists Methods before Properties.
  assert.match(v.declHtml, /class<\/span> OmegaClient/);
  assert.equal(v.importOwn, false);
  assert.ok(ids.indexOf('sec-methods') < ids.indexOf('sec-properties'));
  // 'class X' alone says nothing the badge does not: no Declaration block, the import gets its own.
  const bare = buildModel([{ schemaVersion: 1, source: { id: 'x', repo: 'a/b', commit: 'a'.repeat(40), publicSourceLinks: false, generator: { name: 'g', version: '1' } },
    package: { id: 'typescript:q', language: 'typescript', name: 'q', slug: 'q', project: 'typescript', summary: '' }, modules: [{ id: 'typescript:q/index', slug: 'index', importPath: 'q' }],
    symbols: [{ id: 'typescript:q/index/Plain', name: 'Plain', slug: 'Plain', kind: 'class', module: 'typescript:q/index', importPaths: ['q'] }] }], { config: CONFIG });
  const bv = viewFor(bare, '/reference/typescript/q/Plain');
  assert.equal(bv.declHtml, '');
  assert.ok(bv.importOwn && bv.toc[0].id === 'sec-import');
  assert.ok(v.learn.entries.length || v.learn.fallback, 'every symbol page has a guide link');
  const g = memberGroups(model.symbols.get(`${SDK}/client/OmegaClient`));
  assert.ok(g.inherited.length >= 1);
  assert.deepEqual(memberGroups({}).methods, []);
});

test('parameter tables are always shown: required asterisk, default chip, an empty cell (never a dash) without a doc', () => {
  const html = paramTable([{ name: 'a', type: { text: 'string' } }, { name: 'b', type: { text: 'number' }, default: '3' }], model, {});
  assert.match(html, /<td><code>a<\/code><span class="ref-req" title="required">\*<span class="sr-only"> required/);
  assert.match(html, /Default: <code>3<\/code>/);
  assert.doesNotMatch(html, /—/);
  assert.match(html, /<\/td><td><\/td><\/tr>/, 'the undocumented parameter has an empty Description cell');
  assert.doesNotMatch(paramTable([{ name: 'a', type: { text: 'string' } }], model, {}), /Description/, 'no description or default anywhere: no column of dashes');
  assert.match(paramTable([{ name: '**kwargs', rest: true, type: { text: 'Any' } }], model, {}), /<code>\*\*kwargs<\/code><\/td>/, 'a Python varargs name keeps its own stars');
  const ids = viewFor(model, routeOf(`${SDK}/index/connectLegacy`)).toc.map((t) => t.id);
  const sig = model.symbols.get(`${SDK}/index/connectLegacy`).signatures?.[0];
  if (sig?.parameters?.length) assert.ok(ids.includes('sec-parameters'));
});

test('TypedDict keys mark required and optional; enum members print values; declarations carry type parameters', () => {
  const keys = propertiesTable([{ name: 'role', kind: 'attribute', type: { text: "Required[Literal['assistant']]" } }, { name: 'content', kind: 'attribute', type: { text: 'str' } }], model, {}, { keys: true });
  assert.match(keys, /<code>role<\/code><span class="ref-req"/);
  assert.match(keys, /<code>content<\/code><span class="ref-chip ref-chip--muted">optional/);
  const d = declarationHtml({ kind: 'interface', name: 'ToolDefinition', typeParameters: [{ name: 'TInput', type: { text: 'JsonObject' }, default: 'JsonObject' }] }, model, 'typescript');
  assert.match(d, /interface<\/span> ToolDefinition&lt;TInput/);
  assert.match(declarationHtml({ kind: 'variable', name: 'PROTOCOL', type: { text: '"omega/v0"' } }, model, 'typescript'), /const<\/span> PROTOCOL = <span class="t-str">&quot;omega\/v0&quot;/);
  assert.equal(kindLabelOf({ kind: 'variable', name: 'DEFAULT_TIMEOUT_MS' }), 'Constant');
  assert.equal(wrapUnion({ text: `type X = ${'"aaaaaaaaaa" | '.repeat(9)}"b"` }).text.split('\n').length > 1, true);
});

test('a properties table with no prose anywhere drops its Description column and never prints a dash', () => {
  const bare = propertiesTable([{ name: 'status', kind: 'property', type: { text: 'string' } }, { name: 'spend', kind: 'property', type: { text: 'number' } }], model, {});
  assert.doesNotMatch(bare, /Description|—/);
  assert.match(bare, /<th scope="col">Name<\/th><th scope="col">Type<\/th><\/tr>/);
  const mixed = propertiesTable([{ name: 'status', kind: 'property', type: { text: 'string' }, doc: { summary: 'The run state.', markdown: 'The run state.' } }, { name: 'spend', kind: 'property', type: { text: 'number' } }], model, {});
  assert.match(mixed, /Description/);
  assert.doesNotMatch(mixed, /—/);
});

test('REST endpoints are titled by summary or METHOD /path, never by operation id', () => {
  for (const s of model.symbols.values()) if (s.kind === 'operation') assert.notEqual(restTitle(s, model), s.rest.operationId);
  assert.equal(tagTitle('run-tests---eval-configs'), 'Run test eval configs');
  assert.equal(tagTitle('Run Tests - Eval Configs'), 'Run tests: eval configs');
  assert.equal(tagTitle('agentcc'), 'Agent Command Center');
  assert.equal(tagTitle('agentcc', { names: false }), 'AgentCC');
});

// REST schemas store their fields as members (the ingest's shape, openapi.mjs), not as a
// JSON Schema object: the request body block and the example must read those members.
test('REST request body: a 2-level field tree and an example body built from the schema members', () => {
  const op = model.symbols.get('rest:futureagi/datasets/createDataset');
  const body = bodySchemaOf(model, op.rest);
  assert.ok(body, 'the body schema resolves');
  assert.deepEqual(body.fields.map((m) => m.name), ['new_dataset_name', 'model_type', 'source', 'tags']);
  const tree = fieldTreeHtml(model, body, { model, pkgId: 'rest:futureagi' });
  assert.match(tree, /<code>new_dataset_name<\/code><span class="ref-req"/, 'level 1 with the required mark');
  assert.match(tree, /<code>kind<\/code>/, 'level 2: the fields of the referenced DatasetSource');
  assert.match(tree, /href="\/reference\/rest\/futureagi\/schemas\/DatasetSource"/, 'nested schemas link to their page');
  const ex = restExample(model, op).code;
  assert.doesNotMatch(ex, /-d '\{\}'/);
  assert.match(ex, /"new_dataset_name": "<string>"/);
  assert.match(ex, /"source": \{\s*"kind": "upload"\s*\}/, 'required nested fields, enums print their first value');
  assert.doesNotMatch(ex, /"model_type"|"tags"/, 'optional fields stay out of the example');
  assert.match(ex, /^curl -X POST "https:\/\/api\.futureagi\.com\/model-hub\/develops\/create-empty-dataset\/"/, 'the shard sample is kept, only its body is replaced');
  // A schema without fields: no -d '{}' and no Content-Type for an empty body.
  const empty = restExample(model, model.symbols.get('rest:futureagi/datasets/refreshDataset')).code;
  assert.doesNotMatch(empty, /-d |Content-Type/);
  assert.match(markdownFor(model, '/reference/rest/futureagi/datasets/createDataset'), /"new_dataset_name": "<string>"/, 'the .md twin carries the same example');
});

test('REST request body on the real shard: no endpoint with a body shows -d \'{}\'', { skip: !fs.existsSync('src/data/reference/rest/futureagi.json') }, () => {
  const shard = JSON.parse(fs.readFileSync('src/data/reference/rest/futureagi.json', 'utf8'));
  const real = buildModel([shard], { config: CONFIG });
  let bodies = 0;
  for (const s of real.symbols.values()) {
    if (s.kind !== 'operation' || !s.rest.requestBody) continue;
    bodies++;
    assert.doesNotMatch(restExample(real, s).code, /-d '\{\}'/, s.id);
  }
  assert.ok(bodies > 700, `${bodies} endpoints with a body`);
  const act = real.symbols.get('rest:futureagi/v1/v1_self-hosted_activations_create');
  assert.match(restExample(real, act).code, /"instance_id": "<uuid>"/);
  assert.match(fieldTreeHtml(real, bodySchemaOf(real, act.rest), {}), /<code>instance_id<\/code><span class="ref-req"/);
  const queue = fieldTreeHtml(real, bodySchemaOf(real, real.symbols.get('rest:futureagi/model-hub/model-hub_annotation-queues_create').rest), {});
  assert.match(queue, /<code>name<\/code><span class="ref-req"/);
  assert.doesNotMatch(queue, /<code>organization<\/code>/, 'read-only fields are not request fields');
  assert.match(queue, /\d+ read-only fields of <a class="ref-link" href="\/reference\/rest\/futureagi\/schemas\/AnnotationQueue">AnnotationQueue<\/a> are not sent/);
});

test('"On this page": every member is listed, the first 60 shown, then "Show all N" at the cut', () => {
  const toc = [{ id: 'import', text: 'Import' }, { id: 'properties', text: 'Properties' }, { id: 'methods', text: 'Methods' }];
  const memberToc = [...Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, text: `p${i}`, glyph: 'P', group: 'properties' })), ...Array.from({ length: 73 }, (_, i) => ({ id: `m${i}`, text: `m${i}`, glyph: 'M', group: 'methods' }))];
  const { entries, total, cut } = tocEntries(toc, memberToc, 60);
  assert.equal(total, 123);
  assert.equal(entries.flatMap((e) => e.list).length, 123, 'every member is in the TOC');
  assert.equal(entries.flatMap((e) => e.list).filter((m) => !m.more).length, 60);
  assert.deepEqual(cut, { entry: 2, index: 10 }, 'the button follows the 60th entry');
  assert.equal(tocEntries(toc, memberToc.slice(0, 60), 60).cut, null, 'no button at 60 or fewer');
  assert.deepEqual(tocEntries(toc, memberToc.slice(0, 50).concat(memberToc.slice(50, 60)).concat(memberToc.slice(60, 70)), 60).cut, { entry: 2, index: 10 });
  assert.deepEqual(tocEntries([toc[1], toc[2]], memberToc.slice(0, 50).concat(memberToc.slice(110)), 50).cut, { entry: 0, index: 50 }, 'a cut at a group end closes that group');
});

test('reference-ui.js: "Show all N" reveals every hidden TOC member and retires the button', () => {
  const listeners = {};
  const document = { addEventListener: (t, f) => (listeners[t] ||= []).push(f), querySelector: () => null, querySelectorAll: () => [], activeElement: null, createElement: (t) => new El(t) };
  const ctx = { document, location: { pathname: '/reference/python/fixture-python/OmegaClient', search: '', hash: '' }, URLSearchParams, console, setTimeout, fetch: () => new Promise(() => {}), CSS: { escape: (x) => x } };
  ctx.window = ctx;
  ctx.addEventListener = () => {};
  ctx.requestIdleCallback = () => {};
  vm.runInNewContext(fs.readFileSync(new URL('../../scripts/reference-ui.js', import.meta.url), 'utf8'), ctx);
  const item = (i, more) => new El('li', more ? { hidden: '', 'data-g': 'M' } : {}, [new El('a', { href: `#m${i}` })]);
  const button = new El('button', { type: 'button', class: 'ref-toc-all', 'data-toc-all': '', 'aria-expanded': 'false' });
  const row = new El('li', { class: 'ref-toc-all-row' }, [button]);
  const nav = new El('nav', { class: 'ref-toc' }, [new El('ul', { 'data-toc': '' }, [new El('li', {}, [new El('ul', { class: 'ref-toc-members' }, [item(0), item(1), row, item(2, true), item(3, true)])]), new El('li', {}, [new El('ul', {}, [item(4, true)])])])]);
  const links = () => nav.querySelectorAll('a').filter((a) => !a.closest('[hidden]'));
  assert.equal(links().length, 2);
  for (const f of listeners.click) f({ target: button });
  assert.equal(links().length, 5, 'all members visible after the click');
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(row.hidden, true);
  assert.equal(El.focused.getAttribute('href'), '#m2', 'focus moves to the first revealed member');
  assert.equal(nav.querySelectorAll('.ref-glyph').length, 3, 'revealed entries get their glyph');
});

test('interface tabs link to counterparts: symbol, package with ?from=, or the interface page', () => {
  assert.equal(squash('create_agent'), squash('createAgent'));
  const agent = model.symbols.get('python:fixture-python/index/create_agent');
  const tabs = interfaceTabs(model, { language: 'python', product: 'omega', pkgId: 'python:fixture-python', sym: agent });
  const ts = tabs.find((t) => t.id === 'typescript').href;
  assert.ok(ts === hrefOf(model, counterpartSymbol(model, agent, SDK)?.id || '') || ts.startsWith('/reference/typescript/fixture-sdk?from='), ts);
  assert.equal(tabs.find((t) => t.id === 'python').current, true);
  assert.equal(tabs.find((t) => t.id === 'rest').href, '/reference/rest', 'no Omega package there: the interface page, never a dead tab');
  assert.equal(interfaceTabs(model, {})[0].current, true);
});

test('private repo: no source link; public repo: pinned link', () => {
  assert.equal(viewFor(model, `/reference/typescript/fixture-sdk/client/createClient`).srcUrl, null);
  assert.match(viewFor(model, '/reference/python/agent-learning-kit/evals/metrics/Groundedness').srcUrl, /^https:\/\/github\.com\/future-agi\/agent-learning-kit\/blob\/[0-9a-f]{40}\/python\/fi\/evals\/metrics\/groundedness\.py#L30$/);
  assert.equal(sourceUrl({ publicSourceLinks: true, repo: 'a/b', commit: 'c' }, { path: 'x.ts', line: 3, endLine: 9 }), 'https://github.com/a/b/blob/c/x.ts#L3-L9');
});

test('landing pages: products, groups and the D6 install line', () => {
  const home = viewFor(model, BASE);
  assert.deepEqual(home.products.map((p) => p.id), ['omega', 'platform']);
  const v = viewFor(model, '/reference/typescript/fixture-sdk');
  assert.equal(v.guide, '/docs/fixture/source-guide');
  assert.match(installOf({ pkg: { language: 'typescript', name: '@omega/x' }, docsUrl: '/d' }).pending, /^Not on npm yet/);
  assert.deepEqual(sectionsOf([]), []);
  const mv = viewFor(model, '/reference/typescript/fixture-sdk/client');
  assert.deepEqual(mv.sections.map(([h]) => h), ['Classes', 'Functions', 'Interfaces', 'Types']);
});

test('unknown and third-party CLI owners never appear in pending labels; href policy is unchanged', () => {
  const install = '/docs/omega/get-started/installation';
  for (const name of [undefined, null, '', '@omega/cli', '@omega/kit']) {
    for (const published of [false, true]) {
      const owner = { pkg: { language: 'typescript', name, registry: { published } }, route: '/reference/typescript/owner' };
      const cli = { pkg: { language: 'cli', registry: { name } } };
      const m = { packages: new Map([['typescript:owner', owner]]) };
      const target = name && published ? owner.route : install;
      for (const hidden of [[], [target]]) {
        const { installOf: selected } = loader(hidden)('src/lib/reference/page.mjs');
        const value = selected(cli, m);
        assert.equal(value.pending, 'Not on npm yet · install from source');
        assert.equal(value.href, hidden.length ? undefined : target);
        assert.equal(Object.hasOwn(value, 'href'), !hidden.length);
        assert.doesNotMatch(JSON.stringify(value), /@omega\//);
      }
    }
  }
});

test('published flags cannot authorize third-party-scope install commands', () => {
  for (const language of ['typescript', 'cli']) {
    for (const fields of [{ install: 'npm install @omega/core' }, { name: '@omega/core', install: 'npm install example' }, { registry: { name: '@omega/core', published: true }, install: 'npm install example' }]) {
      const value = installOf({ pkg: { language, registry: { published: true }, ...fields }, product: 'omega' });
      assert.equal(value.command, undefined);
      assert.equal(value.pending, 'Not on npm yet · install from source');
      assert.equal(value.href, undefined, 'the real cut excludes the installation guide');
      assert.doesNotMatch(JSON.stringify(value), /@omega\//);
    }
  }
});

test('owned unpublished CLI packages retain qualification but omit the held install-guide href', () => {
  const cli = { pkg: { language: 'cli', registry: { name: '@agentcc/client' } } };
  const owner = { pkg: { language: 'typescript', name: '@agentcc/client', registry: { published: false } } };
  assert.deepEqual(installOf(cli, { packages: new Map([['typescript:client', owner]]) }), {
    pending: 'Ships with @agentcc/client · Not on npm yet · install from source',
  });
});

test('the site loader fails closed instead of publishing the reference fixtures', () => {
  const cwd = fs.mkdtempSync(path.join(tmpdir(), 'reference-no-fallback-'));
  try {
    const fixtures = path.join(cwd, 'src/lib/reference/__fixtures__/shards/typescript');
    fs.mkdirSync(fixtures, { recursive: true });
    fs.writeFileSync(path.join(fixtures, 'control.json'), JSON.stringify({ package: { name: '@omega/core' } }));
    assert.throws(() => resolveDataDir({}, cwd), /test fixtures must not be served/);
    const ingested = path.join(cwd, 'src/data/reference');
    fs.mkdirSync(path.join(ingested, 'typescript'), { recursive: true });
    fs.writeFileSync(path.join(ingested, 'typescript/control.json'), '{}');
    assert.deepEqual(resolveDataDir({}, cwd), { dir: ingested, fixtures: false });
    assert.deepEqual(resolveDataDir({ REFERENCE_DATA_DIR: 'explicit' }, cwd), { dir: path.join(cwd, 'explicit'), fixtures: false });
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('hand-authored reference fixture data contains neither the third-party scope nor unpublished npm installs', () => {
  for (const shard of readShards(dir)) {
    assert.doesNotMatch(JSON.stringify(shard), /@omega\//);
    if (shard.source.id === 'omega' && ['typescript', 'cli'].includes(shard.package.language)) assert.equal(shard.package.install, undefined);
  }
});

test('published packages keep their install command and documented-version note', () => {
  for (const language of ['typescript', 'python']) {
    const pkg = { language, install: language === 'python' ? 'pip install example' : 'npm install example', version: '1.0.0', registry: { published: true, latest: '1.1.0' } };
    assert.deepEqual(installOf({ pkg }), { command: pkg.install, note: 'Documents 1.0.0; the latest release is 1.1.0.' });
    assert.deepEqual(installOf({ pkg: { ...pkg, version: '1.1.0' } }), { command: pkg.install, note: '' });
  }
});

test('unpublished packages never show an install command, even when one is stored', () => {
  for (const language of ['typescript', 'python']) for (const registry of [undefined, null, {}, { published: false }, { published: 'true' }, { published: 1 }]) {
    const pkg = { language, install: 'stored registry command', registry };
    const pending = `Not on ${language === 'python' ? 'PyPI' : 'npm'} yet · install from source`;
    assert.deepEqual(installOf({ pkg, product: 'omega', docsUrl: '/guide' }), { pending });
    assert.deepEqual(installOf({ pkg, product: 'platform', docsUrl: '/guide' }), { pending, href: '/guide' });
  }
});

test('a CLI with a third-party unpublished owner uses a package-free line without the held source guide', () => {
  const cli = { pkg: { language: 'cli', registry: { name: '@omega/cli', published: true } } };
  for (const registry of [undefined, null, {}, { published: false }, { published: 'true' }]) {
    const owner = { pkg: { language: 'typescript', name: '@omega/cli', registry }, route: '/reference/typescript/fixture-cli' };
    const m = { packages: new Map([['typescript:fixture-cli', owner]]) };
    assert.deepEqual(installOf(cli, m), { pending: 'Not on npm yet · install from source' });
  }
});

test('a CLI with a published owner keeps its unqualified Ships with line', () => {
  const owner = { pkg: { language: 'typescript', name: '@agentcc/kit', registry: { published: true } }, route: '/reference/typescript/omega-kit' };
  const cli = { pkg: { language: 'cli', registry: { name: owner.pkg.name, published: false } } };
  assert.deepEqual(installOf(cli, { packages: new Map([['typescript:omega-kit', owner]]) }), { pending: 'Ships with @agentcc/kit', href: owner.route });
});

test('a CLI without a TypeScript owner qualifies its fallback without the held source guide', () => {
  const cli = { pkg: { language: 'cli' } };
  const expected = { pending: 'Not on npm yet · install from source' };
  assert.deepEqual(installOf(cli), expected);
  assert.deepEqual(installOf(cli, { packages: new Map() }), expected);
  const notOwner = { pkg: { language: 'python', name: '@omega/cli', registry: { published: true } }, route: '/reference/python/other' };
  assert.deepEqual(installOf(cli, { packages: new Map([['python:other', notOwner]]) }), expected);
});

test('CLI install commands require publication too; REST and MCP have no install line', () => {
  const pkg = { language: 'cli', install: 'npm install example', registry: { published: false } };
  assert.deepEqual(installOf({ pkg }), { pending: 'Not on npm yet · install from source' });
  assert.deepEqual(installOf({ pkg: { ...pkg, registry: { published: true } } }), { command: pkg.install, note: '' });
  for (const language of ['rest', 'mcp']) assert.equal(installOf({ pkg: { ...pkg, language, registry: { published: true } } }), null);
});

test('HTML package views and Markdown twins share publication-gated install lines', () => {
  const shard = (pkg) => ({ schemaVersion: 1, source: { id: 'omega' }, package: pkg, modules: [], symbols: [] });
  for (const published of [false, true]) {
    const owner = { id: 'typescript:fixture-cli', language: 'typescript', name: '@agentcc/cli', slug: 'omega-cli', install: 'npm install @agentcc/cli', registry: { published } };
    const cli = { id: 'cli:fixture-cli', language: 'cli', name: 'omega', slug: 'omega', registry: { name: owner.name } };
    const m = buildModel([shard(owner), shard(cli)], { config: {} });
    const cliView = viewFor(m, '/reference/cli/fixture-cli');
    const pending = `Ships with @agentcc/cli${published ? '' : ' · Not on npm yet · install from source'}`;
    assert.equal(cliView.install.pending, pending);
    assert.ok(markdownFor(m, cliView.route).includes(`\n${pending}\n`));
    const ownerView = viewFor(m, '/reference/typescript/fixture-cli');
    const md = markdownFor(m, ownerView.route);
    if (published) {
      assert.equal(ownerView.install.command, owner.install);
      assert.ok(md.includes(`\n${owner.install}\n`));
      assert.doesNotMatch(md, /Not on npm yet/);
    } else {
      assert.equal(ownerView.install.command, undefined);
      assert.equal(ownerView.install.pending, 'Not on npm yet · install from source');
      assert.ok(md.includes(`\n${ownerView.install.pending}\n`));
      assert.ok(!md.includes(owner.install));
    }
  }
  const html = fs.readFileSync(new URL('../../components/reference/PackagePage.astro', import.meta.url), 'utf8');
  assert.match(html, /v\.install\?\.pending/);
  assert.match(html, /href=\{v\.install\.href\}>\{v\.install\.pending\}/);
});

test('hidden installation keeps every Omega pending label but no href, owner link or fallback', () => {
  const installRoute = '/docs/omega/get-started/installation';
  const { installOf: hiddenInstall, OMEGA_INSTALL } = loader([installRoute])('src/lib/reference/page.mjs');
  assert.equal(OMEGA_INSTALL, undefined);
  for (const language of ['typescript', 'python', 'cli']) {
    const pkg = { language, install: 'unpublished command', registry: { published: false } };
    const entry = { pkg, product: 'omega', docsUrl: '/docs/omega/get-started' };
    const owner = { pkg: { language: 'typescript', name: '@omega/cli', registry: { published: false } }, route: '/reference/typescript/fixture-cli' };
    for (const m of [undefined, { packages: new Map() }, { packages: new Map([['typescript:fixture-cli', owner]]) }]) {
      const pending = language === 'cli' ? 'Not on npm yet · install from source' : `Not on ${language === 'python' ? 'PyPI' : 'npm'} yet · install from source`;
      const line = hiddenInstall(entry, m);
      assert.equal(line.pending, pending);
      assert.equal(line.href, undefined, `${language} must not fall back to another route`);
      assert.equal(Object.hasOwn(line, 'href'), false, `${language} omits the href property`);
      assert.equal(line.command, undefined);
    }
  }
});

test('visible installation keeps the exact source-guide href with empty or unrelated selections', () => {
  const installRoute = '/docs/omega/get-started/installation';
  const ownerRoute = '/reference/typescript/fixture-cli';
  for (const selected of [[], ['/docs/unrelated'], [ownerRoute]]) {
    const { installOf: visibleInstall, OMEGA_INSTALL } = loader(selected)('src/lib/reference/page.mjs');
    assert.equal(OMEGA_INSTALL, installRoute);
    const owner = { pkg: { language: 'typescript', name: '@omega/cli', registry: { published: false } }, route: ownerRoute };
    for (const language of ['typescript', 'python', 'cli']) {
      for (const m of [undefined, { packages: new Map([['typescript:fixture-cli', owner]]) }]) {
        const line = visibleInstall({ pkg: { language }, product: 'omega', docsUrl: '/docs/omega/get-started' }, m);
        assert.equal(line.href, installRoute, `${language}: source labels link only the install guide`);
        assert.match(line.pending, /install from source$/);
      }
    }
  }
});

test('hidden CLI owner targets never fall back, while published-owner labels and visible targets stay', () => {
  const ownerRoute = '/reference/typescript/omega-kit';
  const installRoute = '/docs/omega/get-started/installation';
  const owner = { pkg: { language: 'typescript', name: '@agentcc/kit', registry: { published: true } }, route: ownerRoute };
  const cli = { pkg: { language: 'cli', registry: { name: owner.pkg.name } } };
  const m = { packages: new Map([['typescript:omega-kit', owner]]) };
  for (const selected of [[], [installRoute], [ownerRoute], [installRoute, ownerRoute]]) {
    const { installOf: selectedInstall } = loader(selected)('src/lib/reference/page.mjs');
    const line = selectedInstall(cli, m);
    assert.equal(line.pending, 'Ships with @agentcc/kit');
    assert.equal(line.href, selected.includes(ownerRoute) ? undefined : ownerRoute);
    assert.equal(Object.hasOwn(line, 'href'), !selected.includes(ownerRoute));
  }
});

test('pending npm and PyPI guide targets are unlinked by normalized visibility, not replaced', () => {
  const installRoute = '/docs/omega/get-started/installation';
  const guide = '/docs/platform/source-installation';
  for (const selected of [[], [installRoute, guide]]) {
    const { installOf: selectedInstall } = loader(selected)('src/lib/reference/page.mjs');
    for (const language of ['typescript', 'python']) {
      for (const target of [installRoute, guide]) {
        for (const href of [target, `${target}/?tab=source#steps`, `https://docs.futureagi.com${target}/index.html`]) {
          const line = selectedInstall({ pkg: { language }, product: 'platform', docsUrl: href });
          assert.equal(line.pending, `Not on ${language === 'python' ? 'PyPI' : 'npm'} yet · install from source`);
          assert.equal(line.href, selected.length ? undefined : href);
          assert.equal(Object.hasOwn(line, 'href'), !selected.length);
        }
      }
      const external = `https://example.com${guide}`;
      assert.equal(selectedInstall({ pkg: { language }, product: 'platform', docsUrl: external }).href, external);
      assert.equal(Object.hasOwn(selectedInstall({ pkg: { language }, product: 'platform' }), 'href'), false);
    }
  }
});

test('hidden selections preserve published commands, version notes, and REST/MCP omission', () => {
  const { installOf: selectedInstall } = loader(['/docs/omega/get-started/installation'])('src/lib/reference/page.mjs');
  for (const language of ['typescript', 'python', 'cli', 'rest', 'mcp']) {
    const pkg = { language, install: 'published command', version: '1.0.0', registry: { published: true, latest: '1.1.0' } };
    const line = selectedInstall({ pkg });
    if (['rest', 'mcp'].includes(language)) assert.equal(line, null);
    else {
      assert.equal(line.command, pkg.install);
      assert.equal(line.note, 'Documents 1.0.0; the latest release is 1.1.0.');
      assert.equal(line.pending, undefined);
    }
  }
});

test('actual package HTML and Markdown keep unlinked pending text under a hidden selection', async () => {
  const { renderOne } = await import('../__fixtures__/hidden-routes-render.mjs');
  const installRoute = '/docs/omega/get-started/installation';
  for (const selected of [[], [installRoute]]) {
    const load = loader(selected);
    const { buildModel } = load('src/lib/reference/model.mjs');
    const { viewFor } = load('src/lib/reference/page.mjs');
    const { markdownFor } = load('src/lib/reference/markdown.mjs');
    const packages = [
      { id: 'typescript:fixture-cli', language: 'typescript', name: '@omega/cli', slug: 'omega-cli' },
      { id: 'python:omega-source', language: 'python', name: 'omega-source', slug: 'omega-source' },
      { id: 'cli:fixture-cli', language: 'cli', name: 'omega', slug: 'omega', registry: { name: '@omega/cli' } },
    ];
    const m = buildModel(packages.map((pkg) => ({ schemaVersion: 1, source: { id: 'omega' }, package: pkg, modules: [], symbols: [] })), { config: {} });
    const renderLoad = (file) => file.endsWith('/reference/load.mjs') ? { getModel: () => m } : load(file);
    for (const entry of m.packages.values()) {
      const v = viewFor(m, entry.route);
      const html = await renderOne('src/components/reference/PackagePage.astro', renderLoad, entry.route, { v });
      const fact = html.match(/<dt>Install<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1];
      assert.ok(fact?.includes(v.install.pending), entry.route);
      if (selected.length) {
        assert.doesNotMatch(fact, /<a\b|href=/);
        assert.equal(fact, v.install.pending);
      } else assert.ok(fact.includes(`href="${installRoute}"`));
      const md = markdownFor(m, entry.route);
      assert.ok(md.includes(`\n${v.install.pending}\n`));
      assert.ok(!md.includes(`[${v.install.pending}]`));
      assert.ok(!md.includes(installRoute));
    }
  }
});

test('isPublished is strict and exact-version evidence never bypasses publication', async () => {
  const { isPublished } = await import('./page-symbol.mjs');
  assert.equal(typeof isPublished, 'function');
  for (const registry of [undefined, null, {}, { published: false }, { published: 'true' }, { published: 1 }, { published: true }]) {
    const pkg = { registry: registry && { ...registry, versionPublished: true, latest: '1.0.0' }, version: '1.0.0', status: 'stable' };
    assert.equal(isPublished(pkg), registry?.published === true);
    assert.equal(versionOf(pkg), isPublished(pkg) ? pkg.version : '');
  }
});

test('landing package chips use isPublished rather than the presence of an install command', () => {
  const html = fs.readFileSync(new URL('../../components/reference/LandingPage.astro', import.meta.url), 'utf8');
  assert.match(html, /import \{ isPublished \} from '\.\.\/\.\.\/lib\/reference\/page-symbol\.mjs';/);
  assert.match(html, /const pending = \(e: any\) => !isPublished\(e\.pkg\) && \(e\.pkg\.language === 'typescript' \|\| e\.pkg\.language === 'python'\);/);
});

test('markdown twins exist for every route, carry tables and resolved links; llms.txt per package', () => {
  for (const route of model.routes.keys()) assert.ok(markdownFor(model, route), route);
  const md = markdownFor(model, '/reference/rest/futureagi/datasets/createDataset');
  assert.match(md, /POST https:\/\/api\.futureagi\.com\/model-hub\/develops\/create-empty-dataset\//);
  assert.match(md, /## Responses/);
  assert.match(markdownFor(model, '/reference/python/fixture-python/create_agent'), /\| `name` \| `str` \| yes \|/);
  assert.match(llmsTxt(model), /\[@future-agi\/omega-sdk\]\(https:\/\/docs\.futureagi\.com\/reference\/typescript\/fixture-sdk\/llms\.txt\)/);
  assert.match(packageLlmsTxt(model, model.packages.get(SDK)), /\[createClient\]\(https:\/\/docs\.futureagi\.com\/reference\/typescript\/fixture-sdk\/(client\/)?createClient\.md\)/);
});

test('identifier search: exact beats prefix beats substring; snake and camel meet; method rows; adjustments', () => {
  const rows = ['typescript', 'python', 'cli', 'rest', 'mcp'].flatMap((l) => symbolRows(model, l).rows);
  assert.equal(rankSymbols(rows, 'createClient')[0][0], 'createClient');
  assert.equal(rankSymbols(rows, 'createclient')[0][0], 'createClient');
  assert.equal(rankSymbols(rows, 'create_agent')[0][0], 'create_agent');
  assert.equal(rankSymbols(rows, 'createAgent')[0][0], 'create_agent');
  assert.equal(rankSymbols(rows, 'listDatasets')[0][0], 'listDatasets');
  assert.equal(rankSymbols(rows, 'InMemoryMem')[0][0], 'InMemoryMemoryStore');
  assert.deepEqual(rankSymbols(rows, 'x'), []);
  assert.ok(rankSymbols(rows, 'create', { kind: 'class' }).every((r) => r[1] === 'class'));
  assert.ok(rows.every((r) => !r[0].startsWith('_') || /^__/.test(r[0])));
  assert.ok(rows.some((r) => r[1] === 'method' && r[0].includes('.') && r[8]), 'own methods are rows');
  const base = ['Thing', 'class', 'p', 'typescript', '/x', '', 'p', '', '', 0];
  assert.ok(rankSymbols([[...base.slice(0, 9), FLAG.deprecated], [...base.slice(0, 4), '/y', ...base.slice(5, 9), FLAG.used]], 'Thing')[0][4] === '/y');
});

test('search rows link CLI commands to their family anchor and endpoints carry their title', () => {
  const { rows } = symbolRows(model, 'cli');
  assert.equal(rows.find((r) => r[0] === 'omega mcp serve')[4], '/cli/fixture-cli/mcp#serve');
  const rest = symbolRows(model, 'rest').rows.find((r) => r[1] === 'operation');
  assert.ok(rest[6].match(/^(GET|POST|PUT|PATCH|DELETE) \//));
});

test('sidebar: one interface, products and groups, the current package open, never symbols', () => {
  const h = sidebarHtml(model, { route: '/reference/typescript/fixture-sdk/client', language: 'typescript', pkgId: SDK, moduleId: `${SDK}/client`, kind: 'module' });
  assert.match(h, /class="ref-product">Omega/);
  assert.match(h, /href="\/reference\/typescript\/fixture-sdk\/client"/);
  assert.doesNotMatch(h, /createClient/);
  assert.doesNotMatch(h, /\/reference\/python\//, 'other interfaces are not listed');
});

test('formatSignature breaks long signatures one parameter per line and keeps refs aligned', () => {
  const text = 'createAgent<TState>(name: string, options: AgentOptions<TState>, signal?: AbortSignal): Promise<Agent>';
  const start = text.indexOf('AgentOptions');
  const tt = { text, refs: [{ start, end: start + 12, target: `${SDK}/client/ClientOptions` }] };
  const f = formatSignature(tt, 40);
  assert.match(f.text, /\(\n  name: string,\n  options: AgentOptions<TState>,\n  signal\?: AbortSignal\n\)/);
  assert.equal(f.text.slice(f.refs[0].start, f.refs[0].end), 'AgentOptions');
  assert.match(typeHtml({ text: 'A<b>', refs: [] }, model), /&lt;/);
  assert.match(highlight('const x = "a<b" + 12'), /<span class="t-kw">const<\/span>/);
});

test('publish lint: deny patterns, allowlist', () => {
  assert.deepEqual(lintText('the non-RSI harness (WB-API-011)', model).map((h) => h.match), ['RSI', 'WB-API-011']);
  assert.deepEqual(lintText('SHA-256 and CWE-89 are fine', model), []);
});

test('route table has no duplicates ignoring case; every non-CLI symbol has a route', () => {
  const seen = new Set();
  for (const r of model.routes.keys()) { assert.ok(!seen.has(r.toLowerCase())); seen.add(r.toLowerCase()); }
  for (const id of model.symbols.keys()) if (!id.startsWith('cli:')) assert.ok(model.routes.has(routeOf(id)), id);
});

test('a CLI without a README of its own links, and redirects, to its TypeScript package README (recheck r2 R2-P1-5)', () => {
  const pkg = (id, language, name, registry) => ({ route: routeOf(id), pkg: { id, language, name, registry } });
  const cli = pkg('cli:fixture-cli', 'cli', 'omega', { kind: 'npm', name: '@omega/cli' });
  const ts = pkg('typescript:fixture-cli', 'typescript', '@omega/cli');
  const kit = pkg('cli:kit', 'cli', 'kit', { kind: 'npm', name: '@agentcc/kit' });
  const model = { packages: new Map([[cli.pkg.id, cli], [ts.pkg.id, ts], [kit.pkg.id, kit]]), routes: new Map([[`${ts.route}/-/readme`, {}], [ts.route, {}], [cli.route, {}], [kit.route, {}]]), modules: new Map() };
  assert.equal(readmeRouteOf(model, cli), '/reference/typescript/fixture-cli/-/readme');
  assert.equal(readmeRouteOf(model, ts), '/reference/typescript/fixture-cli/-/readme');
  assert.equal(readmeRouteOf(model, kit), null, 'no TypeScript package of that name: no README');
  assert.equal(legacyRoutes(model).get('/reference/cli/fixture-cli/-/readme'), '/reference/typescript/fixture-cli/-/readme');
  model.routes.set(`${cli.route}/-/readme`, {});
  assert.equal(readmeRouteOf(model, cli), '/reference/cli/fixture-cli/-/readme', 'its own README wins');
});

test('link audit: fixtures resolve, and a dangling target is reported', () => {
  assert.deepEqual(auditModel(model), []);
  const broken = structuredClone([...model.symbols.values()].find((x) => x.id.endsWith('/createClient') && x.signatures));
  broken.signatures[0].text.refs[0].target = 'typescript:fixture-sdk/client/Nope';
  const m2 = { ...model, symbols: new Map(model.symbols).set(broken.id, broken) };
  assert.equal(auditModel(m2).length, 1);
});

test('old API pages match REST operations by method and path template', () => {
  assert.equal(normPath('/a/{dataset_id}/'), normPath('/a/:id'));
  const { map, unmatched } = matchOperations(model, [
    { route: '/docs/api/datasets/createdataset', method: 'post', endpoint: '/model-hub/develops/create-empty-dataset/' },
    { route: '/docs/api/x/y', method: 'get', endpoint: '/nope/' },
  ]);
  assert.equal(map['/docs/api/datasets/createdataset'], '/reference/rest/futureagi/datasets/createDataset');
  assert.deepEqual(unmatched, ['/docs/api/x/y']);
});

test('no listing links a CLI command to a page that does not exist', () => {
  const md = markdownFor(model, '/reference/cli/fixture-cli/mcp');
  assert.doesNotMatch(md, /\/reference\/cli\/fixture-cli\/mcp\/serve\)/);
});

test('search index files are packed and unpack to the same rows', async () => {
  const { packIndex, unpackIndex } = await import('./rank.mjs');
  for (const l of ['typescript', 'python', 'cli', 'rest', 'mcp']) {
    const idx = symbolRows(model, l);
    assert.deepEqual(unpackIndex(JSON.parse(JSON.stringify(packIndex(idx)))).rows, idx.rows, l);
  }
});

// ── Polish (plan 2026-10-14) ────────────────────────────────────────────────
import { constantParts, throwsRows, restTitleText, whereText } from './blocks.mjs';
import { cliLede, cleanDoc } from './docs.mjs';
import { readmeOf } from './publish.mjs';
import { excludedBy, unquoteForwardRefs } from './model.mjs';
import { usesOf } from './rank.mjs';

test('a TypeScript class whose constructor is on the class itself gets a Constructor block', () => {
  const sh = { schemaVersion: 1, source: { id: 'x', repo: 'a/b', commit: 'a'.repeat(40), publicSourceLinks: false, generator: { name: 'g', version: '1' } },
    package: { id: 'typescript:p', language: 'typescript', name: 'p', slug: 'p', project: 'typescript', summary: '' },
    modules: [{ id: 'typescript:p/index', slug: 'index', importPath: 'p' }],
    symbols: [{ id: 'typescript:p/index/AgentCC', name: 'AgentCC', slug: 'AgentCC', kind: 'class', module: 'typescript:p/index', importPaths: ['p'],
      signatures: [{ text: { text: 'new AgentCC(options: Options)' }, parameters: [{ name: 'options', type: { text: 'Options' } }] }] }] };
  const m = buildModel([sh], { config: CONFIG });
  const v = viewFor(m, '/reference/typescript/p/AgentCC');
  assert.equal(v.constructors.length, 1);
  assert.ok(v.toc.some((t) => t.id === 'sec-constructor'));
});

test('constants print their value as a value: NAME = value, NAME: T = value, a cut value as …', () => {
  assert.match(declarationHtml({ kind: 'attribute', name: 'MODES', value: { text: "('push', 'pull')" } }, model, 'python'), /MODES = \(<span class="t-str">&#39;push&#39;|MODES = \(/);
  assert.doesNotMatch(declarationHtml({ kind: 'attribute', name: 'MODES', value: { text: "('push', 'pull')" } }, model, 'python'), /MODES: /);
  assert.match(declarationHtml({ kind: 'attribute', name: 'LIMIT', type: { text: 'int' }, value: { text: '5' } }, model, 'python'), /LIMIT: int = <span class="t-num">5<\/span>/);
  // An older shard put the value where the type belongs: read back as a value.
  assert.deepEqual(constantParts({ type: { text: "TypeVar('T')" } }, 'python').type, null);
  const cut = declarationHtml({ kind: 'attribute', name: 'BIG', value: { text: `{${'"a": 1, '.repeat(40)}…` } }, model, 'python');
  assert.match(cut, /BIG = …/);
  assert.doesNotMatch(cut, /data-copy/, 'a cut value has no Copy button');
});

test('Throws rows: the error name moves from the text into the Type column', () => {
  const rows = throwsRows({ throws: [{ doc: { markdown: 'Error when `id` is blank.' } }, { doc: { markdown: 'Error - When a connector id is unknown.' } }, { doc: { markdown: 'Errors are rare.' } }, { type: { text: 'TypeError' }, doc: { markdown: 'x' } }] }, model, SDK);
  assert.deepEqual(rows.map((r) => [r.type?.text || '', r.doc?.markdown]), [['Error', 'When `id` is blank.'], ['Error', 'When a connector id is unknown.'], ['', 'Errors are rare.'], ['TypeError', 'x']]);
});

test('REST titles: no leading METHOD /path, never cut mid-sentence, the area when the title names nothing', () => {
  const op = (summary, path, method = 'get') => ({ kind: 'operation', doc: { summary }, rest: { method, path } });
  assert.equal(restTitleText(op('POST /accounts/organization/invite/ Create invites for one or more email addresses.', '/accounts/organization/invite/', 'post')), 'Create invites for one or more email addresses');
  assert.equal(restTitleText(op('Get remaining count.', '/accounts/2fa/recovery-codes/')), '2FA: Get remaining count');
  assert.equal(restTitleText(op('Non-terminal per-call status ping (currently only ongoing): the SDK marks a row as still in progress for the dashboard', '/simulate/calls/{id}/ping/', 'post')), 'Non-terminal per-call status ping (currently only ongoing)');
  // Up to 100 characters the whole sentence is the title (recheck R1-6: no '…').
  assert.equal(restTitleText(op('Create a single row with empty cells pre-created for every column.', '/model-hub/rows/', 'post')), 'Create a single row with empty cells pre-created for every column');
  // Longer: without its parentheticals, else its clause, else no title (the page falls back to the path).
  assert.equal(restTitleText(op('Return non-template graphs whose non-draft versions (active or inactive) can be used as a reference version.', '/agent-playground/graphs/referenceable/')), 'Return non-template graphs whose non-draft versions can be used as a reference version');
  assert.equal(restTitleText(op('Soft-deactivate an organization membership and cascade the change to every workspace membership that the member holds today.', '/accounts/organization/members/remove/', 'post')), '');
  assert.equal(restTitleText(op('Get paginated list of call executions for the organization Query Parameters: - search: filter by phone number', '/simulate/call-executions/')), 'Get paginated list of call executions for the organization');
  // A heading and a sentence run together, and a trailing 'METHOD /path' (the endpoint bar shows it).
  assert.equal(restTitleText(op('Complete AWS Marketplace customer signup This endpoint is called after token verification to create a new user account.', '/accounts/aws-marketplace/signup/', 'post')), 'Complete AWS Marketplace customer signup');
  assert.equal(restTitleText(op('Get current task configuration for a project GET /api/trace-error-task/<project_id>/', '/tracer/trace-error-task/{project_id}/')), 'Get current task configuration for a project');
  assert.equal(restTitleText(op('Supports two modes: 1.', '/model-hub/x/upload/', 'post')), '');
  // A row with no summary names the endpoint's area, never its own path (recheck R1-5).
  assert.equal(whereText({ kind: 'operation', module: 'none', rest: { method: 'get', path: '/a/' } }, model), 'Endpoint');
});

test('CLI ledes: a stray help line is no lede', () => {
  assert.equal(cliLede({ cli: { helpText: 'omega run — run an agent spec once.\n' } }), 'Run an agent spec once.');
  assert.equal(cliLede({ doc: { summary: 'Options:' } }), '');
  assert.equal(cliLede({ doc: { summary: '--provider defaults to echo.' } }), '');
  assert.equal(cliLede({ doc: { summary: 'Examples: omega x' } }), '');
});

test('docs pre-pass: repository test notes, RST markers, wrapped hyphens and {@link} continuations', () => {
  assert.equal(cleanDoc('Runs it. Tested in `examples/cookbook/01.ts`.'), 'Runs it. ');
  assert.equal(cleanDoc('Usage::'), 'Usage:');
  assert.equal(cleanDoc('a short-\n  lived token'), 'a short-lived token');
  assert.equal(cleanDoc('{@link Foo\n * bar}'), '{@link Foo bar}');
  assert.equal(textOf('Pass <url> with <code>x</code> and :func:run_bench.'), 'Pass <url> with x and run_bench.');
});

test('README: include comments and a heading that repeats the package name are not published', () => {
  const e = { pkg: { id: 'typescript:p', name: '@omega/core', readme: { markdown: '# @omega/core\n\nIntro.\n\n<!-- include: examples/cookbook/01.ts#L1-L5 -->\n```ts\nx\n```' } } };
  assert.equal(readmeOf({ config: {} }, e), 'Intro.\n\n```ts\nx\n```');
});

test('publish.exclude hides research source files and internal REST paths from the model', () => {
  const ex = excludedBy({ publish: { exclude: { sources: ['packages/core/src/rsi-*.ts'], restPaths: ['^/internal/'] } } });
  assert.ok(ex({ source: { path: 'packages/core/src/rsi-goal-runtime.ts' } }));
  assert.ok(!ex({ source: { path: 'packages/core/src/runtime.ts' } }));
  assert.ok(ex({ kind: 'operation', rest: { path: '/internal/x/' } }));
});

test('search rows carry how many pages use a symbol; the rank weighs it', () => {
  const rows = symbolRows(model, 'typescript').rows;
  assert.ok(rows.some((r) => usesOf(r[9]) > 0) || rows.every((r) => !(r[9] & FLAG.used)));
  const r = (name, uses) => [name, 'function', 'p', 'typescript', `/x/${name}`, '', '', '', '', uses ? FLAG.used | FLAG.root | (uses << 4) : FLAG.root];
  assert.equal(rankSymbols([r('runRarely', 0), r('runAgent', 50)], 'run')[0][0], 'runAgent');
});

test('Python forward references print without quotes; Literal strings and default values keep theirs', () => {
  const u = (text) => unquoteForwardRefs({ text }).text;
  assert.equal(u("(self, spec: 'AgentSpec') -> 'AgentSpec'"), '(self, spec: AgentSpec) -> AgentSpec');
  assert.equal(u("Optional['Foo']"), 'Optional[Foo]');
  assert.equal(u("Literal['Fast', 'slow']"), "Literal['Fast', 'slow']");
  assert.equal(u("(mode: str = 'Fast', other: 'Bar' = None)"), "(mode: str = 'Fast', other: Bar = None)");
  const r = unquoteForwardRefs({ text: "(a: 'Foo') -> Run", refs: [{ start: 14, end: 17, target: 'x' }] });
  assert.equal(r.text.slice(r.refs[0].start, r.refs[0].end), 'Run');
});

test('a README page gives its headings GitHub ids, so its own #anchor links resolve (DOCS-L0 round 3)', () => {
  const html = withHeadingIds(docHtml('## Local Studio\n\nsee [Local Studio](#local-studio)\n\n## Inside the chat: the slash-command surface\n\n## Install\n\n### Install', {}, 2));
  assert.match(html, /<h2 id="local-studio">Local Studio<\/h2>/);
  assert.match(html, /href="#local-studio"/);
  assert.match(html, /<h2 id="inside-the-chat-the-slash-command-surface">/);
  assert.match(html, /<h2 id="install">Install<\/h2>/);
  assert.match(html, /<h3 id="install-1">Install<\/h3>/);
  assert.equal(withHeadingIds('<h2><code>@omega/cli</code> &amp; more</h2>'), '<h2 id="omegacli--more"><code>@omega/cli</code> &amp; more</h2>');
});


test('a version label needs publication and a receipt for the documented version', () => {
  assert.equal(versionOf({ version: '0.0.1', registry: { kind: 'none', name: '@omega/core', published: false } }), '');
  assert.equal(versionOf({ version: '0.0.1', registry: { kind: 'npm', name: '@omega/cli' } }), '');
  assert.equal(versionOf({ version: '0.0.1' }), '');
  for (const kind of ['npm', 'pypi']) {
    assert.equal(versionOf({ version: '0.1.2', registry: { kind, latest: '0.1.2', published: true } }), '0.1.2');
  }
  assert.equal(versionOf({ registry: { kind: 'pypi', name: 'futureagi', published: true } }), '');
});

test('a different latest release is not a receipt for the documented version; installs retain the lag note', () => {
  for (const language of ['typescript', 'python']) {
    const pkg = { language, version: '0.2.3', install: language === 'python' ? 'pip install example' : 'npm install example', registry: { published: true, latest: '0.3.0' } };
    assert.equal(versionOf(pkg), '');
    assert.deepEqual(installOf({ pkg }), { command: pkg.install, note: 'Documents 0.2.3; the latest release is 0.3.0.' });
    for (const versionPublished of [false, 'true', 1]) {
      assert.equal(versionOf({ ...pkg, registry: { ...pkg.registry, versionPublished } }), '');
    }
  }
});

test('an exact-version receipt permits the documented version even when latest differs or is absent', () => {
  for (const latest of ['0.3.0', undefined]) {
    assert.equal(versionOf({ version: '0.2.3', registry: { published: true, latest, versionPublished: true } }), '0.2.3');
  }
});

test('publication without latest or an exact-version receipt never labels a source version', () => {
  assert.equal(versionOf({ version: '0.2.3', status: 'stable', registry: { published: true } }), '');
  for (const version of [undefined, null, '']) {
    assert.equal(versionOf({ version, registry: { published: true, versionPublished: true } }), '');
  }
});
