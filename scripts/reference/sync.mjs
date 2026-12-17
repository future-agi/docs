#!/usr/bin/env node
// Platform reference sync: Future AGI Python + TypeScript SDKs, REST API and
// MCP server -> normalized shards under src/data/reference/.
//
//   node scripts/reference/sync.mjs                  regenerate shards (and the lock's input hashes)
//   node scripts/reference/sync.mjs --check          regenerate in memory, fail on any byte difference (full check)
//   node scripts/reference/sync.mjs --check --quick  needs no sources: schema, routes, lock, hashes, size
//   --offline    never fetch; fail when a pinned source is missing
//   --only a,b   limit to package ids (not allowed with --check)
//
// Omega step (omega/step.mjs): Omega's own extractors on an Omega checkout -> the Omega shards and omega-index.json.
//   node scripts/reference/sync.mjs --omega <checkout>           (or --omega alone with OMEGA_REPO set, as sync:omega reads it)
//   node scripts/reference/sync.mjs --omega <checkout> --check   extract into a temp dir, exit 1 on any difference
//   --allow-dirty   accept uncommitted changes in the checkout (local experiments; check:reference rejects the output)
// The quick check fails when the Omega shards' commit differs from omega.lock.json (omega/drift.mjs).
//
// Environment: REFERENCE_SOURCES_DIR (pre-cloned sources), REFERENCE_PYTHON (python with griffe; the Omega
// step passes it to Omega's driver, which then treats a missing griffe as an error instead of a skip).
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { REPO_ROOT, resolveAll } from './fetch-sources.mjs';
import { extractPython, pyprojectMeta } from './platform/python.mjs';
import { extractTsPackage } from './platform/ts-extract.mjs';
import { discoverTsPackages } from './platform/typescript.mjs';
import { buildRest, buildMcp, linkMcp } from './platform/openapi.mjs';
import { computeSdkCalls, routeConstants, unitsFromShard } from './platform/sdk-routes.mjs';
import { scanDocs, applyDocUsages } from './platform/usages.mjs';
import { SIDECAR, buildSidecar } from './platform/usages-sidecar.mjs';
import { referenceChecks } from './lib/site-checks.mjs';
import { finalizeShard, npmSlug, pypiSlug, sha256, shardFile, stableStringify } from './lib/model.mjs';
import { quickCheck } from './lib/checks.mjs';
import { deniedTextIn } from './lib/denied-text.mjs';
import { releaseVersionFromRef, syncOmegaReference } from './omega/step.mjs';

export const DATA = join(REPO_ROOT, 'src', 'data', 'reference');
const INDEX = join(DATA, 'platform-index.json');
const LOCK = join(REPO_ROOT, 'reference.lock.json');
const OMEGA_LOCK = join(REPO_ROOT, 'omega.lock.json');
const CONFIG = JSON.parse(readFileSync(join(REPO_ROOT, 'scripts', 'reference', 'reference.config.json'), 'utf8'));
const read = (p) => readFileSync(p, 'utf8');

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };

const groupFor = (name) => { for (const r of CONFIG.groupRules) if (new RegExp(r.match, 'i').test(name)) return r.group; return 'Platform client'; };

/** Writes src/data/reference/usages.json (all shards, Omega's included) when it changed. */
function writeSidecar() {
  const text = buildSidecar(REPO_ROOT, DATA);
  const p = join(DATA, SIDECAR);
  if (existsSync(p) && read(p) === text) return false;
  writeFileSync(p, text);
  return true;
}

function pythonBin() {
  if (process.env.REFERENCE_PYTHON) return process.env.REFERENCE_PYTHON;
  const venv = join(REPO_ROOT, '.cache', 'reference-venv', 'bin', 'python');
  if (existsSync(venv)) return venv;
  throw new Error('No Python with griffe. Run: python3 -m venv .cache/reference-venv && .cache/reference-venv/bin/pip install -r scripts/reference/platform/py/requirements.txt (or set REFERENCE_PYTHON).');
}

