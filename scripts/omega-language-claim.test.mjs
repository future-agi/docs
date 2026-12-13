// The Build an agent path must not call Omega a Python framework: Python gets a client and framework adapters.
// Run: node --test scripts/omega-language-claim.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const PAGE = 'src/pages/docs/get-started/choose-your-path.mdx';

test('choose-your-path describes Omega as a TypeScript framework with a Python client and adapters', () => {
  const text = readFileSync(PAGE, 'utf-8');
  const omega = text.split('\n').find((line) => line.startsWith('**Omega** is'));
  assert.ok(omega, 'the Build an agent path must keep its Omega paragraph');
  assert.doesNotMatch(omega, /TypeScript (?:and|&) Python framework/);
  assert.match(omega, /TypeScript framework/);
  assert.match(omega, /pip install omega-client/);
  for (const route of ['/docs/omega/deploy/connect-from-python', '/docs/omega/deploy/frameworks']) {
    assert.ok(omega.includes(`](${route})`), `the paragraph must link ${route}`);
    assert.ok(existsSync(`src/pages${route}.mdx`) || existsSync(`src/pages${route}/index.mdx`), `${route} must exist`);
  }
});
