// The Try it explorer loads an endpoint through one reader of the page's .apg element, whichever way
// the reader reaches it: Try it on the page, the explorer's own endpoint list (a fetched page), or a
// FastNav arrival. site-chrome-check.mjs A3 drives the list path in a browser.
//
// Launch-review finding (r3, P1): the list handler read its own subset of the attributes, without
// data-hidden-fields and data-content-type, so an upload endpoint chosen from the list sent no file
// (upload-dataset posted no body; add-rows-from-file posted JSON) while a direct open worked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const explorer = fs.readFileSync(path.join(ROOT, 'src/components/docs/ApiExplorer.astro'), 'utf8');
const playground = fs.readFileSync(path.join(ROOT, 'src/components/docs/ApiPlayground.astro'), 'utf8');

/** The body of `function name(...) { ... }` in the explorer's script. */
function fnBody(name) {
  const start = explorer.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `no function ${name}`);
  let depth = 0;
  for (let i = explorer.indexOf('{', start); i < explorer.length; i++) {
    if (explorer[i] === '{') depth++;
    else if (explorer[i] === '}' && --depth === 0) return explorer.slice(start, i + 1);
  }
  throw new Error(`unterminated ${name}`);
}

test('populateDrawer has one caller, loadPlayground, and every way in goes through it', () => {
  const calls = [...explorer.matchAll(/populateDrawer\(/g)].length;
  assert.equal(calls, 2, 'populateDrawer: its definition and exactly one call');
  assert.match(fnBody('loadPlayground'), /populateDrawer\(/);
  // Try it on the page, a FastNav arrival, and the list (which hands over the fetched page).
  assert.match(explorer, /window\.openApiExplorer = function\(\) \{\s*if \(!loadPlayground\(document\)\) return;/);
  assert.match(explorer, /addEventListener\('fastnav'[\s\S]{0,200}if \(!loadPlayground\(document\)\) return;/);
  assert.match(fnBody('attachSidebarListeners'), /if \(!loadPlayground\(doc\)\) return;/);
  assert.doesNotMatch(explorer.replace(fnBody('loadPlayground'), ''), /getAttribute\('data-(?:method|endpoint|request-body|parameters|hidden-fields|content-type)'\)/,
    'a second reader of the .apg attributes');
});

test('loadPlayground reads every attribute ApiPlayground writes', () => {
  const reader = fnBody('loadPlayground');
  const written = [...playground.matchAll(/\s(data-[a-z-]+)=\{/g)].map((m) => m[1]).filter((a) => a !== 'data-auth-scheme');
  assert.ok(written.includes('data-hidden-fields') && written.includes('data-content-type'), written.join(','));
  for (const attr of written) assert.ok(reader.includes(`'${attr}'`), `loadPlayground does not read ${attr}`);
});
