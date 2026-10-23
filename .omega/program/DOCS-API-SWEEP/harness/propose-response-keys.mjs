#!/usr/bin/env node
// Fix round 2 after ruling 105 (finding 1): draft the responseKeys decisions for review. For every key a
// plain documenting serializer marks required=False, and every page whose response holds it, list the
// chains from the page's handler to the lines that quote the key (self.method calls, module functions,
// imported functions, and a serializer class's to_representation, to depth 3), each link with the block
// and guards on its way (python-blocks.mjs needleBranch). The writer reads every chain against the code and
// picks one; nothing here is committed as proof by itself.
//   node propose-response-keys.mjs <future-agi repo> <ref> <out.json>
import fs from 'node:fs';
import { loadBackendSource } from '../../../../scripts/tools/api-backend-source.mjs';
import { readContractPages, loadEvidence, loadViews } from '../../../../scripts/tools/api-contract-check.mjs';
import { contractsFromSwagger, schemaLookupFromSwagger } from '../../../../src/lib/api/backend-contract.mjs';
import { resolveResponseSerializers, responseRoots } from '../../../../src/lib/api/response-serializers.mjs';
import { needleBranch } from '../../../../src/lib/api/python-blocks.mjs';
import { pythonSymbolSource } from '../../../../src/lib/api/python-source.mjs';
import { classResolver, functionResolver } from '../../../../src/lib/api/python-calls.mjs';

const [repo, ref, out] = process.argv.slice(2);
const b = loadBackendSource({ git: repo, ref });
const views = loadViews().pages;
const roots = responseRoots(readContractPages(), contractsFromSwagger(b.doc), loadEvidence(), schemaLookupFromSwagger(b.doc), views);
const { entries } = resolveResponseSerializers(roots, b.readFile);
const reader = (p) => b.readFile(p);
const resolveClass = classResolver(reader);
const resolveFunction = functionResolver(reader);
const textOf = new Map();
const text = (f) => { if (!textOf.has(f)) { try { textOf.set(f, b.readFile(f)); } catch { textOf.set(f, ''); } } return textOf.get(f); };

/** The callees a source names: [{ file, symbol, source, name }]. */
function callees(file, symbol, source) {
  const cls = symbol.includes('.') ? symbol.split('.')[0] : null;
  const outList = [];
  const seen = new Set();
  for (const m of source.matchAll(/\bself\.(\w+)\(/g)) {
    if (!cls || seen.has(m[1])) continue;
    seen.add(m[1]);
    const s = pythonSymbolSource(text(file), `${cls}.${m[1]}`);
    if (s) outList.push({ file, symbol: `${cls}.${m[1]}`, source: s, name: m[1] });
  }
  for (const m of source.matchAll(/(?<![.\w])([A-Za-z_]\w*)\(/g)) {
    const n = m[1];
    if (seen.has(n) || /^(?:str|int|float|len|list|dict|set|bool|isinstance|super|print|min|max|sum|any|all|round|sorted|getattr|hasattr|range|enumerate|zip|tuple|Response)$/.test(n)) continue;
    seen.add(n);
    const fn = resolveFunction(n, file, source);
    if (fn) { outList.push({ file: fn.file, symbol: n, source: fn.source, name: n }); continue; }
    const c = resolveClass(n, file, source);
    if (c) {
      const s = pythonSymbolSource(text(c.file), `${n}.to_representation`);
      if (s) outList.push({ file: c.file, symbol: `${n}.to_representation`, source: s, name: n });
    }
  }
  return outList;
}

function chains(file, symbol, key, depth = 0, path = []) {
  const source = pythonSymbolSource(text(file), symbol);
  if (!source) return [];
  const found = [];
  for (const l of source.split('\n')) {
    if (!(l.includes(`"${key}"`) || l.includes(`'${key}'`))) continue;
    const needle = l.trim();
    { const b = needleBranch(source, needle); found.push([...path, { file, symbol, needle, count: b.count, branch: b.branches.map((x) => `${x.kind}:${x.header}`).join(" | ") || null }]); }
  }
  if (depth >= 3) return found;
  for (const c of callees(file, symbol, source)) {
    if (path.some((p) => p.symbol === c.symbol)) continue;
    const line = source.split('\n').find((l) => new RegExp(String.raw`\b${c.name}\(`).test(l));
    if (!line) continue;
    const needle = line.trim();
    { const b = needleBranch(source, needle); found.push(...chains(c.file, c.symbol, key, depth + 1, [...path, { file, symbol, needle, count: b.count, branch: b.branches.map((x) => `${x.kind}:${x.header}`).join(" | ") || null }])); }
  }
  return found;
}

const result = {};
for (const [r, e] of Object.entries(entries)) {
  if (!e.marked?.length) continue;
  result[r] = { serializer: e.serializer, file: e.file, keys: {} };
  for (const key of e.marked) {
    result[r].keys[key] = {};
    for (const rel of e.pages) {
      const v = views[rel];
      const hs = v.symbol.includes('.') ? v.symbol : `${v.symbol}.${v.handler}`;
      result[r].keys[key][rel] = chains(v.file, hs, key);
    }
  }
}
fs.writeFileSync(out, JSON.stringify(result, null, 1) + '\n');
for (const [r, x] of Object.entries(result)) {
  for (const [k, pages] of Object.entries(x.keys)) {
    for (const [rel, cs] of Object.entries(pages)) {
      const kinds = cs.map((c) => (c.some((l) => l.count !== 1) ? 'dup' : c.some((l) => l.branch) ? 'branch' : 'plain'));
      console.log(`${r}.${k} ${rel.replace('src/pages/docs/api/', '')}: ${cs.length} chain(s) [${kinds.join(',')}]`);
    }
  }
}
