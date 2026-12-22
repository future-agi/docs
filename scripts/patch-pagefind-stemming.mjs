#!/usr/bin/env node
/**
 * Patches Pagefind's generated `pagefind.js` so `search(term, options)` preloads
 * English Snowball stem prefixes before index chunk lookup.
 *
 * Pagefind 1.4 splits index chunks alphabetically on stemmed tokens (e.g.
 * "memory" / "memories" -> "memori", "packages" -> "packag", "activity" ->
 * "activ"), while the JS loader picks chunks using unstemmed query tokens.
 * Without preloading the stem prefix, a chunk boundary causes `pf.search(...)`
 * to miss pages stored in the preceding chunk.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expandStemHints } from '../src/lib/search-config.mjs';

export const PATCH_MARKER = '__fagiStemHints';

export function patchPagefindJs(source) {
  if (source.includes(PATCH_MARKER)) return source;
  const target = 'var search=async(term,options2)=>{init_pagefind();return await pagefind.search(term,options2)};';
  if (!source.includes(target)) {
    throw new Error('Could not find expected `var search=` export in pagefind.js');
  }
  const helperSrc = expandStemHints.toString();
  const replacement =
    `var ${PATCH_MARKER}=${helperSrc};` +
    `var search=async(term,options2)=>{init_pagefind();var h=${PATCH_MARKER}(term);if(h)await pagefind.preload(h,options2);return await pagefind.search(term,options2)};`;
  return source.replace(target, replacement);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = path.resolve(process.argv[2] || 'dist/pagefind');
  const file = path.join(dir, 'pagefind.js');
  const src = fs.readFileSync(file, 'utf8');
  const patched = patchPagefindJs(src);
  if (patched !== src) {
    fs.writeFileSync(file, patched);
    console.log(`patch-pagefind-stemming: patched ${file}`);
  } else {
    console.log(`patch-pagefind-stemming: already patched ${file}`);
  }
}