function assemble({ id, lock, tool, frag, pkg }) {
  const s = lock.sources[id];
  const shard = {
    schemaVersion: 1,
    source: { id, repo: s.repo, commit: s.commit, ...(s.ref ? { ref: s.ref } : {}), publicSourceLinks: true, generator: { name: 'unified-docs/reference-platform', version: '1', tool } },
    package: { ...frag.package, ...pkg },
    modules: frag.modules, symbols: frag.symbols, diagnostics: frag.diagnostics ?? [],
  };
  finalizeShard(shard);
  shard.modules = shard.modules.filter((m) => m.symbolCount > 0);
  const total = shard.symbols.length;
  const doc = shard.symbols.filter((x) => x.doc?.markdown).length;
  shard.diagnostics = shard.diagnostics.filter((d) => d.code !== 'undocumented');
  shard.diagnostics.push({ code: 'doc-coverage', message: `${doc} of ${total} symbols have a doc comment` });
  return shard;
}

function registryOf(lock, id, kind, name) {
  // publish.registry in the config overrides the lock (spec D6: a registry name we do not own is "not published").
  const over = CONFIG.publish?.registry?.[id];
  const r = over ? { ...(lock.registry?.[id] ?? {}), ...over } : lock.registry?.[id];
  if (!r) return { reg: { kind, name }, install: undefined };
  return { reg: { kind, name, published: r.published, ...(r.published && r.latest ? { latest: r.latest } : {}) }, published: r.published };
}

function pyPackage(meta, c, lock) {
  const slug = pypiSlug(meta.name);
  const former = CONFIG.formerSlugs?.[`python:${slug}`];
  const { reg, published } = registryOf(lock, `python:${slug}`, 'pypi', meta.name);
  return {
    id: `python:${slug}`, language: 'python', name: meta.name, slug, project: 'python', group: groupFor(meta.name), version: meta.version,
    registry: reg, ...(published ? { install: `pip install ${meta.name}` } : {}), summary: meta.description ?? meta.name, edition: 'oss',
    status: published === false ? 'unpublished' : 'stable', ...(former ? { formerSlugs: former } : {}),
  };
}

function tsPackage(pkg, lock) {
  const slug = npmSlug(pkg.name);
  const { reg, published } = registryOf(lock, `typescript:${slug}`, 'npm', pkg.name);
  return {
    id: `typescript:${slug}`, language: 'typescript', name: pkg.name, slug, project: 'typescript', group: groupFor(pkg.name), version: pkg.version,
    registry: reg, ...(published ? { install: `npm install ${pkg.name}` } : {}), summary: pkg.description ?? pkg.name, edition: 'oss',
    status: published === false ? 'unpublished' : 'stable',
  };
}

