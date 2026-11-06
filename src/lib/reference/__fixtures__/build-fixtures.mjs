#!/usr/bin/env node
/**
 * Writes the hand-made fixture shards (schema v1) that the renderer tests and
 * the screenshots use before the real extractor output exists. Deterministic:
 *   node src/lib/reference/__fixtures__/build-fixtures.mjs
 * Every shard has one symbol per line, like the ingest's output.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shards');
const COMMIT = '2e1639b9d0c5f3a7e61b8f0d4c2a9b7e5d3f1a80';
const PCOMMIT = '9a3c1e5f7b2d4860a1c3e5f79b2d4680a1c3e5f7';

/** TypeText from a template: `{Name|id}` marks a linked span. */
function tt(template) {
  let text = '';
  const refs = [];
  const re = /\{([^|}]+)\|([^}]*)\}/g;
  let last = 0, m;
  while ((m = re.exec(template))) {
    text += template.slice(last, m.index);
    const start = text.length;
    text += m[1];
    if (m[2].startsWith('http')) refs.push({ start, end: text.length, external: { href: m[2] } });
    else if (m[2]) refs.push({ start, end: text.length, target: m[2] });
    else refs.push({ start, end: text.length, external: { name: m[1] } });
    last = re.lastIndex;
  }
  text += template.slice(last);
  return refs.length ? { text, refs } : { text };
}
const doc = (summary, markdown, html) => ({ summary, markdown: markdown ?? summary, ...(html ? { html } : {}) });
const sig = (text, o = {}) => ({ text: tt(text), ...o });
const prm = (name, type, o = {}) => ({ name, type: tt(type), ...o });

function write(lang, slug, shard) {
  shard.modules.sort((a, b) => (a.id < b.id ? -1 : 1));
  shard.symbols.sort((a, b) => (a.id < b.id ? -1 : 1));
  const { symbols, ...rest } = shard;
  const head = JSON.stringify({ ...rest, symbols: [] }, null, 2).replace('"symbols": []', '"symbols": [\n' + symbols.map((s) => '    ' + JSON.stringify(s)).join(',\n') + '\n  ]');
  fs.mkdirSync(path.join(out, lang), { recursive: true });
  fs.writeFileSync(path.join(out, lang, `${slug}.json`), head + '\n');
}

