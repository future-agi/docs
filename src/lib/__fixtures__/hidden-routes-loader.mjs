// Isolated, single-file assertions: no Vite server, build, network, or real content crawl.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const require = createRequire(import.meta.url);
export const sampleRoutes = ['/docs/observe/quickstart', '/docs/omega/get-started/quickstart', '/docs/command-center/quickstart', '/docs/visible'];
const raw = '---\ntitle: Fixture\ndescription: Fixture description\n---\n## Details\nFixture body.';
function directoryEntries(dir, pageRoutes) {
  const children = new Map();
  for (const route of pageRoutes) {
    const relative = path.relative(dir, path.join(root, 'src/pages', `${route}.mdx`));
    if (relative.startsWith('..')) continue;
    const [name, ...rest] = relative.split(path.sep);
    children.set(name, { name, isDirectory: () => rest.length > 0 });
  }
  return [...children.values()];
}
const fixtureFs = {
  existsSync: () => true,
  readFileSync: () => raw,
  statSync: () => ({ mtime: new Date('2026-10-30T00:00:00Z') }),
  readFile: async () => raw,
};
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : ['2026-10-30T00:00:00Z'])); }
}

export function loader(routes = [], overrides = {}, content = raw, exclusions = { pages: [], subtrees: [] }, pageRoutes = sampleRoutes, decision) {
  const cache = new Map();
  function load(relative) {
    const file = path.resolve(root, relative);
    if (cache.has(file)) return cache.get(file).exports;
    if (file.endsWith('/src/data/hidden-routes.json')) return routes;
    // No exclusions by default: the original noindex baseline predates this cut.
    if (file.endsWith('/src/data/excluded-routes.json')) return exclusions;
    // Fixture policies need their own complete partition, not the committed
    // production inventory. Optional real validated decisions exercise release consumers.
    if (file.endsWith('/src/lib/excluded-routes.mjs') && decision) return decision;
    if (file.endsWith('/src/data/excluded-routes-release.json')) return {
      schemaVersion: 1, rule: 'isolated fixture partition', groups: {
        omega: { ...exclusions, receipt: null },
        'omega-agents': { pages: [], subtrees: [], receipt: null },
        memory: { pages: [], subtrees: [], receipt: null },
      },
    };
    if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
    let source = overrides[path.relative(root, file)] ?? fs.readFileSync(file, 'utf8');
    source = source.replace(/import\.meta\.glob<[^\n]+?\('\.\/omega-navigation\.ts', \{ eager: true \}\)/, '({"./omega-navigation.ts": require("./omega-navigation.ts")})');
    source = source.replaceAll('import.meta.url', JSON.stringify(pathToFileURL(file).href));
    source = source.replaceAll('import.meta.env', '({})');
    const result = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      fileName: file.replace(/\.mjs$/, '.ts'),
      reportDiagnostics: true,
    });
    const errors = result.diagnostics?.filter((d) => d.category === ts.DiagnosticCategory.Error) || [];
    if (errors.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(errors, { getCanonicalFileName: (f) => f, getCurrentDirectory: () => root, getNewLine: () => '\n' }));
    const module = { exports: {} };
    cache.set(file, module);
    const localRequire = (specifier) => {
      if (specifier === 'fs' || specifier === 'node:fs' || specifier === 'fs/promises' || specifier === 'node:fs/promises') {
        return { ...fixtureFs, readdir: async (dir) => directoryEntries(dir, pageRoutes), readFileSync: () => content, readFile: async () => content };
      }
      if (!specifier.startsWith('.')) return require(specifier);
      let target = path.resolve(path.dirname(file), specifier);
      if (!path.extname(target)) target += '.ts';
      if (target.endsWith('/reference/load.mjs')) return { getModel: () => ({ fixtures: true, packages: new Map() }) };
      return load(target);
    };
    vm.runInNewContext(result.outputText, {
      exports: module.exports, module, require: localRequire, console, URL, Response, Map, Set, btoa,
      Date: FixedDate, process: { cwd: () => root },
    }, { filename: file });
    return module.exports;
  }
  return load;
}

export function referenceOutputs(load) {
  const { buildModel } = load('src/lib/reference/model.mjs');
  const { guidesOf, installOf } = load('src/lib/reference/page.mjs');
  const { usagesOf, learnFor } = load('src/lib/reference/learn.mjs');
  const shard = {
    source: { id: 'omega' },
    package: { id: 'typescript:fixture', language: 'typescript', name: 'fixture', slug: 'fixture' },
    modules: [], symbols: [],
  };
  const config = {
    packageDocs: { 'typescript:fixture': sampleRoutes[1] },
    extraGuides: { 'typescript:fixture': [{ url: sampleRoutes[0] }, { url: sampleRoutes[3] }] },
  };
  const model = buildModel([shard], { config, fixtures: true });
  const entry = model.packages.get('typescript:fixture');
  const sym = { id: 'fixture', usages: { docs: sampleRoutes.map((url) => ({ url, title: 'Fixture' })) } };
  return JSON.stringify({
    docsUrl: entry.docsUrl, guides: guidesOf(model, entry), install: installOf(entry, model),
    usages: usagesOf(model, sym), learn: learnFor(model, sym, entry),
    fallback: learnFor(model, { id: 'unused' }, entry),
  });
}

export async function listingOutputs(load) {
  const nav = load('src/lib/navigation.ts');
  const endpoints = {};
  for (const name of ['search-data.json', 'llms.txt', 'llms-full.txt', 'feed.xml']) {
    endpoints[name] = await (await load(`src/pages/${name}.ts`).GET()).text();
  }
  return {
    navigation: JSON.stringify({ tabs: nav.tabNavigation, omega: nav.omegaSections, menu: nav.lifecycleMenu, top: nav.topNav, legacy: nav.navigation }),
    pages: JSON.stringify(nav.allMenuPages()),
    trails: JSON.stringify(sampleRoutes.map((route) => nav.pageTrail(route, 'Fixture'))),
    pagination: JSON.stringify(nav.menuItems.flatMap((item) => item.tabs.map((tab) => nav.tabPages(tab)))),
    landing: JSON.stringify(load('src/components/landing/model.ts')),
    ladder: JSON.stringify(load('src/components/landing/ladder-model.ts')),
    ...endpoints,
  };
}