export async function generate({ lock, dirs, only }) {
  const want = (id) => !only || only.has(id);
  const shards = [];
  const sdkSources = []; // for REST<->SDK call mapping
  const swaggerText = read(join(dirs['future-agi'], 'api_contracts/openapi/swagger.json'));
  const mcpText = read(join(dirs['future-agi'], 'futureagi/mcp_server/catalog/tools.generated.json'));
  const swagger = JSON.parse(swaggerText);
  const mcp = JSON.parse(mcpText);
  const inputs = {
    swagger: { source: 'future-agi', path: 'api_contracts/openapi/swagger.json', sha256: sha256(swaggerText) },
    mcp: { source: 'future-agi', path: 'futureagi/mcp_server/catalog/tools.generated.json', sha256: sha256(mcpText) },
  };
  const griffeTool = `griffe@${lock.tools.griffe}`;
  const tsTool = `typescript@${ts.version}`;
  if (ts.version !== lock.tools.typescript) throw new Error(`typescript ${ts.version} installed, lock pins ${lock.tools.typescript}`);

  // ---- Python
  const entries = [];
  for (const c of CONFIG.python) {
    if (c.discover) {
      const parent = c.discover.replace(/\/\*$/, '');
      for (const e of readdirSync(join(dirs[c.source], parent)).sort()) {
        const rel = `${parent}/${e}`;
        const pp = join(dirs[c.source], rel, 'pyproject.toml');
        if (!existsSync(pp)) continue;
        let inc = [...read(pp).matchAll(/include\s*=\s*"([^"]+)"/g)].map((m) => m[1]);
        if (!inc.length) inc = readdirSync(join(dirs[c.source], rel)).filter((n) => /^traceai_\w+$/.test(n) && existsSync(join(dirs[c.source], rel, n, '__init__.py')));
        if (inc.length) entries.push({ source: c.source, dir: rel, root: rel, include: inc, sourcePrefix: rel });
      }
    } else entries.push(c);
  }
  const py = pythonBin();
  for (const c of entries) {
    const base = dirs[c.source];
    const meta = pyprojectMeta(join(base, c.dir));
    const pkg = pyPackage(meta, c, lock);
    if (!want(pkg.id)) continue;
    const frag = extractPython({ python: py, root: join(base, c.root), pyprojectDir: join(base, c.dir), cfg: { name: meta.name, top: c.include[0].split('.')[0], include: c.include, strip: c.strip ?? 1, sourcePrefix: c.sourcePrefix ?? '' } });
    frag.package = {};
    const shard = assemble({ id: c.source, lock, tool: griffeTool, frag, pkg });
    shards.push(shard);
    if (['futureagi', 'agent-learning-kit'].includes(meta.name)) sdkSources.push({ shard, srcDir: base, consts: routeConstants(join(base, c.dir)) });
  }

  // ---- TypeScript
  for (const c of CONFIG.typescript) {
    const base = dirs[c.source];
    for (const { dir, pkg } of discoverTsPackages(join(base, c.dir))) {
      const p = tsPackage(pkg, lock);
      if (!want(p.id)) continue;
      if ((CONFIG.ignorePackages ?? []).includes(pkg.name)) continue;
      const r = extractTsPackage({ pkgDir: dir, repoRoot: base, pkgId: p.id, pkgName: pkg.name });
      if (!r.symbols.length) continue;
      const shard = assemble({ id: c.source, lock, tool: tsTool, frag: { package: {}, modules: r.modules, symbols: r.symbols, diagnostics: r.diagnostics }, pkg: p });
      shards.push(shard);
      if (pkg.name === '@future-agi/sdk' || pkg.name === '@future-agi/agent-learning-kit') sdkSources.push({ shard, srcDir: base, consts: routeConstants(dir) });
    }
  }

  // ---- REST + MCP
  const units = sdkSources.flatMap((s) => unitsFromShard(s.shard, s.srcDir, s.consts));
  const calls = computeSdkCalls(swagger, units);
  const mcpFrag = buildMcp(mcp);
  const mcpIds = new Map(mcpFrag.symbols.map((x) => [x.name, x.id]));
  const rest = buildRest(swagger, mcp, { sdkCalls: calls, mcpIds });
  linkMcp(mcpFrag, rest);
  // reverse: SDK symbols list the REST operations they call
  const opIdByKey = new Map(rest.symbols.filter((x) => x.kind === 'operation').map((x) => [`${x.rest.method} ${x.rest.path}`, x.id]));
  const unitSymbol = new Map(units.map((u) => [u.id, u.symbol]));
  const bySymbol = new Map();
  for (const [key, ids] of calls) for (const u of ids) { const sid = unitSymbol.get(u); const op = opIdByKey.get(key); if (sid && op) (bySymbol.get(sid) ?? bySymbol.set(sid, new Set()).get(sid)).add(op); }
  for (const { shard } of sdkSources) for (const sym of shard.symbols) { const ops = bySymbol.get(sym.id); if (ops) sym.usages = { ...(sym.usages ?? {}), calledBy: [...ops].sort() }; }
  // the REST operations list the exact SDK members (symbol#anchor)
  if (want(rest.package.id)) shards.push(assemble({ id: 'future-agi', lock, tool: 'swagger-2.0', frag: rest, pkg: {} }));
  if (want(mcpFrag.package.id)) shards.push(assemble({ id: 'future-agi', lock, tool: 'mcp-catalog', frag: mcpFrag, pkg: {} }));

  // ---- docs usages (pages of this site that import a symbol)
  applyDocUsages(shards, scanDocs(REPO_ROOT, CONFIG.docs));

  for (const sh of shards) {
    finalizeShard(sh);
    for (const x of sh.symbols) for (const m of x.members ?? []) if (m.source) delete m.source.endLine;
  }
  shards.sort((a, b) => (a.package.id < b.package.id ? -1 : 1));
  return { shards, inputs };
}

