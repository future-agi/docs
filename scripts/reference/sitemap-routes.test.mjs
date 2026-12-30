import test from 'node:test';
import assert from 'node:assert/strict';
import { referenceRoutesNotInSitemap, referenceSitemapRoutes } from '../../src/lib/reference/sitemap.mjs';

const model = (routes, deprecatedPackages = {}) => ({
  config: { publish: { deprecatedPackages } },
  routes: new Map(routes.map((r) => [r.route, r]))
});

test('referenceSitemapRoutes keeps the home, interface and package pages only', () => {
  const out = referenceSitemapRoutes(model([
    { route: '/reference', type: 'home' },
    { route: '/reference/python', type: 'language', language: 'python' },
    { route: '/reference/python/pkg', type: 'package', id: 'python:pkg' },
    { route: '/reference/python/pkg/-/readme', type: 'readme', id: 'python:pkg' },
    { route: '/reference/python/pkg/-/all', type: 'all', id: 'python:pkg' },
    { route: '/reference/python/pkg/mod', type: 'module', id: 'python:pkg/mod' },
    { route: '/reference/python/pkg/mod/Thing', type: 'symbol', id: 'python:pkg/mod#Thing' }
  ]));
  assert.deepEqual([...out].sort(), ['/reference', '/reference/python', '/reference/python/pkg']);
});

test('referenceSitemapRoutes leaves out retired packages', () => {
  const out = referenceSitemapRoutes(model([
    { route: '/reference/python/live', type: 'package', id: 'python:live' },
    { route: '/reference/python/retired', type: 'package', id: 'python:retired' }
  ], { 'python:retired': { status: 'Deprecated' } }));
  assert.deepEqual([...out], ['/reference/python/live']);
});

test('referenceRoutesNotInSitemap is every other route of the model', () => {
  const out = referenceRoutesNotInSitemap(model([
    { route: '/reference', type: 'home' },
    { route: '/reference/python/pkg', type: 'package', id: 'python:pkg' },
    { route: '/reference/python/pkg/mod', type: 'module', id: 'python:pkg/mod' },
    { route: '/reference/python/retired', type: 'package', id: 'python:retired' }
  ], { 'python:retired': { status: 'Deprecated' } }));
  assert.deepEqual(out, ['/reference/python/pkg/mod', '/reference/python/retired']);
});
