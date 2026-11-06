import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogue, catalogueSourceUrl } from './catalogue.mjs';

const PUBLIC_REPO = 'https://github.com/example/public-omega';

test('catalogue source URLs are absent when the public repository is unset or blank', (t) => {
  const previous = process.env.PUBLIC_OMEGA_REPO_URL;
  delete process.env.PUBLIC_OMEGA_REPO_URL;
  t.after(() => {
    if (previous === undefined) delete process.env.PUBLIC_OMEGA_REPO_URL;
    else process.env.PUBLIC_OMEGA_REPO_URL = previous;
  });
  for (const source of [catalogue.path, ...catalogue.entries.map((entry) => entry.source)]) {
    assert.equal(catalogueSourceUrl(source), null);
    for (const empty of [null, '', '   ']) assert.equal(catalogueSourceUrl(source, empty), null);
  }
});

test('one configured public repository supplies folder and entry URLs on main, never the snapshot commit', () => {
  for (const source of [catalogue.path, ...catalogue.entries.map((entry) => entry.source)]) {
    for (const base of [PUBLIC_REPO, `${PUBLIC_REPO}/`, `  ${PUBLIC_REPO}///  `]) {
      const url = catalogueSourceUrl(source, base);
      assert.equal(url, `${PUBLIC_REPO}/tree/main/${source}`);
      assert.ok(!url.includes(catalogue.commit));
      assert.ok(!url.includes('future-agi/omega'));
    }
  }
});
