import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRest, buildMcp, linkMcp, operationSlugs, schemaType } from './openapi.mjs';
import { finalizeShard, validateShard } from '../lib/model.mjs';

const swagger = {
  swagger: '2.0', info: { title: 'T API', version: 'v1', description: 'd' }, security: [{ K: [] }],
  paths: {
    '/a/': { get: { operationId: 'a_list', description: 'GET /a/ - List a.', tags: ['a'], parameters: [{ name: 'q', in: 'query', type: 'string', required: true }], responses: { 200: { description: '', schema: { type: 'array', items: { $ref: '#/definitions/Thing' } } } } },
             post: { operationId: 'dup', tags: ['a'], parameters: [{ name: 'data', in: 'body', required: true, schema: { $ref: '#/definitions/Thing' } }], responses: { 201: { description: 'ok' } } } },
    '/b/{id}/': { get: { operationId: 'dup', tags: ['b'], parameters: [{ name: 'id', in: 'path', type: 'string', required: true }], responses: {} }, parameters: [] },
  },
  definitions: { Thing: { type: 'object', required: ['x'], properties: { x: { type: 'string', format: 'uuid', minLength: 1 }, y: { type: 'array', items: { type: 'integer' } } } }, thing: { type: 'object', properties: {} } },
};
const catalog = { tools: [{ name: 'list_a', description: 'List.', group: 'g', inputSchema: { type: 'object' }, request: { method: 'GET', path: '/a/' }, source: { operationId: 'a_list' } }] };

test('duplicate operationIds get method, then hash suffixes; slugs are case-insensitively unique', () => {
  const ops = [{ operationId: 'x', method: 'get', path: '/1' }, { operationId: 'x', method: 'post', path: '/2' }, { operationId: 'y', method: 'get', path: '/3' }, { operationId: 'Y', method: 'get', path: '/4' }];
  operationSlugs(ops);
  assert.deepEqual(ops.map((o) => o.slug).slice(0, 3), ['x-get', 'x-post', 'y']);
  assert.equal(new Set(ops.map((o) => o.slug.toLowerCase())).size, 4);
});
test('schemaType links refs and renders arrays/formats', () => {
  const t = schemaType({ type: 'array', items: { $ref: '#/definitions/Thing' } }, (n) => `rest:t/schemas/${n}`).done();
  assert.equal(t.text, 'Thing[]');
  assert.equal(t.refs[0].target, 'rest:t/schemas/Thing');
  assert.equal(schemaType({ type: 'string', format: 'uuid' }, () => null).done().text, 'string<uuid>');
});
test('rest + mcp shards validate and cross-link', () => {
  const mcp = buildMcp(catalog);
  const ids = new Map(mcp.symbols.map((s) => [s.name, s.id]));
  const rest = buildRest(swagger, catalog, { mcpIds: ids });
  linkMcp(mcp, rest);
  const src = { id: 'future-agi', repo: 'future-agi/future-agi', commit: 'a'.repeat(40), publicSourceLinks: true, generator: { name: 'x', version: '1' } };
  for (const f of [rest, mcp]) { const sh = finalizeShard({ schemaVersion: 1, source: src, ...f }); assert.deepEqual(validateShard(sh), []); }
  const op = rest.symbols.find((s) => s.name === 'a_list');
  assert.equal(op.doc.markdown, 'List a.');
  assert.deepEqual(op.rest.badges, ['mcp']);
  assert.equal(op.usages.calledBy[0], 'mcp:futureagi/g/list_a');
  assert.equal(mcp.symbols[0].tool.operation, op.id);
  assert.match(op.rest.samples[0].code, /X-Api-Key/);
  assert.equal(rest.symbols.filter((s) => s.kind === 'schema').length, 2);
  assert.ok(rest.symbols.find((s) => s.name === 'Thing').members.find((m) => m.name === 'x' && !m.optional));
  assert.deepEqual(rest.diagnostics, []);
});
test('a dangling $ref is reported', () => {
  const sw = structuredClone(swagger);
  sw.paths['/a/'].get.responses[200].schema = { $ref: '#/definitions/Missing' };
  assert.equal(buildRest(sw, catalog).diagnostics[0].code, 'dangling-ref');
});