// ── @future-agi/omega-sdk ──────────────────────────────────────────────────────────────
{
  const P = 'typescript:omega-sdk';
  const source = { id: 'omega', repo: 'future-agi/omega', commit: COMMIT, ref: 'dev', publicSourceLinks: false, generator: { name: 'omega-reference-ts', version: '1', tool: 'typedoc@0.28.14' } };
  const usages = (n) => ({
    docs: [
      { title: 'Quickstart', url: '/docs/omega/quickstart', how: 'import' },
      { title: 'Connect to a server', url: '/docs/omega/guides/connect-to-a-server', anchor: 'create-a-client', how: 'import' },
      { title: 'Agents and tasks', url: '/docs/omega/guides/agents', how: 'mention' },
      { title: 'Deploy', url: '/docs/omega/deploy', how: 'mention' },
      { title: 'Streaming events', url: '/docs/omega/guides/streaming', how: 'import' },
      { title: 'Testing agents', url: '/docs/omega/guides/testing', how: 'include' },
      { title: 'Errors', url: '/docs/omega/reference/errors', how: 'mention' },
    ].slice(0, n),
    examples: [
      { path: 'examples/sdk-quickstart/main.ts', test: 'examples/sdk-quickstart/main.test.ts', evidence: 'passed', pages: ['/docs/omega/quickstart'] },
      { path: 'examples/sdk-streaming/main.ts', test: 'examples/sdk-streaming/main.test.ts', evidence: 'failed' },
      { path: 'examples/sdk-batch/main.ts', evidence: 'untested' },
    ],
  });
  const symbols = [
    {
      id: `${P}/client/OmegaClient`, name: 'OmegaClient', slug: 'OmegaClient', kind: 'class', module: `${P}/client`,
      importPaths: ['@future-agi/omega-sdk', '@future-agi/omega-sdk/client'],
      doc: doc('Typed HTTP client for an Omega server.', 'Typed HTTP client for an Omega server.\n\nCreate one with `createClient` and reuse it: it keeps connections alive and retries idempotent requests.\n\n```ts\nconst client = new OmegaClient({ baseUrl: "http://localhost:4141" });\nconst agents = await client.listAgents();\n```'),
      signatures: [sig('class OmegaClient')],
      implements: [tt('{Disposable|}')],
      since: '0.0.1', source: { path: 'packages/sdk/src/client.ts', line: 42, endLine: 311 },
      members: [
        { name: 'constructor', anchor: 'constructor', kind: 'constructor', signatures: [sig('new OmegaClient(options: {ClientOptions|' + P + '/client/ClientOptions}): OmegaClient', { parameters: [prm('options', '{ClientOptions|' + P + '/client/ClientOptions}', { doc: doc('Server address and credentials.') })] })], doc: doc('Create a client. No request is sent until the first call.') },
        { name: 'baseUrl', anchor: 'baseUrl', kind: 'property', readonly: true, type: tt('string'), doc: doc('Server address the client was created with.') },
        { name: 'listAgents', anchor: 'listAgents', kind: 'method', signatures: [sig('listAgents(filter?: {AgentFilter|' + P + '/client/AgentFilter}): Promise<{AgentSummary|' + P + '/client/AgentSummary}[]>', { async: true, parameters: [prm('filter', '{AgentFilter|' + P + '/client/AgentFilter}', { optional: true, doc: doc('Only agents matching every field.'), properties: [prm('status', '"running" | "idle"', { optional: true, doc: doc('Run state.') }), prm('limit', 'number', { optional: true, default: '50', doc: doc('Page size, 1 to 200.') })] })], returns: { type: tt('Promise<{AgentSummary|' + P + '/client/AgentSummary}[]>'), doc: doc('Agents, newest first.') }, throws: [{ type: tt('{OmegaError|' + P + '/client/OmegaError}'), doc: doc('The server answered with an error status.') }] })], doc: doc('List the agents on the server.') },
        { name: 'getAgent', anchor: 'getAgent', kind: 'method', signatures: [sig('getAgent(id: string): Promise<{AgentSummary|' + P + '/client/AgentSummary}>', { async: true, parameters: [prm('id', 'string', { doc: doc('Agent id.') })], returns: { type: tt('Promise<{AgentSummary|' + P + '/client/AgentSummary}>') } })], doc: doc('Fetch one agent.') },
        { name: 'fromEnv', anchor: 'static-fromEnv', kind: 'method', static: true, signatures: [sig('static fromEnv(env?: Record<string, string | undefined>): {OmegaClient|' + P + '/client/OmegaClient}', { parameters: [prm('env', 'Record<string, string | undefined>', { optional: true, default: 'process.env' })] })], doc: doc('Build a client from `OMEGA_BASE_URL` and `OMEGA_API_KEY`.') },
        { name: 'close', anchor: 'close', kind: 'method', signatures: [sig('close(): Promise<void>', { async: true })], doc: doc('Close open connections.'), inheritedFrom: `${P}/client/BaseClient` },
        { name: 'ping', anchor: 'ping', kind: 'method', signatures: [sig('ping(): Promise<boolean>', { async: true })], doc: doc('Check that the server answers.'), inheritedFrom: `${P}/client/BaseClient` },
        { name: 'legacyList', anchor: 'legacyList', kind: 'method', signatures: [sig('legacyList(): Promise<string[]>', { async: true })], doc: doc('Old list call.'), deprecated: { message: 'Use listAgents.', replacement: `${P}/client/OmegaClient#listAgents` } },
      ],
      usages: usages(7), hashes: { signature: 'a1b2c3d4e5f60718', doc: '1122334455667788' },
    },
    {
      id: `${P}/client/BaseClient`, name: 'BaseClient', slug: 'BaseClient', kind: 'class', module: `${P}/client`, doc: doc('Connection handling shared by clients.'),
      signatures: [sig('abstract class BaseClient')], source: { path: 'packages/sdk/src/base.ts', line: 8 }, importPaths: ['@future-agi/omega-sdk/client'],
    },
    {
      id: `${P}/client/createClient`, name: 'createClient', slug: 'createClient', kind: 'function', module: `${P}/client`, importPaths: ['@future-agi/omega-sdk', '@future-agi/omega-sdk/client'],
      doc: doc('Create an Omega client.', 'Create an Omega client.\n\nThe address comes from `options.baseUrl`, then `OMEGA_BASE_URL`.\n\n- Retries idempotent requests twice.\n- Sends `options.apiKey` as a bearer token.'),
      signatures: [
        sig('createClient(options?: {ClientOptions|' + P + '/client/ClientOptions}): {OmegaClient|' + P + '/client/OmegaClient}', {
          parameters: [prm('options', '{ClientOptions|' + P + '/client/ClientOptions}', { optional: true, doc: doc('Address and credentials.'), properties: [prm('baseUrl', 'string', { optional: true, default: '"http://localhost:4141"', doc: doc('Server address.') }), prm('apiKey', 'string', { optional: true, doc: doc('Bearer token.') })] })],
          returns: { type: tt('{OmegaClient|' + P + '/client/OmegaClient}'), doc: doc('A ready client.') },
          throws: [{ type: tt('{OmegaError|' + P + '/client/OmegaError}'), doc: doc('`baseUrl` is not a valid URL.') }],
        }),
        sig('createClient(baseUrl: string): {OmegaClient|' + P + '/client/OmegaClient}', { parameters: [prm('baseUrl', 'string', { doc: doc('Server address.') })], doc: doc('Shorthand for `createClient({ baseUrl })`.') }),
      ],
      since: '0.0.1', source: { path: 'packages/sdk/src/client.ts', line: 330 },
      usages: usages(3),
      hashes: { signature: '0011223344556677', doc: '8899aabbccddeeff' },
    },
    {
      id: `${P}/client/ClientOptions`, name: 'ClientOptions', slug: 'ClientOptions', kind: 'interface', module: `${P}/client`, importPaths: ['@future-agi/omega-sdk', '@future-agi/omega-sdk/client'],
      doc: doc('Options for `createClient`.'), signatures: [sig('interface ClientOptions')], source: { path: 'packages/sdk/src/client.ts', line: 20 },
      members: [
        { name: 'baseUrl', anchor: 'baseUrl', kind: 'property', optional: true, type: tt('string'), default: '"http://localhost:4141"', doc: doc('Server address.') },
        { name: 'apiKey', anchor: 'apiKey', kind: 'property', optional: true, type: tt('string'), doc: doc('Bearer token.') },
        { name: 'fetch', anchor: 'fetch', kind: 'property', optional: true, type: tt('typeof fetch'), doc: doc('Custom fetch, for tests.') },
      ],
    },
    { id: `${P}/client/AgentFilter`, name: 'AgentFilter', slug: 'AgentFilter', kind: 'interface', module: `${P}/client`, doc: doc('Filter for `listAgents`.'), signatures: [sig('interface AgentFilter')], members: [{ name: 'status', anchor: 'status', kind: 'property', optional: true, type: tt('"running" | "idle"') }] },
    { id: `${P}/client/AgentSummary`, name: 'AgentSummary', slug: 'AgentSummary', kind: 'interface', module: `${P}/client`, doc: doc('One row of the agent list.'), signatures: [sig('interface AgentSummary')], members: [{ name: 'id', anchor: 'id', kind: 'property', type: tt('{AgentId|' + P + '/client/AgentId}') }, { name: 'name', anchor: 'name', kind: 'property', type: tt('string') }] },
    { id: `${P}/client/AgentId`, name: 'AgentId', slug: 'AgentId', kind: 'type', module: `${P}/client`, doc: doc('Branded string id of an agent.'), type: tt('string & { readonly __brand: "AgentId" }'), signatures: [sig('type AgentId = string & { readonly __brand: "AgentId" }')] },
    { id: `${P}/client/OmegaError`, name: 'OmegaError', slug: 'OmegaError', kind: 'class', module: `${P}/client`, doc: doc('Raised when the server answers with an error.'), extends: [tt('{Error|https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Error}')], signatures: [sig('class OmegaError extends Error')], members: [{ name: 'status', anchor: 'status', kind: 'property', readonly: true, type: tt('number'), doc: doc('HTTP status.') }] },
    { id: `${P}/index/createClient`, name: 'createClient', slug: 'createClient', kind: 'function', module: `${P}/index`, doc: doc('Re-export; see the canonical page.'), signatures: [sig('createClient(): void')] },
    { id: `${P}/index/DEFAULT_TIMEOUT_MS`, name: 'DEFAULT_TIMEOUT_MS', slug: 'DEFAULT_TIMEOUT_MS', kind: 'variable', module: `${P}/index`, doc: doc('Default request timeout.'), type: tt('30000'), signatures: [sig('const DEFAULT_TIMEOUT_MS: 30000')] },
    { id: `${P}/index/connectLegacy`, name: 'connectLegacy', slug: 'connectLegacy', kind: 'function', module: `${P}/index`, doc: doc('Open a socket to the old server.'), deprecated: { message: 'The old server was removed in 0.4. Use createClient.', replacement: `${P}/client/createClient` }, signatures: [sig('connectLegacy(url: string): void', { parameters: [prm('url', 'string')] })], edition: 'oss' },
    { id: `${P}/index/Experimental`, name: 'Experimental', slug: 'Experimental', kind: 'namespace', module: `${P}/index`, doc: doc('APIs that may change.'), experimental: true, signatures: [sig('namespace Experimental')], edition: 'ee' },
  ];
  write('typescript', 'omega-sdk', {
    schemaVersion: 1, source,
    package: { id: P, language: 'typescript', name: '@future-agi/omega-sdk', slug: 'omega-sdk', project: 'typescript', group: 'Agent framework', subgroup: 'Core', version: '0.0.1', registry: { kind: 'npm', name: '@future-agi/omega-sdk', published: false }, summary: 'Typed client for an Omega server: list agents, start tasks, stream events.', readme: doc('Typed client for an Omega server.', 'Typed client for an Omega server.\n\nUse it from Node 20+ or a browser.', '<p>Typed client for an Omega server.</p><p>Use it from Node 20+ or a browser.</p>'), edition: 'oss', status: 'beta', docsUrl: '/docs/omega/reference/packages/sdk' },
    modules: [
      { id: `${P}/client`, slug: 'client', importPath: '@future-agi/omega-sdk/client', summary: 'The HTTP client, its options and errors.', symbolCount: 8 },
      { id: `${P}/index`, slug: 'index', importPath: '@future-agi/omega-sdk', summary: 'Everything the package exports from its root.', symbolCount: 4 },
    ],
    symbols,
  });
}

