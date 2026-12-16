import test from 'node:test';
import assert from 'node:assert/strict';
import { patchPagefindJs, PATCH_MARKER } from './patch-pagefind-stemming.mjs';

test('patchPagefindJs injects stem hint preloading before search and is idempotent', async () => {
  const sample = 'var init_pagefind=()=>{};var search=async(term,options2)=>{init_pagefind();return await pagefind.search(term,options2)};';
  const patched = patchPagefindJs(sample);
  assert.ok(patched.includes(PATCH_MARKER));
  assert.equal(patchPagefindJs(patched), patched, 'second pass is a no-op');

  const preloaded = [];
  const searched = [];
  const fn = new Function('pagefind', `${patched.replace(/var init_pagefind=\(\)=>\{\};/, 'var init_pagefind=()=>{};')} return { search };`);
  const api = fn({
    async preload(h) { preloaded.push(h); },
    async search(t) { searched.push(t); return { results: [] }; },
  });
  await api.search('memory');
  await api.search('memories');
  await api.search('connectors');
  await api.search('packages');
  await api.search('activity');
  await api.search('running evaluations');
  await api.search('retrieval');

  assert.equal(preloaded[0], 'memory memori');
  assert.equal(preloaded[1], 'memories memori memorie');
  assert.equal(preloaded[2], 'connectors connector');
  assert.ok(preloaded[3].split(' ').includes('packag'));
  assert.ok(preloaded[4].split(' ').includes('activ'));
  assert.ok(preloaded[5].split(' ').includes('run'));
  assert.ok(preloaded[5].split(' ').includes('evalu'));
  assert.ok(preloaded[6].split(' ').includes('retriev'));
  assert.deepEqual(searched, ['memory', 'memories', 'connectors', 'packages', 'activity', 'running evaluations', 'retrieval']);
});
