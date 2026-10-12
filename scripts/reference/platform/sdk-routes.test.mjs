import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSdkCalls, normPath } from './sdk-routes.mjs';
import { applyDocUsages } from './usages.mjs';

const swagger = { paths: { '/model-hub/datasets/{id}/rows/': { get: {}, post: {} }, '/x/': { get: {} } } };

test('paths normalize template syntaxes', () => {
  assert.equal(normPath('https://h/a/${id}/b/?q=1'), 'a/{}/b');
  assert.equal(normPath('/a/{dataset_id}/'), 'a/{}');
});
test('a literal path plus an HTTP verb links one operation; no verb links all methods', () => {
  const c = computeSdkCalls(swagger, [
    { id: 's#add', text: 'axios.post(`${base}/model-hub/datasets/${id}/rows/`)', consts: new Map() },
    { id: 's#any', text: 'url = "model-hub/datasets/{id}/rows/"', consts: new Map() },
    { id: 's#const', text: 'Routes.rows', consts: new Map([['rows', 'model-hub/datasets/{}/rows']]) },
  ]);
  assert.deepEqual(c.get('post /model-hub/datasets/{id}/rows/'), ['s#add', 's#any', 's#const']);
  assert.deepEqual(c.get('get /model-hub/datasets/{id}/rows/'), ['s#any', 's#const']);
  assert.equal(c.has('get /x/'), false);
});
test('doc usages: imports win over mentions; ambiguous names are not mentioned', () => {
  const a = { name: 'Alpha', importPaths: ['@p/x'], id: 'typescript:p/index/Alpha' };
  const b = { name: 'Betaaa', importPaths: ['from fi.x import Betaaa'], id: 'python:q/x/Betaaa' };
  const b2 = { name: 'Betaaa', importPaths: ['from fi.y import Betaaa'], id: 'python:r/y/Betaaa' };
  const shards = [{ package: { language: 'typescript' }, symbols: [a] }, { package: { language: 'python' }, symbols: [b, b2] }];
  applyDocUsages(shards, [{ url: '/docs/p', title: 'P', imports: new Set(['ts:@p/x:Alpha', 'py:fi.x:Betaaa']), words: new Set(['Alpha', 'Betaaa']) }]);
  assert.deepEqual(a.usages.docs, [{ url: '/docs/p', title: 'P', how: 'import' }]);
  assert.equal(b.usages.docs[0].how, 'import');
  assert.equal(b2.usages, undefined);
});
