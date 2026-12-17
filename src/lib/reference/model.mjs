/**
 * The renderer's model: packages, modules, symbols, topics, the route table and
 * the reverse indexes (who calls an operation, which tool wraps it). Pure: it
 * takes parsed shards (plus the site config) and returns plain data, so it is
 * tested without Astro.
 *
 * Route rule v2 (spec section 1.3, routes.mjs): a symbol id
 * '<language>:<package>/<module...>/<slug>' is the URL
 * '/reference/<language>/<package>/<module...>/<slug>' without the root
 * module's 'index' segment. The renderer never invents a slug.
 */
import { BASE, ROOT_SLUG, routeOf } from './routes.mjs';
import { globRe, referenceConfig, topicsFor } from './topics.mjs';
import { isHiddenRoute } from '../hidden-routes.mjs';
import { isExcludedRoute } from '../excluded-routes.mjs';
import { OBSERVE_PUBLIC_MODULE, OBSERVE_PUBLIC_OPERATIONS } from './observe-public-ops.mjs';

export { BASE, routeOf };
export const PAGE_SIZE = 500; // rows on one listing page
export const ALL_MIN = 30; // packages with more symbols get a '-/all' listing and no inline list

export const INTERFACES = [
  { id: 'typescript', label: 'TypeScript', lede: 'Packages for Node.js and the browser.' },
  { id: 'python', label: 'Python', lede: 'Python packages, SDKs and instrumentors.' },
  { id: 'cli', label: 'CLI', lede: 'Commands, options and exit codes of the Omega command line.' },
  { id: 'rest', label: 'REST', lede: 'Endpoints of the Future AGI Management API, by area.' },
  { id: 'mcp', label: 'MCP', lede: 'Tools of the Future AGI MCP server, by group.' },
];
export const PRODUCTS = [
  { id: 'omega', label: 'Omega', blurb: 'Build, run and ship agents.' },
  { id: 'platform', label: 'Future AGI platform', blurb: 'Evaluate, trace, simulate and optimize agents in production.' },
];
export const GROUP_ORDER = ['Core', 'Providers', 'Adapter kits', 'Tooling', 'Platform SDK', 'Evaluation', 'Tracing', 'Simulation', 'Optimization', 'Gateway'];
export const LANG_LABEL = { typescript: 'TypeScript', python: 'Python', cli: 'CLI', rest: 'REST', mcp: 'MCP' };

export const KIND_LABEL = {
  class: 'Class', interface: 'Interface', type: 'Type', function: 'Function', variable: 'Variable', enum: 'Enum', namespace: 'Namespace',
  attribute: 'Attribute', 'module-function': 'Function', exception: 'Exception', protocol: 'Protocol', 'typed-dict': 'TypedDict',
  dataclass: 'Dataclass', 'pydantic-model': 'Model', command: 'Command', operation: 'Endpoint', schema: 'Schema', tool: 'Tool',
};
/** Kind label of one symbol: 'Constant' for const, readonly and UPPER_SNAKE values (section 2.6). */
export function kindLabelOf(s) {
  if (s.kind === 'variable' || s.kind === 'attribute') {
    const t = s.signatures?.[0]?.text?.text || s.type?.text || '';
    if (/^[A-Z][A-Z0-9_]+$/.test(s.name) || /^(export\s+)?(declare\s+)?const\b/.test(t) || s.readonly) return 'Constant';
  }
  return KIND_LABEL[s.kind] || s.kind;
}
/** Listing sections, in order: [heading, kinds]. */
export const SECTIONS = [
  ['Classes', ['class', 'dataclass', 'pydantic-model']],
  ['Functions', ['function', 'module-function']],
  ['Interfaces', ['interface', 'protocol', 'typed-dict']],
  ['Types', ['type']],
  ['Enums', ['enum']],
  ['Constants and variables', ['variable']],
  ['Attributes', ['attribute']],
  ['Namespaces', ['namespace']],
  ['Exceptions', ['exception']],
  ['Commands', ['command']],
  ['Endpoints', ['operation']],
  ['Schemas', ['schema']],
  ['Tools', ['tool']],
];
const SECTION_RANK = new Map(SECTIONS.flatMap(([, kinds], i) => kinds.map((k) => [k, i])));