// ── @future-agi/omega-core (testing + a module without symbols of every kind) ─────────
{
  const P = 'typescript:omega-core';
  const source = { id: 'omega', repo: 'future-agi/omega', commit: COMMIT, ref: 'dev', publicSourceLinks: false, generator: { name: 'omega-reference-ts', version: '1', tool: 'typedoc@0.28.14' } };
  const symbols = [
    { id: `${P}/testing/createScriptedModel`, name: 'createScriptedModel', slug: 'createScriptedModel', kind: 'function', module: `${P}/testing`, importPaths: ['@future-agi/omega-core/testing'], doc: doc('A model that replays a script, for tests that must not call a provider.'), signatures: [sig('createScriptedModel(script: {ScriptStep|' + P + '/testing/ScriptStep}[]): {ScriptedModel|' + P + '/testing/ScriptedModel}', { parameters: [prm('script', '{ScriptStep|' + P + '/testing/ScriptStep}[]', { doc: doc('Replies, in order.') })], returns: { type: tt('{ScriptedModel|' + P + '/testing/ScriptedModel}') } })], source: { path: 'packages/core/src/testing/scripted.ts', line: 12 }, usages: { docs: [{ title: 'Testing agents', url: '/docs/omega/guides/testing', how: 'import' }], examples: [{ path: 'examples/test-an-agent/agent.test.ts', test: 'examples/test-an-agent/agent.test.ts', evidence: 'passed' }] } },
    { id: `${P}/testing/ScriptedModel`, name: 'ScriptedModel', slug: 'ScriptedModel', kind: 'class', module: `${P}/testing`, importPaths: ['@future-agi/omega-core/testing'], doc: doc('Model returned by createScriptedModel.'), signatures: [sig('class ScriptedModel')], source: { path: 'packages/core/src/testing/scripted.ts', line: 40 }, members: [{ name: 'calls', anchor: 'calls', kind: 'property', readonly: true, type: tt('number'), doc: doc('Calls so far.') }] },
    { id: `${P}/testing/ScriptStep`, name: 'ScriptStep', slug: 'ScriptStep', kind: 'type', module: `${P}/testing`, doc: doc('One scripted reply.'), type: tt('string | { text: string }'), signatures: [sig('type ScriptStep = string | { text: string }')] },
    { id: `${P}/index/defineWorkflow`, name: 'defineWorkflow', slug: 'defineWorkflow', kind: 'function', module: `${P}/index`, importPaths: ['@future-agi/omega-core', '@future-agi/omega-core/workflow'], doc: doc('Declare a workflow of steps that run in order or in parallel.', 'Declare a workflow of steps that run in order or in parallel.\n\n```ts\nconst wf = defineWorkflow({ name: "triage", steps: [fetchTicket, classify] });\n```'), signatures: [sig('defineWorkflow<TInput, TOutput>(definition: WorkflowDefinition<TInput, TOutput>): Workflow<TInput, TOutput>', { typeParameters: [prm('TInput', 'unknown', { doc: doc('Input type.') }), prm('TOutput', 'unknown')], parameters: [prm('definition', 'WorkflowDefinition<TInput, TOutput>', { doc: doc('Name and steps.') })], returns: { type: tt('Workflow<TInput, TOutput>') } })], source: { path: 'packages/core/src/workflow/define.ts', line: 90 }, usages: { docs: [{ title: 'Workflows', url: '/docs/omega/guides/workflows', how: 'import' }], examples: [{ path: 'examples/workflow-triage/main.ts', evidence: 'passed' }] } },
    { id: `${P}/index/InMemoryMemoryStore`, name: 'InMemoryMemoryStore', slug: 'InMemoryMemoryStore', kind: 'class', module: `${P}/index`, importPaths: ['@future-agi/omega-core', '@future-agi/omega-memory'], doc: doc('Memory store that keeps everything in the process. For tests and demos.'), signatures: [sig('class InMemoryMemoryStore implements MemoryStore')], source: { path: 'packages/core/src/memory/in-memory.ts', line: 15 } },
  ];
  write('typescript', 'omega-core', {
    schemaVersion: 1, source,
    package: { id: P, language: 'typescript', name: '@future-agi/omega-core', slug: 'omega-core', project: 'typescript', group: 'Agent framework', subgroup: 'Core', version: '0.0.1', registry: { kind: 'npm', name: '@future-agi/omega-core', published: false }, summary: 'The agent runtime: workflows, memory, tools, tasks and the testing helpers.', edition: 'oss', status: 'beta', docsUrl: '/docs/omega/reference/packages/core', assets: [{ exportPath: './schema/omega.schema.json', path: 'schema/omega.schema.json', mediaType: 'application/schema+json' }] },
    modules: [
      { id: `${P}/index`, slug: 'index', importPath: '@future-agi/omega-core', summary: 'The root entry: workflows, memory and the rest of the runtime.', symbolCount: 2 },
      { id: `${P}/testing`, slug: 'testing', importPath: '@future-agi/omega-core/testing', summary: 'Scripted models and helpers for tests.', symbolCount: 3 },
    ],
    symbols,
  });
}

