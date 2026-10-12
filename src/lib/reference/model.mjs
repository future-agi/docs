/**
 * The renderer's model: packages, modules, symbols, the route table and the
 * reverse indexes (who calls an operation, which tool wraps it). Pure: it takes
 * parsed shards and returns plain data, so it is tested without Astro.
 *
 * Route rule (DESIGN section 3.4): a symbol id '<language>:<package>/<module...>/<slug>'
 * is the URL '/reference/<language>/<package>/<module...>/<slug>'. The renderer
 * never invents a slug.
 */

export const BASE = '/reference';
export const BIG_MODULE = 400; // symbols; above this a module shows category cards
export const PAGE_SIZE = 500; // rows on one listing page

export const INTERFACES = [
  { id: 'typescript', label: 'TypeScript', langs: ['typescript'], blurb: 'Libraries and SDKs for Node and the browser' },
  { id: 'python', label: 'Python', langs: ['python'], blurb: 'Python packages, SDKs and instrumentors' },
  { id: 'cli', label: 'CLI', langs: ['cli'], blurb: 'Commands, flags and exit codes' },
  { id: 'rest-mcp', label: 'REST & MCP', langs: ['rest', 'mcp'], blurb: 'HTTP endpoints, schemas and MCP tools' },
];
export const GROUP_ORDER = ['Agent framework', 'Evaluation', 'Tracing', 'Simulation', 'Optimization', 'Gateway', 'Platform client'];
export const SUBGROUP_ORDER = ['Core', 'Providers', 'Adapter kits', 'Tooling'];
export const LANG_LABEL = { typescript: 'TypeScript', python: 'Python', cli: 'CLI', rest: 'REST', mcp: 'MCP' };

export const KIND_LABEL = {
  class: 'Class', interface: 'Interface', type: 'Type', function: 'Function', variable: 'Variable', enum: 'Enum', namespace: 'Namespace',
  attribute: 'Attribute', 'module-function': 'Function', exception: 'Exception', protocol: 'Protocol', 'typed-dict': 'TypedDict',
  dataclass: 'Dataclass', 'pydantic-model': 'Model', command: 'Command', operation: 'Operation', schema: 'Schema', tool: 'Tool',
};
/** Module and package listing sections, in order: [heading, kinds]. */
export const SECTIONS = [
  ['Classes', ['class', 'dataclass', 'pydantic-model']],
  ['Functions', ['function', 'module-function']],
  ['Interfaces', ['interface', 'protocol', 'typed-dict']],
  ['Types', ['type']],
  ['Enums', ['enum']],
  ['Variables', ['variable']],
  ['Attributes', ['attribute']],
  ['Namespaces', ['namespace']],
  ['Exceptions', ['exception']],
  ['Commands', ['command']],
  ['Operations', ['operation']],
  ['Schemas', ['schema']],
  ['Tools', ['tool']],
];

export const routeOf = (id) => `${BASE}/${id.replace(':', '/')}`;
export const idOfRoute = (route) => route.slice(BASE.length + 1).replace('/', ':');
export const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9._]+/g, '-').replace(/^-+|-+$/g, '') || 'other';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byName = (a, b) => cmp(a.name.toLowerCase(), b.name.toLowerCase()) || cmp(a.name, b.name);

export function summaryOf(doc) {
  if (!doc) return '';
  if (doc.summary) return doc.summary;
  const md = (doc.markdown || '').trim();
  if (!md) return '';
  const para = md.split(/\n\s*\n/)[0].replace(/\s+/g, ' ');
  const m = para.match(/^(.+?[.!?])(\s|$)/);
  return (m ? m[1] : para).slice(0, 240);
}

export function categoryOf(sym) {
  if (sym.category) return sym.category;
  const p = sym.source?.path || '';
  const m = p.match(/(?:^|\/)src\/((?:[^/]+\/)+)[^/]+$/);
  if (m) return m[1].replace(/\/$/, '').split('/').slice(0, 2).join('/');
  const parts = p.split('/');
  return parts.length > 2 ? parts[parts.length - 2] : 'Other';
}

