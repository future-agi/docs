/**
 * View models: everything a reference page needs, computed from the model for
 * one route. Pure data in, plain objects out, so pages, the Markdown twins and
 * the tests all read the same thing.
 */
import {
  BASE, BIG_MODULE, INTERFACES, KIND_LABEL, LANG_LABEL, PAGE_SIZE, groupPackages, hrefOf, interfaceOf, routeOf, sectionsOf, sourceUrl, summaryOf,
} from './model.mjs';
import { paramTableAdds, shortCommit } from './render.mjs';

const MEMBER_GROUPS = [
  ['Constructors', ['constructor']],
  ['Properties', ['property', 'field', 'attribute']],
  ['Methods', ['method', 'classmethod', 'staticmethod']],
  ['Accessors', ['accessor']],
  ['Enum members', ['enum-member']],
  ['Call signatures', ['call-signature']],
  ['Index signatures', ['index-signature']],
];

export function importLines(sym, pkg) {
  const paths = [...(sym.importPaths || [])].sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  if (!paths.length) return [];
  if (pkg.language === 'typescript') {
    const typeOnly = sym.kind === 'interface' || sym.kind === 'type';
    return paths.map((p) => `import ${typeOnly ? 'type ' : ''}{ ${sym.name} } from "${p}";`);
  }
  if (pkg.language === 'python') return paths.map((p) => `from ${p} import ${sym.name}`);
  return [];
}

export function memberGroups(members = []) {
  const own = members.filter((m) => !m.inheritedFrom);
  const groups = [];
  for (const [heading, kinds] of MEMBER_GROUPS) {
    const list = own.filter((m) => kinds.includes(m.kind));
    if (list.length) groups.push({ heading, members: list });
  }
  const inherited = new Map();
  for (const m of members.filter((m) => m.inheritedFrom)) {
    (inherited.get(m.inheritedFrom) || inherited.set(m.inheritedFrom, []).get(m.inheritedFrom)).push(m);
  }
  return { groups, inherited: [...inherited.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([from, list]) => ({ from, members: list })) };
}

const badge = (label, tone) => ({ label, tone });
export function badgesOf(sym, pkg) {
  const out = [];
  const edition = sym.edition || pkg.edition;
  if (edition === 'ee') out.push(badge('Enterprise', 'ee'));
  else if (edition === 'cloud') out.push(badge('Cloud', 'cloud'));
  if (sym.experimental) out.push(badge('Experimental', 'warn'));
  if (sym.deprecated) out.push(badge('Deprecated', 'danger'));
  for (const b of sym.rest?.badges || []) if (b === 'sdk') out.push(badge('SDK', 'info')); else if (b === 'mcp') out.push(badge('MCP', 'info')); else if (b === 'deprecated' && !sym.deprecated) out.push(badge('Deprecated', 'danger')); else if (b === 'ee') out.push(badge('Enterprise', 'ee'));
  return out;
}

function crumbsFor(model, route, trail) {
  const out = [{ name: 'Reference', href: BASE }, ...trail];
  return out.map((c, i) => (i === out.length - 1 ? { name: c.name } : c));
}

function packageOf(model, id) {
  return model.packages.get(model.modules.get(model.symModule.get(id))?.pkgId);
}

/** Pagefind filters and meta for a page. */
function finder(pkg, kind) {
  return { language: pkg ? LANG_LABEL[pkg.pkg.language] : '', package: pkg?.pkg.name || '', kind: kind || '' };
}

export function viewFor(model, route) {
  const r = model.routes.get(route);
  if (!r) return null;
  let v = null;
  switch (r.type) {
    case 'home': v = homeView(model); break;
    case 'language': v = languageView(model, r.language); break;
    case 'package': v = packageView(model, r.id); break;
    case 'module': v = moduleView(model, r.id); break;
    case 'listing': v = listingView(model, r); break;
    case 'symbol': v = symbolView(model, r.id); break;
    default: return null;
  }
  v.sidebar.kind = r.type;
  return v;
}

function homeView(model) {
  const interfaces = INTERFACES.map((i) => {
    const pkgs = [...model.packages.values()].filter((e) => i.langs.includes(e.pkg.language));
    return { ...i, href: `${BASE}/${i.langs[0]}`, packages: pkgs.length, symbols: pkgs.reduce((n, e) => n + e.symbolCount, 0), groups: groupPackages(model, i.langs) };
  }).filter((i) => i.packages > 0);
  return {
    type: 'home', title: 'API reference | Future AGI Docs', heading: 'API reference',
    description: 'Every package, command and endpoint of Omega and the Future AGI platform, generated from source.',
    crumbs: [{ name: 'Reference' }], interfaces, totals: { packages: model.packages.size, symbols: model.symbols.size },
    sidebar: { route: BASE }, finder: finder(null), toc: [],
  };
}