// ── Omega Python SDK ────────────────────────────────────────────────────────
{
  const P = 'python:omega-agents';
  const source = { id: 'omega', repo: 'future-agi/omega', commit: COMMIT, ref: 'dev', publicSourceLinks: false, generator: { name: 'omega-reference-python', version: '1', tool: 'griffe@1.7.3' } };
  write('python', 'omega-agents', {
    schemaVersion: 1, source,
    package: { id: P, language: 'python', name: 'omega-agents', slug: 'omega-agents', project: 'python', group: 'Agent framework', subgroup: 'Core', version: '0.0.1', registry: { kind: 'none', published: false }, install: 'pip install omega-agents  # name pending', summary: 'Python client for an Omega server.', edition: 'oss', status: 'unpublished' },
    modules: [{ id: `${P}/index`, slug: 'index', importPath: 'omega_agents', summary: 'Public names.', symbolCount: 3 }],
    symbols: [
      { id: `${P}/index/create_agent`, name: 'create_agent', slug: 'create_agent', kind: 'module-function', module: `${P}/index`, importPaths: ['omega_agents'], doc: doc('Create an agent on the server.', 'Create an agent on the server.\n\nReturns the agent once the server accepts it.'), signatures: [sig('create_agent(name: str, *, model: str = "gemini-3.5-flash", tools: list[{Tool|' + P + '/index/Tool}] | None = None) -> {Agent|' + P + '/index/Agent}', { parameters: [prm('name', 'str', { doc: doc('Agent name.') }), prm('model', 'str', { keywordOnly: true, default: '"gemini-3.5-flash"', doc: doc('Model id.') }), prm('tools', 'list[Tool] | None', { keywordOnly: true, default: 'None', optional: true })], returns: { type: tt('{Agent|' + P + '/index/Agent}'), doc: doc('The new agent.') }, throws: [{ type: tt('ValueError'), doc: doc('`name` is empty.') }] })], source: { path: 'sdks/python/omega_agents/agents.py', line: 21 } },
      { id: `${P}/index/Agent`, name: 'Agent', slug: 'Agent', kind: 'dataclass', module: `${P}/index`, importPaths: ['omega_agents'], doc: doc('A running agent.'), signatures: [sig('class Agent')], members: [{ name: 'id', anchor: 'id', kind: 'attribute', type: tt('str'), doc: doc('Agent id.') }, { name: 'run', anchor: 'run', kind: 'method', signatures: [sig('run(self, prompt: str) -> str', { parameters: [prm('self', 'Agent'), prm('prompt', 'str')], returns: { type: tt('str') } })], doc: doc('Send a prompt and wait for the reply.') }] },
      { id: `${P}/index/Tool`, name: 'Tool', slug: 'Tool', kind: 'protocol', module: `${P}/index`, importPaths: ['omega_agents'], signatures: [sig('class Tool(Protocol)')] },
    ],
  });
}