/**
 * @param {object[]} shards parsed shards
 * @param {{fixtures?: boolean}} opts
 */
export function buildModel(shards, opts = {}) {
  const packages = new Map(); // id -> { pkg, source, modules: [], symbolIds: [], route }
  const modules = new Map(); // id -> { mod, pkgId, symbols: [], route }
  const symbols = new Map(); // id -> symbol
  const symModule = new Map(); // symbol id -> module id
  const routes = new Map(); // route -> { type, id, ... }
  const problems = [];
  const lower = new Map(); // lower-case route -> route, collisions

  const addRoute = (route, desc) => {
    const k = route.toLowerCase();
    if (lower.has(k)) { problems.push(`route collision: ${route} and ${lower.get(k)}`); return; }
    lower.set(k, route);
    routes.set(route, { route, ...desc });
  };

  for (const shard of shards) {
    const pkg = shard.package;
    const entry = { pkg, source: shard.source, modules: [], symbolIds: [], route: routeOf(pkg.id), counts: {} };
    if (packages.has(pkg.id)) { problems.push(`duplicate package ${pkg.id}`); continue; }
    packages.set(pkg.id, entry);
    for (const mod of shard.modules) {
      const m = { mod, pkgId: pkg.id, symbols: [], route: routeOf(mod.id) };
      modules.set(mod.id, m);
      entry.modules.push(m);
    }
    for (const s of shard.symbols) {
      if (symbols.has(s.id)) { problems.push(`duplicate symbol ${s.id}`); continue; }
      symbols.set(s.id, s);
      symModule.set(s.id, s.module);
      entry.symbolIds.push(s.id);
      const m = modules.get(s.module);
      if (m) m.symbols.push(s); else problems.push(`symbol ${s.id} has no module ${s.module}`);
    }
  }

  // Reverse indexes
  const toolByOperation = new Map();
  const callsBySymbol = new Map();
  for (const s of symbols.values()) {
    if (s.kind === 'tool' && s.tool?.operation) {
      const list = toolByOperation.get(s.tool.operation) || [];
      list.push(s.id); toolByOperation.set(s.tool.operation, list);
    }
    if (s.kind === 'operation') for (const caller of s.usages?.calledBy || []) {
      const list = callsBySymbol.get(caller) || [];
      list.push(s.id); callsBySymbol.set(caller, list);
    }
  }

  // Routes: language, package, module, listing, symbol (a symbol wins over a module at the same route)
  const langs = new Map();
  for (const e of packages.values()) langs.set(e.pkg.language, (langs.get(e.pkg.language) || 0) + 1);
  addRoute(BASE, { type: 'home' });
  for (const l of langs.keys()) addRoute(`${BASE}/${l}`, { type: 'language', language: l });
  const pageSymbols = [...symbols.values()].filter((s) => !s.id.startsWith('cli:'));
  const symbolRoutes = new Set(pageSymbols.map((s) => routeOf(s.id)));
  for (const e of packages.values()) {
    if (symbolRoutes.has(e.route)) { problems.push(`package route is also a symbol: ${e.route}`); continue; }
    addRoute(e.route, { type: 'package', id: e.pkg.id });
  }
  for (const m of modules.values()) {
    m.symbols.sort(byName);
    const big = m.symbols.length > BIG_MODULE;
    m.big = big;
    if (big) {
      const cats = new Map();
      for (const s of m.symbols) {
        const c = categoryOf(s);
        (cats.get(c) || cats.set(c, []).get(c)).push(s);
      }
      m.categories = [...cats.entries()].sort((a, b) => cmp(a[0].toLowerCase(), b[0].toLowerCase())).map(([name, list]) => ({ name, slug: slugify(name), symbols: list }));
      const seen = new Set();
      for (const c of m.categories) { while (seen.has(c.slug)) c.slug += '-x'; seen.add(c.slug); }
      for (const c of m.categories) {
        const pages = Math.max(1, Math.ceil(c.symbols.length / PAGE_SIZE));
        c.pages = pages;
        for (let n = 1; n <= pages; n++) {
          addRoute(n === 1 ? `${m.route}/-/${c.slug}` : `${m.route}/-/${c.slug}/${n}`, { type: 'listing', id: m.mod.id, category: c.slug, page: n });
        }
      }
    }
    if (!symbolRoutes.has(m.route)) addRoute(m.route, { type: 'module', id: m.mod.id });
  }
  for (const s of pageSymbols) addRoute(routeOf(s.id), { type: 'symbol', id: s.id });

  for (const e of packages.values()) {
    for (const k of e.symbolIds) { const kind = symbols.get(k).kind; e.counts[kind] = (e.counts[kind] || 0) + 1; }
    e.symbolCount = e.symbolIds.length;
    e.big = e.symbolCount > BIG_MODULE;
  }

  return { packages, modules, symbols, symModule, routes, toolByOperation, callsBySymbol, problems, fixtures: !!opts.fixtures, sidebarCache: new Map() };
}