function languageView(model, language) {
  const iface = interfaceOf(language);
  const groups = groupPackages(model, [language]);
  return {
    type: 'language', title: `${LANG_LABEL[language]} reference | Future AGI Docs`, heading: `${LANG_LABEL[language]} reference`,
    description: iface?.blurb || '', crumbs: crumbsFor(model, '', [{ name: LANG_LABEL[language] }]), language, iface, groups,
    sidebar: { route: `${BASE}/${language}`, language }, finder: { language: LANG_LABEL[language], package: '', kind: '' },
    toc: groups.map((g) => ({ id: idOf(g.group), text: g.group })),
  };
}
const idOf = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function packageView(model, id) {
  const e = model.packages.get(id);
  const { pkg } = e;
  const mods = e.modules.map((m) => ({ mod: m.mod, route: m.route, count: m.symbols.length })).sort((a, b) => (a.mod.slug < b.mod.slug ? -1 : 1));
  const sections = e.symbolCount <= BIG_MODULE ? sectionsOf(e.symbolIds.map((k) => model.symbols.get(k))).map(([h, list]) => [h, list.sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1)]) : [];
  return {
    type: 'package', title: `${pkg.name} | API reference | Future AGI Docs`, heading: pkg.name,
    description: pkg.summary, crumbs: crumbsFor(model, '', [{ name: LANG_LABEL[pkg.language], href: `${BASE}/${pkg.language}` }, { name: pkg.name }]),
    entry: e, pkg, source: e.source, mods, sections, byKind: e.counts,
    sidebar: { route: e.route, language: pkg.language, pkgId: id }, finder: finder(e),
    toc: [{ id: 'modules', text: 'Modules' }, ...sections.map(([h]) => ({ id: idOf(h), text: h }))],
    version: versionLine(pkg, e.source),
  };
}

export function versionLine(pkg, source) {
  const parts = [];
  if (pkg.version) parts.push(pkg.version);
  if (source?.commit) parts.push(shortCommit(source.commit));
  return parts.join(' · ');
}

function moduleView(model, id) {
  const m = model.modules.get(id);
  const e = model.packages.get(m.pkgId);
  const { pkg } = e;
  const isCli = pkg.language === 'cli';
  const commands = isCli ? [...m.symbols].sort((a, b) => (a.slug === m.mod.slug ? -1 : b.slug === m.mod.slug ? 1 : a.slug < b.slug ? -1 : 1)) : [];
  const sections = m.big || isCli ? [] : sectionsOf(m.symbols);
  return {
    type: 'module', commands, title: `${m.mod.importPath} | ${pkg.name} | API reference | Future AGI Docs`, heading: m.mod.importPath,
    description: m.mod.summary || pkg.summary, crumbs: crumbsFor(model, '', [{ name: LANG_LABEL[pkg.language], href: `${BASE}/${pkg.language}` }, { name: pkg.name, href: e.route }, { name: m.mod.slug }]),
    m, entry: e, pkg, source: e.source, sections, categories: m.big ? m.categories.map((c) => ({ name: c.name, count: c.symbols.length, href: `${m.route}/-/${c.slug}`, sample: c.symbols.slice(0, 3).map((s) => s.name) })) : [],
    sidebar: { route: m.route, language: pkg.language, pkgId: e.pkg.id, moduleId: id }, finder: finder(e),
    toc: isCli ? commands.map((c) => ({ id: c.slug, text: c.name })) : m.big ? [{ id: 'categories', text: 'Categories' }] : sections.map(([h]) => ({ id: idOf(h), text: h })),
    version: versionLine(pkg, e.source),
  };
}

function listingView(model, r) {
  const m = model.modules.get(r.id);
  const e = model.packages.get(m.pkgId);
  const cat = m.categories.find((c) => c.slug === r.category);
  const slice = cat.symbols.slice((r.page - 1) * PAGE_SIZE, r.page * PAGE_SIZE);
  const base = `${m.route}/-/${cat.slug}`;
  return {
    type: 'listing', title: `${cat.name} | ${m.mod.importPath} | API reference | Future AGI Docs`, heading: cat.name,
    description: `${cat.symbols.length} exports of ${m.mod.importPath} in ${cat.name}.`,
    crumbs: crumbsFor(model, '', [{ name: LANG_LABEL[e.pkg.language], href: `${BASE}/${e.pkg.language}` }, { name: e.pkg.name, href: e.route }, { name: m.mod.slug, href: m.route }, { name: cat.name }]),
    m, entry: e, pkg: e.pkg, category: cat, page: r.page, pages: cat.pages, sections: sectionsOf(slice), total: cat.symbols.length,
    prev: r.page > 1 ? (r.page === 2 ? base : `${base}/${r.page - 1}`) : null, next: r.page < cat.pages ? `${base}/${r.page + 1}` : null,
    sidebar: { route: r.route, language: e.pkg.language, pkgId: e.pkg.id, moduleId: m.mod.id }, finder: finder(e), toc: sectionsOf(slice).map(([h]) => ({ id: idOf(h), text: h })),
    noindexPage: r.page > 1,
  };
}

