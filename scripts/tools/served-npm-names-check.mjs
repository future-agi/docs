// Refuse third-party-held Omega npm names in the final served directory.
// This is independent of the reference publish-lint baseline: no exemptions.
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

function decoded(text) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", commat: '@', sol: '/' };
  // JSON/JS slash and ASCII escapes, percent-encoded URLs and HTML entities.
  // Scan the raw text as well, so decoding can never erase a literal hit.
  for (let pass = 0; pass < 4; pass++) {
    const next = text
      .replace(/\\u\{([0-9a-f]{1,6})\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi,
        (whole, a, b, c) => {
          const n = Number.parseInt(a || b || c, 16);
          return n <= 0x10ffff ? String.fromCodePoint(n) : whole;
        })
      .replace(/\\\//g, '/')
      .replace(/%([0-9a-f]{2})/gi, (_, n) => String.fromCharCode(Number.parseInt(n, 16)))
      .replace(/&#(?:x([0-9a-f]+)|(\d+));?/gi, (whole, hex, dec) => {
        const n = Number.parseInt(hex || dec, hex ? 16 : 10);
        return n <= 0x10ffff ? String.fromCodePoint(n) : whole;
      })
      .replace(/&(amp|lt|gt|quot|apos|commat|sol);/g, (_, name) => entities[name]);
    if (next === text) break;
    text = next;
  }
  return text;
}

export function heldOmegaNames(text) {
  const unescaped = decoded(text);
  // Shiki can split a module specifier across several span elements.
  const visible = unescaped.replace(/<[^>]*>/g, '');
  const names = new Set();
  for (const value of [text, unescaped, visible]) {
    for (const match of value.matchAll(/@omega\/[^\s<>"'`\\]*/gi)) names.add(match[0]);
  }
  return [...names].sort();
}

export function checkServedNpmNames(root) {
  root = resolve(root);
  if (!lstatSync(root).isDirectory() || lstatSync(root).isSymbolicLink()) {
    throw new Error('served npm-name check requires a real output directory');
  }
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const file = resolve(dir, name);
      const stat = lstatSync(file);
      if (stat.isSymbolicLink()) throw new Error(`symlink in served output: ${relative(root, file)}`);
      if (stat.isDirectory()) walk(file);
      else if (stat.isFile()) files.push(file);
      else throw new Error(`non-regular served output: ${relative(root, file)}`);
    }
  };
  walk(root);
  if (files.length === 0) throw new Error('served npm-name check refuses empty output');
  const hits = [];
  for (const file of files) {
    const bytes = readFileSync(file);
    const views = [bytes];
    const limits = { maxOutputLength: 64 * 1024 * 1024 };
    if (/\.gz$/i.test(file) || (bytes[0] === 0x1f && bytes[1] === 0x8b)) {
      views.push(gunzipSync(bytes, limits));
    } else if (/\.br$/i.test(file)) {
      views.push(brotliDecompressSync(bytes, limits));
    }
    // Preserve the site's fail-closed malformed-search control, including its
    // compressed twin. Parse the content, never the compressed transport bytes.
    if (/\.json$/i.test(file.replace(/\.(?:gz|br)$/i, ''))) {
      try { JSON.parse(views.at(-1).toString('utf8')); }
      catch { throw new Error(`malformed served JSON: ${relative(root, file)}`); }
    }
    const names = [...new Set(views.flatMap((view) => heldOmegaNames(view.toString('utf8'))))];
    if (names.length) hits.push({ file: relative(root, file), names });
  }
  if (hits.length) {
    throw new Error(`third-party-held Omega npm names in ${hits.length} served file(s):\n` +
      hits.map(({ file, names }) => `${file}: ${names.join(', ')}`).join('\n'));
  }
  return { files: files.length };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const result = checkServedNpmNames(process.argv[2] || 'dist');
    console.log(`served npm names: checked ${result.files} files; no third-party-held Omega scope`);
  } catch (error) {
    console.error(`served npm names: ${error.message}`);
    process.exitCode = 1;
  }
}
