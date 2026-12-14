#!/usr/bin/env node
/**
 * Patches Pagefind's generated `pagefind.js` so `search(term, options)` preloads
 * English Snowball stem prefixes before index chunk lookup.
 *
 * Pagefind 1.4 splits index chunks alphabetically on stemmed tokens (e.g.
 * "memory" / "memories" -> "memori"), while the JS loader picks chunks using
 * unstemmed query tokens. Without preloading the stem prefix, a chunk boundary
 * between "memori" and "memory" causes `pf.search("memory")` to miss every page
 * stored in the preceding chunk.
 */
import fs from 'node:fs';
import path from 'node:path';

export const PATCH_MARKER = '__fagiStemHints';

export function patchPagefindJs(source) {
  if (source.includes(PATCH_MARKER)) return source;
  const target = 'var search=async(term,options2)=>{init_pagefind();return await pagefind.search(term,options2)};';
  if (!source.includes(target)) {
    throw new Error('Could not find expected `var search=` export in pagefind.js');
  }
  const replacement =
    `var ${PATCH_MARKER}=(t)=>String(t||"").trim().split(/[\\s-]+/).reduce((a,w)=>{` +
    `var c=w.toLowerCase().replace(/[^a-z0-9]/g,"");` +
    `if(c.length>=2)a.push(c);` +
    `if(c.length>=5&&c.endsWith("ies"))a.push(c.slice(0,-3)+"i");` +
    `if(c.length>=4&&c.endsWith("y"))a.push(c.slice(0,-1)+"i");` +
    `if(c.length>=6&&c.endsWith("ing"))a.push(c.slice(0,-3));` +
    `if(c.length>=5&&c.endsWith("ed"))a.push(c.slice(0,-2));` +
    `if(c.length>=4&&c.endsWith("s")&&!c.endsWith("ss"))a.push(c.slice(0,-1));` +
    `return a},[]).join(" ");` +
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