function symbolView(model, id) {
  const s = model.symbols.get(id);
  const m = model.modules.get(s.module);
  const e = model.packages.get(m.pkgId);
  const { pkg } = e;
  const toc = [];
  const imports = importLines(s, pkg);
  if (imports.length) toc.push({ id: 'import', text: 'Import' });
  // Mirror PageView/SignatureBlock: REST operations render no signature section, and the
  // sub-section ids of overload i carry the prefix `o<i>-` (none for the first).
  const showSig = Boolean((s.signatures?.length || s.type) && !s.rest);
  if (showSig) toc.push({ id: 'signature', text: 'Signature' });
  const sigs = showSig ? s.signatures || [] : [];
  const firstWith = (pred) => { const i = sigs.findIndex(pred); return i < 0 ? null : i === 0 ? '' : `o${i}-`; };
  if (sigs[0] && paramTableAdds(sigs[0], sigs[0].parameters)) toc.push({ id: 'parameters', text: s.kind === 'tool' ? 'Input' : 'Parameters' });
  const ret = firstWith((g) => g.returns && (g.returns.type || g.returns.doc));
  if (ret !== null) toc.push({ id: `${ret}returns`, text: 'Returns' });
  const thr = firstWith((g) => g.throws?.length);
  if (thr !== null) toc.push({ id: `${thr}throws`, text: 'Throws' });
  const mem = memberGroups(s.members);
  for (const g of mem.groups) toc.push({ id: idOf(g.heading), text: g.heading });
  if (mem.inherited.length) toc.push({ id: 'inherited', text: 'Inherited members' });
  const isRest = s.kind === 'operation';
  if (isRest) toc.push({ id: 'request', text: 'Request' }, { id: 'responses', text: 'Responses' }, { id: 'samples', text: 'Examples' });
  if (s.kind === 'schema' && s.schema) toc.push({ id: 'schema', text: 'Fields' });
  if (s.kind === 'command') toc.push({ id: 'usage', text: 'Usage' }, { id: 'options', text: 'Options' });
  const u = s.usages || {};
  const callers = (u.calledBy || []).filter((x) => model.symbols.has(x));
  const tools = model.toolByOperation.get(id) || [];
  const calls = model.callsBySymbol.get(id) || [];
  if (u.docs?.length) toc.push({ id: 'used-in-docs', text: 'Used in docs' });
  if (u.examples?.length) toc.push({ id: 'tested-examples', text: 'Tested examples' });
  if (callers.length || tools.length) toc.push({ id: 'called-by', text: 'Called by' });
  if (calls.length) toc.push({ id: 'calls', text: 'Calls' });
  const others = (s.importPaths || []).length;
  const trail = [{ name: LANG_LABEL[pkg.language], href: `${BASE}/${pkg.language}` }, { name: pkg.name, href: e.route }];
  if (!id.startsWith('cli:') || s.slug !== m.mod.slug) trail.push({ name: m.mod.slug, href: m.route });
  trail.push({ name: s.name });
  const kindLabel = KIND_LABEL[s.kind] || s.kind;
  return {
    type: 'symbol', title: `${s.name} | ${pkg.name} | API reference | Future AGI Docs`, heading: s.name,
    description: summaryOf(s.doc) || `${kindLabel} in ${pkg.name}`, crumbs: crumbsFor(model, '', trail),
    sym: s, mod: m, entry: e, pkg, source: e.source, kindLabel, badges: badgesOf(s, pkg), imports, mem, toc,
    callers, tools, calls, otherPaths: others,
    replacementHref: s.deprecated?.replacement ? hrefOf(model, s.deprecated.replacement) : null,
    replacementName: s.deprecated?.replacement ? s.deprecated.replacement.split('/').pop().replace('#', '.') : null, srcUrl: sourceUrl(e.source, s.source), version: versionLine(pkg, e.source),
    sidebar: { route: routeOf(id), language: pkg.language, pkgId: pkg.id, moduleId: m.mod.id }, finder: finder(e, s.kind),
    mdHref: `${routeOf(id)}.md`,
  };
}
export { hrefOf };