export const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'other';
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const byName = (a, b) => cmp(a.name.toLowerCase(), b.name.toLowerCase()) || cmp(a.name, b.name);
/** Listing order: kind section, then name. */
export const byListing = (a, b) => (SECTION_RANK.get(a.kind) ?? 99) - (SECTION_RANK.get(b.kind) ?? 99) || byName(a, b);

/** First sentence of a doc, Markdown kept (textOf in docs.mjs strips it). */
export function summaryOf(doc) {
  if (!doc) return '';
  if (doc.summary) return doc.summary;
  const md = (doc.markdown || '').trim();
  if (!md) return '';
  const para = md.split(/\n\s*\n/)[0].replace(/\s+/g, ' ');
  const m = para.match(/^(.+?[.!?])(\s|$)/);
  return (m ? m[1] : para).slice(0, 240);
}

/**
 * A package summary from a config template (`publish.summaryTemplates`): for packages whose id matches
 * `packages` and whose summary contains `when`, `template` with {name} from `names` (keyed by the package
 * slug after its family prefix), else the vendor named in the summary. One wording for 90 tracing packages.
 */
export function templatedSummary(e, cfg) {
  for (const t of cfg.publish?.summaryTemplates || []) {
    if (!new RegExp(t.packages).test(e.pkg.id)) continue;
    const sum = e.pkg.summary || '';
    if (t.when && !sum.includes(t.when)) continue;
    const key = e.pkg.slug.replace(/^traceai-(fi-instrumentation-)?/, '');
    const fromSummary = sum.split(t.when || '').slice(1).join(t.when || '').split(/\s+[-–—]\s+|\s*:\s+/)[0].replace(/\s+(Agent Framework|Framework)$/i, '').replace(/\.$/, '').trim();
    const name = (t.names || {})[key] || fromSummary;
    if (name) return t.template.replace('{name}', name);
  }
  return '';
}
/** A module's summary: config `moduleSummaries` (REST tags, MCP tool groups), else the shard's. */
export const moduleSummaryOf = (model, m) => (model.config.moduleSummaries || {})[m.mod.id] || m.mod.summary || '';

/** Product of a package: Omega when its shard comes from the Omega repo. */
export const productOf = (e) => (e.source?.id === 'omega' ? 'omega' : 'platform');
/** Group label: Omega's subgroup; for the platform the config rules (case-insensitive), then the shard's group. */
export function groupOf(e, cfg = referenceConfig()) {
  if (productOf(e) === 'omega') return e.pkg.subgroup || 'Core';
  let g = e.pkg.group;
  for (const r of cfg.groupRules || []) if (new RegExp(r.match, 'i').test(e.pkg.name)) { g = r.group; break; }
  return (cfg.groupLabels || {})[g] || g || 'Other';
}

/**
 * What the site does not publish (config `publish.exclude`, plan D1 and D5): symbols declared in the
 * listed source files (globs on the repository path, e.g. research modules whose names carry internal
 * wording) and REST operations whose path matches one of `restPaths` (internal and vendor-callback
 * endpoints). The shards keep them (they are generated byte for byte); the model never sees them, so
 * they get no page, no search row and no link: a type that names one prints as plain text.
 */
export function excludedBy(cfg) {
  const ex = cfg?.publish?.exclude || {};
  const al = cfg?.publish?.allow || {};
  const files = (ex.sources || []).map((g) => globRe(g));
  const denyPaths = (ex.restPaths || []).map((r) => new RegExp(r));
  const allowPaths = (al.restPaths || []).map((r) => new RegExp(r));
  if (!files.length && !denyPaths.length && !allowPaths.length) return () => false;
  return (s) => {
    if (s.source?.path && files.some((re) => re.test(s.source.path))) return true;
    if (s.kind === 'operation' && s.rest) {
      if (denyPaths.some((re) => re.test(s.rest.path))) return true;
      if (allowPaths.length && !allowPaths.some((re) => re.test(s.rest.path))) return true;
    }
    return false;
  };
}

/**
 * @param {object[]} shards parsed shards
 * @param {{fixtures?: boolean, config?: object}} opts
 */
/**
 * A Python type with its forward references unquoted: `'AgentSpec'` prints as AgentSpec (recheck P2).
 * Strings stay strings inside Literal[...] and in default values (`mode: str = 'Fast'`); refs move with the text.
 */