export function render(shards, lock) {
  const files = new Map();
  const index = [];
  for (const sh of shards) {
    const file = shardFile(sh.package.id);
    const text = stableStringify(sh);
    files.set(file, text);
    const cov = sh.diagnostics.find((d) => d.code === 'doc-coverage')?.message.match(/^(\d+) of (\d+)/);
    index.push({
      id: sh.package.id, language: sh.package.language, name: sh.package.name, slug: sh.package.slug, file, project: sh.package.project, group: sh.package.group,
      version: sh.package.version ?? null, source: sh.source.id, commit: sh.source.commit, modules: sh.modules.length, symbols: sh.symbols.length,
      documented: cov ? Number(cov[1]) : null, bytes: Buffer.byteLength(text), sha256: sha256(text),
    });
  }
  files.set('platform-index.json', stableStringify({ schemaVersion: 1, generator: 'scripts/reference/sync.mjs', lock: sha256(stableStringify(lock)).slice(0, 16), packages: index.sort((a, b) => (a.id < b.id ? -1 : 1)) }));
  return files;
}

function ownedFiles() {
  if (!existsSync(INDEX)) return [];
  return ['platform-index.json', ...JSON.parse(read(INDEX)).packages.map((p) => p.file)];
}

/** Re-applies the docs scan to the committed shards (no sources needed). Returns the new file texts. */
function reapplyUsages(lock) {
  const idx = JSON.parse(read(INDEX));
  const shards = idx.packages.map((p) => JSON.parse(read(join(DATA, p.file))));
  for (const sh of shards) {
    for (const x of sh.symbols) {
      if (!x.usages?.docs) continue;
      delete x.usages.docs;
      if (!Object.keys(x.usages).length) delete x.usages;
    }
  }
  applyDocUsages(shards, scanDocs(REPO_ROOT, CONFIG.docs));
  return render(shards, lock);
}

const readOmegaLock = () => (existsSync(OMEGA_LOCK) ? JSON.parse(read(OMEGA_LOCK)) : null);

function omegaMain() {
  for (const f of ['--quick', '--only', '--usages', '--offline']) if (flag(f)) throw new Error(`${f} cannot be combined with --omega`);
  const dir = argv.find((a) => !a.startsWith('--')) ?? process.env.OMEGA_REPO; // the only value-taking flags are refused above
  if (!dir) throw new Error('--omega needs an Omega checkout: a path after it, or the OMEGA_REPO environment variable');
  const check = flag('--check');
  const lock = existsSync(LOCK) ? JSON.parse(read(LOCK)) : null;
  const omegaLock = readOmegaLock();
  const releaseVersion = releaseVersionFromRef(lock?.sources?.omega?.ref ?? omegaLock?.ref);
  const { differs } = syncOmegaReference({ omegaDir: resolve(dir), dataDir: DATA, omegaLock, registry: lock?.registry ?? null, releaseVersion, check, allowDirty: flag('--allow-dirty') });
  if (check && differs) {
    console.error('omega: the committed Omega shards differ from a fresh extraction of that checkout: run npm run sync:reference -- --omega <checkout>');
    process.exit(1);
  }
  if (check) console.log('omega: check passed: the committed Omega shards match a fresh extraction');
  else if (writeSidecar()) console.log('reference: usages sidecar refreshed');
}

