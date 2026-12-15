// ref-policy: the two withdrawn omega-core symbol pages redirect to the package page.
//   node --test scripts/reference/withdrawn-redirects.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { WITHDRAWN_SYMBOL_IDS, referenceRedirects, withdrawnSymbolRedirects } from '../../src/lib/reference/redirects.mjs';

const OLD = [
  '/reference/typescript/omega-core/ANTHROPIC_OAUTH_BETA_HEADER',
  '/reference/typescript/omega-core/ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK',
];
const PACKAGE = '/reference/typescript/omega-core';

test('a withdrawn symbol redirects to its package only while the model lacks it', () => {
  const pkg = { pkg: { id: 'typescript:omega-core' }, route: PACKAGE };
  const without = { symbols: new Map(), packages: new Map([[pkg.pkg.id, pkg]]) };
  assert.deepEqual(withdrawnSymbolRedirects(without), Object.fromEntries(OLD.map((r) => [r, PACKAGE])));
  const withOne = { symbols: new Map([[WITHDRAWN_SYMBOL_IDS[0], {}]]), packages: without.packages };
  assert.equal(Object.keys(withdrawnSymbolRedirects(withOne)).length, 1);
  assert.deepEqual(withdrawnSymbolRedirects({ symbols: new Map(), packages: new Map() }), {});
});

test('the committed data redirects both old URLs to the omega-core package page', () => {
  const map = referenceRedirects();
  for (const from of OLD) assert.equal(map[from], PACKAGE, from);
  assert.equal(map[PACKAGE], undefined, 'the target must not redirect again');
});