// ── agent-learning-kit (Evaluation) ─────────────────────────────────────────
{
  const P = 'python:agent-learning-kit';
  const source = { id: 'agent-learning-kit', repo: 'future-agi/agent-learning-kit', commit: PCOMMIT, ref: 'v0.2.3', publicSourceLinks: true, generator: { name: 'omega-reference-python', version: '1', tool: 'griffe@1.7.3' } };
  write('python', 'agent-learning-kit', {
    schemaVersion: 1, source,
    package: { id: P, language: 'python', name: 'agent-learning-kit', slug: 'agent-learning-kit', formerSlugs: ['ai-evaluation'], project: 'python', group: 'Evaluation', version: '0.2.3', registry: { kind: 'pypi', name: 'agent-learning-kit', latest: '0.2.3', published: true }, install: 'pip install agent-learning-kit', summary: 'Evaluate LLM outputs with built-in and custom metrics.', edition: 'cloud', status: 'stable', docsUrl: '/docs/evaluation' },
    modules: [{ id: `${P}/evals/metrics`, slug: 'evals/metrics', importPath: 'fi.evals.metrics', summary: 'Metric classes.', symbolCount: 1 }],
    symbols: [{ id: `${P}/evals/metrics/Groundedness`, name: 'Groundedness', slug: 'Groundedness', kind: 'class', module: `${P}/evals/metrics`, importPaths: ['fi.evals.metrics', 'fi.evals'], doc: doc('Score how well an answer is supported by its context.'), signatures: [sig('class Groundedness(Metric)')], source: { path: 'python/fi/evals/metrics/groundedness.py', line: 30 }, members: [{ name: '__init__', anchor: '__init__', kind: 'constructor', signatures: [sig('__init__(self, threshold: float = 0.5) -> None', { parameters: [prm('self', 'Groundedness'), prm('threshold', 'float', { default: '0.5', doc: doc('Pass mark, 0 to 1.') })] })] }] }],
  });
}

