#!/usr/bin/env node
/**
 * Synthetic data at the planned scale (about 21k pages), for the build budget:
 *   node src/lib/reference/__fixtures__/synth.mjs <outDir> [scale]
 * Shapes follow the real inventory: one huge TS root barrel, many small packages,
 * 1.4k REST operations and 2k schemas, with docs, signatures, params and members.
 */
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve(process.argv[2] || 'synth');
const scale = Number(process.argv[3] || 1);
const COMMIT = 'a'.repeat(40);
const src = (id) => ({ id, repo: 'future-agi/omega', commit: COMMIT, publicSourceLinks: false, generator: { name: 'synth', version: '1' } });
const doc = (n) => ({ summary: `Does thing number ${n}.`, markdown: `Does thing number ${n}.\n\nLonger text for ${n}, with \`code\` and a [link](/docs/x).`, html: `<p>Does thing number ${n}.</p><p>Longer text for ${n}, with <code>code</code> and a <a href="/docs/x">link</a>.</p>` });
const tt = (text) => ({ text });
const param = (i) => ({ name: `arg${i}`, type: tt('string | number'), optional: i % 2 === 0, doc: doc(i) });
function write(lang, slug, shard) {
  fs.mkdirSync(path.join(out, lang), { recursive: true });
  const { symbols, ...rest } = shard;
  fs.writeFileSync(path.join(out, lang, `${slug}.json`), JSON.stringify({ ...rest, symbols: [] }).replace('"symbols":[]', '"symbols":[\n' + symbols.map((s) => JSON.stringify(s)).join(',\n') + '\n]') + '\n');
}
function tsPackage(slug, name, mods, perMod, group) {
  const P = `typescript:${slug}`;
  const modules = [], symbols = [];
  for (let m = 0; m < mods; m++) {
    const ms = m === 0 ? 'index' : `sub${m}`;
    modules.push({ id: `${P}/${ms}`, slug: ms, importPath: m === 0 ? name : `${name}/sub${m}`, summary: `Module ${ms}.`, symbolCount: perMod(m) });
    for (let i = 0; i < perMod(m); i++) {
      const kind = ['function', 'interface', 'type', 'class', 'variable'][i % 5];
      const nm = `${kind[0].toUpperCase()}${kind.slice(1)}${m}x${i}`;
      const s = { id: `${P}/${ms}/${nm}`, name: nm, slug: nm, kind, module: `${P}/${ms}`, importPaths: [m === 0 ? name : `${name}/sub${m}`], doc: i % 3 ? doc(i) : undefined, source: { path: `packages/${slug}/src/dir${i % 17}/file${i}.ts`, line: i + 1 } };
      if (kind === 'function' || kind === 'class') s.signatures = [{ text: tt(`${nm}(a: string, b: number, options?: { retries: number; timeout: number }): Promise<void>`), parameters: [param(1), param(2), param(3)], returns: { type: tt('Promise<void>'), doc: doc(1) } }];
      if (kind === 'interface' || kind === 'class') s.members = Array.from({ length: 6 }, (_, k) => ({ name: `m${k}`, anchor: `m${k}`, kind: k % 2 ? 'method' : 'property', type: tt('string'), doc: doc(k), ...(k % 2 ? { signatures: [{ text: tt(`m${k}(x: string): void`), parameters: [param(1)] }] } : {}) }));
      if (kind === 'type' || kind === 'variable') s.type = tt('string | number');
      if (i % 7 === 0) s.usages = { docs: [{ title: 'Guide', url: '/docs/omega/guide', how: 'import' }], examples: [{ path: 'examples/a/main.ts', evidence: 'passed' }] };
      symbols.push(s);
    }
  }
  write('typescript', slug, { schemaVersion: 1, source: src('omega'), package: { id: P, language: 'typescript', name, slug, project: 'typescript', group, summary: `Package ${name}.`, version: '1.0.0' }, modules, symbols });
}
tsPackage('omega-core', '@future-agi/omega-core', 30, (m) => (m === 0 ? Math.round(8300 * scale) : Math.round(60 * scale)), 'Agent framework');
for (let p = 0; p < 22; p++) tsPackage(`omega-pkg${p}`, `@future-agi/omega-pkg${p}`, 4, (m) => Math.round(80 * scale), 'Agent framework');
for (let p = 0; p < 44; p++) tsPackage(`traceai-p${p}`, `@traceai/p${p}`, 1, () => Math.round(16 * scale), 'Tracing');
function pyPackage(slug, name, n) {
  const P = `python:${slug}`;
  const modules = [{ id: `${P}/evals`, slug: 'evals', importPath: 'fi.evals', summary: 'Evals.' }];
  const symbols = Array.from({ length: n }, (_, i) => ({ id: `${P}/evals/Metric${i}`, name: `Metric${i}`, slug: `Metric${i}`, kind: i % 2 ? 'class' : 'module-function', module: `${P}/evals`, importPaths: ['fi.evals'], doc: doc(i), signatures: [{ text: tt(`metric_${i}(x: str, *, y: int = 1) -> float`), parameters: [param(1), param(2)], returns: { type: tt('float') } }], members: i % 2 ? Array.from({ length: 4 }, (_, k) => ({ name: `f${k}`, anchor: `f${k}`, kind: 'method', doc: doc(k) })) : undefined }));
  write('python', slug, { schemaVersion: 1, source: { ...src('agent-learning-kit'), publicSourceLinks: true }, package: { id: P, language: 'python', name, slug, project: 'python', group: 'Evaluation', summary: `Package ${name}.` }, modules, symbols });
}
pyPackage('agent-learning-kit', 'agent-learning-kit', Math.round(2800 * scale));
for (let p = 0; p < 48; p++) pyPackage(`traceai-py${p}`, `traceai-py${p}`, Math.round(8 * scale));
// REST
{
  const P = 'rest:futureagi';
  const tags = Array.from({ length: 21 }, (_, i) => `tag${i}`);
  const modules = [...tags, 'schemas'].map((t) => ({ id: `${P}/${t}`, slug: t, importPath: t }));
  const symbols = [];
  const nOps = Math.round(1427 * scale), nSch = Math.round(2027 * scale);
  for (let i = 0; i < nOps; i++) { const t = tags[i % 21]; symbols.push({ id: `${P}/${t}/op${i}`, name: `op${i}`, slug: `op${i}`, kind: 'operation', module: `${P}/${t}`, doc: doc(i), rest: { method: ['get', 'post', 'put', 'delete'][i % 4], path: `/api/v1/thing${i}/{id}/`, operationId: `op${i}`, tags: [t], parameters: [{ name: 'id', in: 'path', required: true, type: tt('string'), doc: doc(1) }, { name: 'q', in: 'query', type: tt('string') }], requestBody: { contentType: 'application/json', schema: tt('Body') }, responses: [{ status: '200', description: 'OK', schema: tt('Resp') }, { status: '400', description: 'Bad' }], security: ['X-Api-Key'], badges: ['sdk'] } }); }
  for (let i = 0; i < nSch; i++) symbols.push({ id: `${P}/schemas/Schema${i}`, name: `Schema${i}`, slug: `Schema${i}`, kind: 'schema', module: `${P}/schemas`, doc: doc(i), schema: { type: 'object', required: ['id'], properties: Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`field${k}`, { type: 'string', description: `Field ${k}` }])) } });
  write('rest', 'futureagi', { schemaVersion: 1, source: { ...src('future-agi'), publicSourceLinks: true }, package: { id: P, language: 'rest', name: 'Future AGI REST API', slug: 'futureagi', project: 'rest-mcp', group: 'Platform client', summary: 'REST.' }, modules, symbols });
  const M = 'mcp:futureagi';
  write('mcp', 'futureagi', { schemaVersion: 1, source: src('future-agi'), package: { id: M, language: 'mcp', name: 'Future AGI MCP server', slug: 'futureagi', project: 'rest-mcp', group: 'Platform client', summary: 'MCP.' }, modules: [{ id: `${M}/tools`, slug: 'tools', importPath: 'tools' }], symbols: Array.from({ length: 92 }, (_, i) => ({ id: `${M}/tools/tool${i}`, name: `tool${i}`, slug: `tool${i}`, kind: 'tool', module: `${M}/tools`, doc: doc(i), signatures: [{ text: tt(`tool${i}(a: string)`), parameters: [param(1)] }], tool: { operation: `${P}/tag${((i * 4) % nOps) % 21}/op${(i * 4) % nOps}` } })) });
}
console.log('synth written to', out);
