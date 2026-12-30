import test from 'node:test';
import assert from 'node:assert/strict';
import { LEGACY_IDS } from './legacy.mjs';
import { hubNoindexRoutes } from './sitemap.mjs';

test('hubNoindexRoutes lists the old /hub/<id> URLs and /hub/makers with no registry', () => {
  const routes = hubNoindexRoutes(null);
  assert.equal(routes.size, LEGACY_IDS.length + 1);
  assert.ok(routes.has('/hub/makers'));
  for (const id of LEGACY_IDS) assert.ok(routes.has(`/hub/${id}`));
});

test('hubNoindexRoutes adds registry redirects and tombstones, not entries', () => {
  const routes = hubNoindexRoutes({
    entries: [{ ref: 'acme/live' }],
    tombstones: [{ ref: 'acme/gone' }],
    redirects: [{ from: 'acme/old', to: 'acme/live' }]
  });
  assert.ok(routes.has('/hub/acme/gone'));
  assert.ok(routes.has('/hub/acme/old'));
  assert.ok(!routes.has('/hub/acme/live'));
});