export function unquoteForwardRefs(tt) {
  const text = tt?.text;
  if (typeof text !== 'string' || !/['"][A-Za-z_]/.test(text)) return tt;
  const drop = [];
  const brackets = [];
  let paren = 0;
  let dflt = null; // the paren depth of the default value being read, if any
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '[') brackets.push(/Literal\s*$/.test(text.slice(0, i)));
    else if (c === ']') brackets.pop();
    else if (c === '(') paren++;
    else if (c === ')') { paren--; if (dflt !== null && paren < dflt) dflt = null; }
    else if (c === ',' && dflt === paren && !brackets.length) dflt = null;
    else if (c === '=' && !'=!<>'.includes(text[i - 1] || '') && text[i + 1] !== '=' && text[i + 1] !== '>') dflt = paren;
    else if (c === "'" || c === '"') {
      const m = text.slice(i).match(/^(['"])([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*(?:\[[^'"\]]*\])?)\1/);
      if (!m) { const end = text.indexOf(c, i + 1); if (end > i) i = end; continue; }
      if (dflt === null && !brackets.includes(true) && /^[A-Z]|\./.test(m[2])) drop.push(i, i + m[0].length - 1);
      i += m[0].length - 1;
    }
  }
  if (!drop.length) return tt;
  const shift = (p) => drop.filter((d) => d < p).length;
  let out = '';
  for (let i = 0; i < text.length; i++) if (!drop.includes(i)) out += text[i];
  return { ...tt, text: out, ...(tt.refs ? { refs: tt.refs.map((r) => ({ ...r, start: r.start - shift(r.start), end: r.end - shift(r.end) })) } : {}) };
}
/** Every type text of a Python symbol (signatures, parameters, returns, members, bases), forward references unquoted. */
function unquotePyTypes(o, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 14) return;
  const isType = (v) => v && typeof v === 'object' && !Array.isArray(v) && typeof v.text === 'string';
  if (Array.isArray(o)) { o.forEach((v, i) => { if (isType(v)) o[i] = unquoteForwardRefs(v); else unquotePyTypes(v, depth + 1); }); return; }
  for (const [k, v] of Object.entries(o)) {
    if (k === 'doc' || k === 'source') continue;
    if (k === 'value' || k === 'default') continue; // a value's strings stay strings
    if (isType(v) && (k === 'type' || k === 'text' || Array.isArray(v.refs))) o[k] = unquoteForwardRefs(v);
    else if (v && typeof v === 'object') unquotePyTypes(v, depth + 1);
  }
}

export function buildModel(shards, opts = {}) {
  const cfg = opts.config || referenceConfig();
  const excluded = excludedBy(cfg);
  const deprecatedRest = (cfg.publish?.deprecatedRestPaths || []).map((r) => ({ re: new RegExp(r.pattern), message: r.message }));
  const excludedIds = new Set(); // excluded packages/symbols: links to these print as plain text
  const packages = new Map(); // id -> entry
  const modules = new Map(); // id -> { mod, pkgId, symbols: [], route, root }
  const symbols = new Map();
  const symModule = new Map();
  const symTopic = new Map();
  const routes = new Map(); // route -> { route, type, ... }
  const problems = [];
  const lower = new Map();
  const addRoute = (route, desc) => {
    const k = route.toLowerCase();
    if (lower.has(k)) { problems.push(`route collision: ${route} and ${lower.get(k)}`); return false; }
    lower.set(k, route);
    routes.set(route, { route, ...desc });
    return true;
  };

  for (const shard of shards) {
    const pkg = shard.package;
    // Filter before indexing: routes, listings, search, twins and type links all
    // share this model. Never rewrite the generated shard to enforce visibility.
    if (isExcludedRoute(routeOf(pkg.id))) {
      for (const s of shard.symbols) excludedIds.add(s.id);
      continue;
    }
    if (packages.has(pkg.id)) { problems.push(`duplicate package ${pkg.id}`); continue; }
    const entry = { pkg, source: shard.source, modules: [], symbolIds: [], route: routeOf(pkg.id), counts: {}, topics: [] };
    packages.set(pkg.id, entry);
    const shardModules = pkg.id === 'rest:futureagi' && !shard.modules.some((m) => m.id === OBSERVE_PUBLIC_MODULE.id)
      ? [...shard.modules, OBSERVE_PUBLIC_MODULE]
      : shard.modules;
    const shardSymbols = pkg.id === 'rest:futureagi' && !shard.symbols.some((s) => s.module === OBSERVE_PUBLIC_MODULE.id)
      ? [...shard.symbols, ...OBSERVE_PUBLIC_OPERATIONS]
      : shard.symbols;
    for (const mod of shardModules) {
      const m = { mod, pkgId: pkg.id, symbols: [], route: routeOf(mod.id), root: mod.slug === ROOT_SLUG };
      modules.set(mod.id, m);
      entry.modules.push(m);
    }
    for (const s of shardSymbols) {
      if (excluded(s)) { excludedIds.add(s.id); const m = modules.get(s.module); if (m) m.excluded = (m.excluded || 0) + 1; continue; }
      if (symbols.has(s.id)) { problems.push(`duplicate symbol ${s.id}`); continue; }
      if (pkg.language === 'python') { unquotePyTypes(s.signatures); unquotePyTypes(s.members); unquotePyTypes(s.extends); if (s.type && !['attribute', 'variable'].includes(s.kind)) s.type = unquoteForwardRefs(s.type); }
      if (s.kind === 'operation' && s.rest?.path && !s.deprecated) {
        const hit = deprecatedRest.find((d) => d.re.test(s.rest.path));
        if (hit) {
          s.deprecated = { message: hit.message };
          if (!Array.isArray(s.rest.badges)) s.rest.badges = [];
          if (!s.rest.badges.includes('deprecated')) s.rest.badges.push('deprecated');
        }
      }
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
  const implementedBy = new Map();
  for (const s of symbols.values()) {
    if (s.kind === 'tool' && s.tool?.operation) (toolByOperation.get(s.tool.operation) || toolByOperation.set(s.tool.operation, []).get(s.tool.operation)).push(s.id);
    if (s.kind === 'operation') for (const caller of s.usages?.calledBy || []) (callsBySymbol.get(caller) || callsBySymbol.set(caller, []).get(caller)).push(s.id);
    for (const t of s.implements || []) for (const r of t.refs || []) if (r.target) (implementedBy.get(r.target) || implementedBy.set(r.target, []).get(r.target)).push(s.id);
  }

  // Packages: product, group, docs URL, summary override, topics, counts
  const docsFor = (e) => (cfg.packageDocs || {})[e.pkg.id] || e.pkg.docsUrl || (cfg.groupDocs || {})[`${productOf(e)}:${e.group}`] || (cfg.groupDocs || {})[e.group] || null;
  for (const e of packages.values()) {
    e.product = productOf(e);
    e.group = groupOf(e, cfg);
    e.groupSlug = slugify(e.group);
    const docsUrl = docsFor(e);
    e.docsUrl = isHiddenRoute(docsUrl) ? null : docsUrl;
    e.summary = (cfg.publish?.summaries || {})[e.pkg.id] || templatedSummary(e, cfg) || e.pkg.summary || '';
    e.symbolCount = e.symbolIds.length;
    for (const k of e.symbolIds) { const kind = symbols.get(k).kind; e.counts[kind] = (e.counts[kind] || 0) + 1; }
    e.rootModule = e.modules.find((m) => m.root) || null;
    // A module left empty by publish.exclude has no page.
    e.modules = e.modules.filter((m) => m.symbols.length || !m.excluded);
    e.subModules = e.modules.filter((m) => !m.root).sort((a, b) => cmp(a.mod.slug, b.mod.slug));
    const syms = e.symbolIds.map((k) => symbols.get(k)).sort(byListing);
    e.allOrder = syms.map((s) => s.id);
    e.topics = topicsFor(e, syms, (s) => modules.get(s.module)?.mod, (cfg.topics || {})[e.pkg.id], symTopic, (cfg.topicOrder || {})[e.pkg.id]);
    e.usageScore = syms.reduce((n, s) => n + (s.usages?.docs?.length ? 1 : 0), 0);
  }

  // Routes
  const langs = [...new Set([...packages.values()].map((e) => e.pkg.language))];
  addRoute(BASE, { type: 'home' });
  for (const l of langs) addRoute(`${BASE}/${l}`, { type: 'language', language: l });
  for (const l of ['typescript', 'python', 'cli']) {
    const groups = new Map();
    for (const e of packages.values()) if (e.pkg.language === l) groups.set(e.groupSlug, (groups.get(e.groupSlug) || 0) + 1);
    for (const [slug, n] of groups) if (n > 1) addRoute(`${BASE}/${l}/-/${slug}`, { type: 'group', language: l, group: slug });
  }
  const pageSymbols = [...symbols.values()].filter((s) => !s.id.startsWith('cli:'));
  const symbolRoutes = new Set(pageSymbols.map((s) => routeOf(s.id)));
  const pages = (base, n, desc) => { for (let i = 1; i <= Math.max(1, Math.ceil(n / PAGE_SIZE)); i++) addRoute(i === 1 ? base : `${base}/${i}`, { ...desc, page: i }); };
  for (const e of packages.values()) {
    if (symbolRoutes.has(e.route)) { problems.push(`package route is also a symbol: ${e.route}`); continue; }
    addRoute(e.route, { type: 'package', id: e.pkg.id });
    const code = e.pkg.language === 'typescript' || e.pkg.language === 'python';
    if (e.pkg.readme?.markdown) addRoute(`${e.route}/-/readme`, { type: 'readme', id: e.pkg.id });
    for (const t of e.topics) pages(`${e.route}/-/${t.slug}`, t.symbols.length, { type: 'topic', id: e.pkg.id, topic: t.slug });
    if (code && e.symbolCount > ALL_MIN) pages(`${e.route}/-/all`, e.symbolCount, { type: 'all', id: e.pkg.id });
    if ((code || e.pkg.language === 'cli') && e.subModules.length > 1) addRoute(`${e.route}/-/modules`, { type: 'modules', id: e.pkg.id });
  }
  for (const m of modules.values()) {
    m.symbols.sort(byListing);
    if (m.root || symbolRoutes.has(m.route) || (!m.symbols.length && m.excluded)) continue;
    addRoute(m.route, { type: 'module', id: m.mod.id, page: 1 });
    for (let i = 2; i <= Math.ceil(m.symbols.length / PAGE_SIZE); i++) addRoute(`${m.route}/-/${i}`, { type: 'module', id: m.mod.id, page: i });
  }
  for (const s of pageSymbols) addRoute(routeOf(s.id), { type: 'symbol', id: s.id });

  return { packages, modules, symbols, symModule, symTopic, routes, toolByOperation, callsBySymbol, implementedBy, problems, excludedIds, config: cfg, fixtures: !!opts.fixtures, sidebarCache: new Map() };
}

/** One interface's packages by product and group: [{ product, label, blurb, groups: [{ name, slug, summary, packages }] }]. */
export function productGroups(model, language) {
  const out = [];
  for (const p of PRODUCTS) {
    const list = [...model.packages.values()].filter((e) => e.pkg.language === language && e.product === p.id);
    if (!list.length) continue;
    const groups = new Map();
    for (const e of list) (groups.get(e.group) || groups.set(e.group, []).get(e.group)).push(e);
    const rank = (g) => { const i = GROUP_ORDER.indexOf(g); return i < 0 ? 99 : i; };
    out.push({
      product: p.id, label: p.label, blurb: p.blurb,
      groups: [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || cmp(a[0], b[0])).map(([name, pkgs]) => ({
        // A group's summary per interface first ('python:Core' is not the TypeScript Core).
        name, slug: slugify(name), summary: (model.config.groupSummariesBy || {})[`${language}:${name}`] || (model.config.groupSummaries || {})[name] || '',
        href: model.routes.has(`${BASE}/${language}/-/${slugify(name)}`) ? `${BASE}/${language}/-/${slugify(name)}` : null,
        packages: pkgs.sort((a, b) => b.usageScore - a.usageScore || b.symbolCount - a.symbolCount || cmp(a.pkg.name.toLowerCase(), b.pkg.name.toLowerCase())),
      })),
    });
  }
  return out;
}

export const interfaceOf = (language) => INTERFACES.find((i) => i.id === language);

/** Symbols split by SECTIONS: [[heading, symbols]] with empty sections left out. */
export function sectionsOf(list) {
  const out = [];
  for (const [heading, kinds] of SECTIONS) {
    const l = list.filter((s) => kinds.includes(s.kind));
    if (l.length) out.push([heading, l]);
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