// ── Omega CLI ───────────────────────────────────────────────────────────────
{
  const P = 'cli:omega';
  const source = { id: 'omega', repo: 'future-agi/omega', commit: COMMIT, ref: 'dev', publicSourceLinks: false, generator: { name: 'omega-reference-cli', version: '1' } };
  const cmd = (family, name, summary, c, extra = {}) => ({ id: name === family ? `${P}/${family}` : `${P}/${family}/${name}`, name: `omega ${family}${name === family ? '' : ' ' + name}`, slug: name, kind: 'command', module: `${P}/${family}`, doc: doc(summary), cli: { family, path: `omega ${family}${name === family ? '' : ' ' + name}`, ...c }, ...extra });
  write('cli', 'omega', {
    schemaVersion: 1, source,
    package: { id: P, language: 'cli', name: 'omega', slug: 'omega', project: 'cli', group: 'Agent framework', subgroup: 'Tooling', version: '0.0.1', registry: { kind: 'none' }, summary: 'The omega command line: run agents, serve MCP, open the web console.', edition: 'oss' },
    modules: [{ id: `${P}/mcp`, slug: 'mcp', importPath: 'omega mcp', summary: 'Serve and inspect MCP servers.', symbolCount: 2 }, { id: `${P}/web`, slug: 'web', importPath: 'omega web', summary: 'The local web console.', symbolCount: 1 }],
    symbols: [
      cmd('mcp', 'mcp', 'Work with MCP servers.', { usage: ['omega mcp <command> [options]'], aliases: [], subcommands: [{ path: 'omega mcp serve', usage: ['omega mcp serve [--port <n>] [--stdio]'], arguments: [], flags: [{ name: '--port', value: '<n>', default: '4142', doc: doc('Port to listen on.') }, { name: '--stdio', doc: doc('Serve over stdin and stdout instead.') }] }, { path: 'omega mcp list', usage: ['omega mcp list [--json]'], flags: [{ name: '--json', doc: doc('Print JSON.') }] }], exitCodes: [{ code: 0, meaning: 'Success' }, { code: 2, meaning: 'Bad usage' }], helpText: 'Usage: omega mcp <command> [options]\n\nCommands:\n  serve   Serve the agent tools over MCP\n  list    List configured MCP servers\n' }),
      cmd('mcp', 'serve', 'Serve the agent tools over MCP.', { usage: ['omega mcp serve [--port <n>] [--stdio]'], flags: [{ name: '--port', value: '<n>', default: '4142', env: 'OMEGA_MCP_PORT', doc: doc('Port to listen on.') }, { name: '--stdio', doc: doc('Serve over stdin and stdout instead.') }], exitCodes: [{ code: 0, meaning: 'Stopped cleanly' }], helpText: 'Usage: omega mcp serve [--port <n>] [--stdio]\n' }, { edition: 'oss' }),
      cmd('web', 'web', 'Open the local web console.', { usage: ['omega web [--port <n>] [--no-open]'], flags: [{ name: '--port', value: '<n>', default: '4141', doc: doc('Port.') }, { name: '--no-open', doc: doc('Do not open a browser.') }], localEndpoints: [{ method: 'GET', path: '/api/health', summary: 'Liveness probe.' }, { method: 'GET', path: '/api/agents', summary: 'List agents.' }], helpText: 'Usage: omega web [--port <n>] [--no-open]\n' }, { experimental: true }),
    ],
  });
}