async function main() {
  if (flag('--omega')) return omegaMain();
  const lock = JSON.parse(read(LOCK));
  if (flag('--check') && flag('--quick')) {
    const problems = quickCheck({ lock, dataDir: DATA, repoRoot: REPO_ROOT, omegaLock: readOmegaLock() });
    if (!problems.length) {
      const stale = [...reapplyUsages(lock)].filter(([f, t]) => existsSync(join(DATA, f)) && read(join(DATA, f)) !== t).map(([f]) => f);
      if (stale.length) problems.push(`docs usages are stale in ${stale.length} shard(s) (a docs page changed): run npm run sync:reference -- --usages`);
      const side = join(DATA, SIDECAR);
      if (!existsSync(side) || read(side) !== buildSidecar(REPO_ROOT, DATA)) problems.push(`${SIDECAR} is stale (a docs page or a shard changed): run npm run sync:reference -- --usages`);
      problems.push(...(await referenceChecks({ repoRoot: REPO_ROOT, updateLintBaseline: flag('--update-lint-baseline'), resetLintBaseline: flag('--reset-lint-baseline') })));
    }
    if (problems.length) { console.error(problems.map((p) => 'reference: ' + p).join('\n')); process.exit(1); }
    console.log('reference: quick check ok');
    return;
  }
  if (flag('--usages')) {
    const files = reapplyUsages(lock);
    let n = 0;
    for (const [f, text] of files) if (!existsSync(join(DATA, f)) || read(join(DATA, f)) !== text) { writeFileSync(join(DATA, f), text); n++; }
    if (writeSidecar()) n++;
    console.log(`reference: usages refreshed in ${n} file(s)`);
    return;
  }
  const only = arg('--only') ? new Set(arg('--only').split(',')) : null;
  if (only && flag('--check')) throw new Error('--only cannot be combined with --check');
  const dirs = resolveAll(lock, { offline: flag('--offline') });
  const t0 = Date.now();
  const { shards, inputs } = await generate({ lock, dirs, only });
  const denied = shards.flatMap((sh) => deniedTextIn(sh).map((hit) => `${sh.package.id}: ${hit}`));
  if (denied.length) { console.error('reference: denied text (scripts/reference/lib/denied-text.mjs):\n  ' + denied.join('\n  ')); process.exit(1); }
  const files = render(shards, { ...lock, inputs });
  if (flag('--check')) {
    const bad = [];
    const have = new Set(ownedFiles());
    for (const [f, text] of files) {
      const p = join(DATA, f);
      if (!existsSync(p)) bad.push(`missing ${f}`);
      else if (read(p) !== text) bad.push(`stale ${f}`);
      have.delete(f);
    }
    for (const f of have) bad.push(`unexpected ${f}`);
    if (JSON.stringify(lock.inputs ?? {}) !== JSON.stringify(inputs)) bad.push('reference.lock.json inputs differ (run sync:reference)');
    if (bad.length) { console.error('reference: generated data differs from the committed data:\n  ' + bad.join('\n  ') + '\nRun: npm run sync:reference'); process.exit(1); }
    console.log(`reference: ${files.size - 1} shards reproduce byte for byte (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    return;
  }
  if (!only) for (const f of ownedFiles()) rmSync(join(DATA, f), { force: true });
  for (const [f, text] of files) { mkdirSync(join(DATA, f, '..'), { recursive: true }); writeFileSync(join(DATA, f), text); }
  writeFileSync(LOCK, JSON.stringify({ ...lock, inputs }, null, 2) + '\n');
  writeSidecar();
  const sym = shards.reduce((n, s) => n + s.symbols.length, 0);
  console.log(`reference: wrote ${shards.length} shards, ${sym} symbols (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.stack ?? e); process.exit(1); });
