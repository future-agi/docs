import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getModel, LANGS } from '../../../src/lib/reference/load.mjs';
import { llmsTxt, packageLlmsTxt } from '../../../src/lib/reference/markdown.mjs';
import { symbolRows } from '../../../src/lib/reference/search.mjs';
import { checkServedNpmNames, heldOmegaNames } from '../../tools/served-npm-names-check.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const data = join(root, 'src/data/reference');
const clean = (text, label) => assert.equal(heldOmegaNames(text).length, 0, `${label}: held npm scope must be mapped by the reference producer`);

// Use committed producer output, not a stand-in: the earlier synthetic mapping tests
// passed while all 36 real Omega shards still contained the old workspace names.
test('committed reference producer output contains no held npm scope in any JSON field or key', () => {
  const failures = [];
  for (const lang of LANGS) {
    for (const file of readdirSync(join(data, lang)).filter((name) => name.endsWith('.json'))) {
      if (heldOmegaNames(readFileSync(join(data, lang, file), 'utf8')).length) failures.push(`${lang}/${file}`);
    }
  }
  assert.equal(failures.length, 0, `stale reference producer output: ${failures.join(', ')}`);
});

test('reference llms, package llms, search and root llms package inputs are scope-free', () => {
  const model = getModel({ dir: data, fresh: true });
  assert.ok(model.packages.size > 0, 'real reference data must be present');
  clean(llmsTxt(model), 'reference/llms.txt');
  for (const entry of model.packages.values()) {
    clean(packageLlmsTxt(model, entry), `${entry.route}/llms.txt`);
    // The root /llms.txt producer renders these fields from this same model.
    clean(JSON.stringify([entry.pkg.name, entry.pkg.summary, entry.route]), 'llms.txt reference entry');
  }
  for (const lang of LANGS) clean(JSON.stringify(symbolRows(model, lang)), `reference/-/search/${lang}.json`);
});

// Full-build coverage: REFERENCE_SERVED_DIR=dist node --test <this file>.
// No exclusions, alternate decoding, sanitization or guard changes. Missing output
// fails instead of being treated as an empty passing tree.
if (process.env.REFERENCE_SERVED_DIR) {
  test('every built reference asset and root llms.txt passes the unchanged served guard', () => {
    const dist = resolve(process.env.REFERENCE_SERVED_DIR);
    const result = checkServedNpmNames(join(dist, 'reference'));
    assert.ok(result.files > 0);
    clean(readFileSync(join(dist, 'llms.txt'), 'utf8'), 'llms.txt');
  });
}