/** Packages of one interface, grouped: [{group, subgroups:[{name, packages}]}], in the agreed order. */
export function groupPackages(model, langs) {
  const list = [...model.packages.values()].filter((e) => langs.includes(e.pkg.language));
  const rank = (arr, v) => { const i = arr.indexOf(v); return i < 0 ? arr.length : i; };
  const groups = new Map();
  for (const e of list) {
    const g = e.pkg.group || 'Other';
    const sg = e.pkg.subgroup || '';
    const gm = groups.get(g) || groups.set(g, new Map()).get(g);
    (gm.get(sg) || gm.set(sg, []).get(sg)).push(e);
  }
  return [...groups.entries()]
    .sort((a, b) => rank(GROUP_ORDER, a[0]) - rank(GROUP_ORDER, b[0]) || cmp(a[0], b[0]))
    .map(([group, sgs]) => ({
      group,
      subgroups: [...sgs.entries()]
        .sort((a, b) => rank(SUBGROUP_ORDER, a[0]) - rank(SUBGROUP_ORDER, b[0]) || cmp(a[0], b[0]))
        .map(([name, pkgs]) => ({ name, packages: pkgs.sort((a, b) => cmp(a.pkg.name.toLowerCase(), b.pkg.name.toLowerCase())) })),
    }));
}

export function interfaceOf(language) {
  return INTERFACES.find((i) => i.langs.includes(language));
}

/** Symbols of a module split by SECTIONS: [[heading, symbols]] with empty sections left out. */
export function sectionsOf(symbols) {
  const out = [];
  for (const [heading, kinds] of SECTIONS) {
    const list = symbols.filter((s) => kinds.includes(s.kind));
    if (list.length) out.push([heading, list]);
  }
  return out;
}

export function sourceUrl(source, ref) {
  if (!source?.publicSourceLinks || !ref?.path) return null;
  return `https://github.com/${source.repo}/blob/${source.commit}/${ref.path}${ref.line ? `#L${ref.line}${ref.endLine && ref.endLine !== ref.line ? `-L${ref.endLine}` : ''}` : ''}`;
}

/** Where a symbol (or member, 'id#anchor') lives. CLI commands are anchors on their family page. */
export function hrefOf(model, target) {
  const [id, anchor] = target.split('#');
  const s = model.symbols.get(id);
  if (!s) return null;
  if (id.startsWith('cli:')) {
    const mod = model.modules.get(s.module);
    const base = mod ? mod.route : routeOf(s.module);
    return s.slug === mod?.mod.slug ? base : `${base}#${s.slug}`;
  }
  return routeOf(id) + (anchor ? `#${anchor}` : '');
}
