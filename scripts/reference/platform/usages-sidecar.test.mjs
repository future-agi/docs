import test from 'node:test';
import assert from 'node:assert/strict';
import { computeUsages, expandSidecar, sidecarText } from './usages-sidecar.mjs';

const shards = [
  { package: { language: 'typescript' }, symbols: [{ id: 'typescript:omega-core/index/defineTool', name: 'defineTool', importPaths: ['@omega/core'] }, { id: 'typescript:omega-core/index/OmegaRuntime', name: 'OmegaRuntime', importPaths: ['@omega/core'] }] },
  { package: { language: 'python' }, symbols: [{ id: 'python:futureagi/datasets/dataset/Dataset', name: 'Dataset', importPaths: ['from fi.datasets import Dataset'] }] },
  { package: { language: 'cli' }, symbols: [{ id: 'cli:omega/mcp/mcp', name: 'omega mcp', cli: { path: 'omega mcp' } }] },
];
const page = (url, extra) => ({ url, title: url, type: url.includes('/cookbook/') ? 'cookbook' : 'guide', evidence: null, imports: new Set(), words: new Set(), commands: new Set(), ...extra });

test('imports (Omega packages included), unambiguous mentions and CLI commands are found; tested cookbooks first', () => {
  const u = computeUsages(shards, [
    page('/docs/omega/how-to/x', { imports: new Set(['ts:@omega/core:defineTool']) }),
    page('/docs/omega/cookbook/01', { imports: new Set(['ts:@omega/core:defineTool']), evidence: 'Tested in CI' }),
    page('/docs/sdk/datasets', { imports: new Set(['py:fi.datasets:Dataset']), words: new Set(['OmegaRuntime']) }),
    page('/docs/omega/get-started/cli', { commands: new Set(['mcp']) }),
  ]);
  assert.deepEqual(u['typescript:omega-core/index/defineTool'].map((e) => e.url), ['/docs/omega/cookbook/01', '/docs/omega/how-to/x']);
  assert.equal(u['python:futureagi/datasets/dataset/Dataset'][0].how, 'import');
  assert.equal(u['typescript:omega-core/index/OmegaRuntime'][0].how, 'mention');
  assert.equal(u['cli:omega/mcp/mcp'][0].how, 'command');
});

test('the compact file form round-trips', () => {
  const u = computeUsages(shards, [page('/docs/a', { imports: new Set(['ts:@omega/core:defineTool']), evidence: 'Tested in CI' })]);
  const back = expandSidecar(JSON.parse(sidecarText(u)));
  assert.deepEqual(back.get('typescript:omega-core/index/defineTool'), u['typescript:omega-core/index/defineTool']);
});