// ── Future AGI REST + MCP ───────────────────────────────────────────────────
{
  const P = 'rest:futureagi';
  const source = { id: 'future-agi', repo: 'future-agi/future-agi', commit: PCOMMIT, ref: 'v1.48.0', publicSourceLinks: true, generator: { name: 'fagi-reference-openapi', version: '1', tool: 'swagger2openapi@7.0.8' } };
  const S = (n) => `${P}/schemas/${n}`;
  const field = (name, type, o = {}) => ({ name, kind: 'field', anchor: name, type: tt(type), ...o });
  // The ingest's curl sample (openapi.mjs curlSample): a JSON body is always printed as -d '{}'.
  const curl = (method, p, body) => ({ lang: 'bash', code: [`curl -X ${method} "https://api.futureagi.com${p}"`, '  -H "X-Api-Key: $FI_API_KEY"', '  -H "X-Secret-Key: $FI_SECRET_KEY"', ...(body ? ['  -H "Content-Type: application/json"', "  -d '{}'"] : [])].join(' \\\n') });
  const op = (tag, slug, method, p, summary, o = {}) => ({ id: `${P}/${tag}/${slug}`, name: slug, slug, kind: 'operation', module: `${P}/${tag}`, doc: doc(summary), rest: { method, path: p, operationId: slug, tags: [tag], security: ['X-Api-Key', 'X-Secret-Key'], ...o.rest }, usages: o.usages });
  write('rest', 'futureagi', {
    schemaVersion: 1, source,
    package: { id: P, language: 'rest', name: 'Future AGI REST API', slug: 'futureagi', project: 'rest-mcp', group: 'Platform client', version: '1.48.0', registry: { kind: 'none' }, summary: 'HTTP API of the Future AGI platform: datasets, evaluations, traces and more.', edition: 'cloud', docsUrl: '/docs/api' },
    modules: [{ id: `${P}/datasets`, slug: 'datasets', importPath: 'datasets', summary: 'Create and read datasets.', symbolCount: 4 }, { id: `${P}/schemas`, slug: 'schemas', importPath: 'schemas', summary: 'Request and response objects.', symbolCount: 5 }],
    symbols: [
      op('datasets', 'listDatasets', 'get', '/model-hub/develops/get-datasets/', 'List datasets.', { rest: { parameters: [{ name: 'page_size', in: 'query', type: tt('integer'), doc: doc('Rows per page.') }, { name: 'search', in: 'query', type: tt('string') }], responses: [{ status: '200', description: 'A page of datasets.', schema: tt('{DatasetList|' + S('DatasetList') + '}') }, { status: '401', description: 'Missing or bad credentials.' }], badges: ['sdk', 'mcp'], samples: [{ lang: 'python', code: 'from fi.datasets import Dataset\n\nfor ds in Dataset.list():\n    print(ds.name)' }, { lang: 'typescript', code: 'const page = await client.datasets.list({ pageSize: 20 });' }] }, usages: { calledBy: ['python:agent-learning-kit/evals/metrics/Groundedness'], docs: [{ title: 'Datasets', url: '/docs/dataset', how: 'mention' }] } }),
      op('datasets', 'createDataset', 'post', '/model-hub/develops/create-empty-dataset/', 'Create an empty dataset.', { rest: { parameters: [], requestBody: { contentType: 'application/json', required: true, schema: tt('{CreateDatasetRequest|' + S('CreateDatasetRequest') + '}') }, responses: [{ status: '201', description: 'Created.', schema: tt('{Dataset|' + S('Dataset') + '}') }, { status: '400', description: 'Invalid name.' }], badges: ['sdk'], samples: [curl('POST', '/model-hub/develops/create-empty-dataset/', true)] } }),
      op('datasets', 'refreshDataset', 'post', '/model-hub/develops/{dataset_id}/refresh/', 'Refresh a dataset.', { rest: { parameters: [{ name: 'dataset_id', in: 'path', required: true, type: tt('string') }], requestBody: { contentType: 'application/json', required: true, schema: tt('{EmptyRequest|' + S('EmptyRequest') + '}') }, responses: [{ status: '200' }], samples: [curl('POST', '/model-hub/develops/{dataset_id}/refresh/', true)] } }),
      op('datasets', 'deleteDataset', 'delete', '/model-hub/develops/delete_dataset/{dataset_id}/', 'Delete a dataset.', { rest: { parameters: [{ name: 'dataset_id', in: 'path', required: true, type: tt('string'), doc: doc('Dataset id.') }], responses: [{ status: '204', description: 'Deleted.' }], badges: ['deprecated'] } }),
      // Schemas as the ingest writes them (scripts/reference/platform/openapi.mjs): fields are
      // members with TypeText types and an 'optional' flag, never a JSON Schema object.
      { id: S('Dataset'), name: 'Dataset', slug: 'Dataset', kind: 'schema', module: `${P}/schemas`, doc: doc('A dataset.'), members: [field('id', 'string<uuid>', { readonly: true, doc: doc('Dataset id.') }), field('name', 'string', { doc: doc('Display name.') }), field('rows', 'integer', { optional: true }), field('columns', 'object[]', { optional: true })] },
      { id: S('CreateDatasetRequest'), name: 'CreateDatasetRequest', slug: 'CreateDatasetRequest', kind: 'schema', module: `${P}/schemas`, doc: doc('Body of createDataset.'), members: [field('new_dataset_name', 'string', { doc: doc('Name of the dataset.') }), field('model_type', '"GenerativeLLM" | "GenerativeImage"', { optional: true, default: '"GenerativeLLM"' }), field('source', '{DatasetSource|' + S('DatasetSource') + '}', { doc: doc('Where the rows come from.') }), field('tags', 'string[]', { optional: true })] },
      { id: S('DatasetSource'), name: 'DatasetSource', slug: 'DatasetSource', kind: 'schema', module: `${P}/schemas`, members: [field('kind', '"upload" | "huggingface"'), field('url', 'string<uri>', { optional: true, doc: doc('Location of the file.') })] },
      { id: S('DatasetList'), name: 'DatasetList', slug: 'DatasetList', kind: 'schema', module: `${P}/schemas`, doc: doc('A page of datasets.'), members: [field('results', '{Dataset|' + S('Dataset') + '}[]', { optional: true }), field('count', 'integer', { optional: true })] },
      { id: S('EmptyRequest'), name: 'EmptyRequest', slug: 'EmptyRequest', kind: 'schema', module: `${P}/schemas`, type: tt('object') },
    ],
  });
  write('mcp', 'futureagi', {
    schemaVersion: 1, source: { ...source, generator: { name: 'fagi-reference-mcp', version: '1' } },
    package: { id: 'mcp:futureagi', language: 'mcp', name: 'Future AGI MCP server', slug: 'futureagi', project: 'rest-mcp', group: 'Platform client', version: '1.48.0', summary: 'Tools an MCP client can call on the Future AGI platform.', edition: 'cloud' },
    modules: [{ id: 'mcp:futureagi/datasets', slug: 'datasets', importPath: 'datasets', summary: 'Dataset tools.', symbolCount: 1 }],
    symbols: [{ id: 'mcp:futureagi/datasets/list_datasets', name: 'list_datasets', slug: 'list_datasets', kind: 'tool', module: 'mcp:futureagi/datasets', doc: doc('List datasets in the current workspace.'), signatures: [sig('list_datasets(page_size?: integer, search?: string)', { parameters: [prm('page_size', 'integer', { optional: true, default: '20', doc: doc('Rows per page.') }, ), prm('search', 'string', { optional: true })] })], tool: { group: 'datasets', annotations: { readOnlyHint: true, idempotentHint: true }, operation: `${P}/datasets/listDatasets` } }],
  });
}
console.log('fixtures written to', out);
