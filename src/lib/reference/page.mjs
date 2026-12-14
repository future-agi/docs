/**
 * View models of the reference pages (spec section 1.6): home, interface,
 * group, package, README, topic, all symbols, modules and module pages; symbol
 * pages are in page-symbol.mjs. Pure data in, plain objects out, so pages, the
 * Markdown twins and the tests all read the same thing.
 */
import { BASE, INTERFACES, LANG_LABEL, PAGE_SIZE, PRODUCTS, byListing, hrefOf, interfaceOf, moduleSummaryOf, productGroups, sectionsOf } from './model.mjs';
import { cliLede, summaryText, textOf } from './docs.mjs';
import { interfaceTabs } from './counterparts.mjs';
import { readmeOf } from './publish.mjs';
import { readmeRouteOf } from './routes.mjs';
import { badgesOf, importLines, isPublished, memberGroups, symbolView, tagTitle, versionOf } from './page-symbol.mjs';
import { pageTitle, usagesOf } from './learn.mjs';
import { cardWorthy, restTitle } from './blocks.mjs';
import { isHiddenRoute } from '../hidden-routes.mjs';

export { importLines, memberGroups, badgesOf };
export const START_HERE = 6;

const crumbs = (...trail) => [{ name: 'Reference', href: BASE }, ...trail].map((c, i, a) => (i === a.length - 1 ? { name: c.name } : c));
const finder = (e, kind = '') => ({ language: e ? LANG_LABEL[e.pkg.language] : '', package: e?.pkg.name || '', kind });
const plain = (s) => textOf(s);
const title = (...parts) => [...parts, 'API reference', 'Future AGI Docs'].join(' | ');

export function viewFor(model, route) {
  const r = model.routes.get(route);
  if (!r) return null;
  let v;
  switch (r.type) {
    case 'home': v = homeView(model); break;
    case 'language': v = languageView(model, r.language); break;
    case 'group': v = groupView(model, r); break;
    case 'package': v = packageView(model, r.id); break;
    case 'readme': v = readmeView(model, r.id); break;
    case 'topic': case 'all': v = listingView(model, r); break;
    case 'modules': v = modulesView(model, r.id); break;
    case 'module': v = moduleView(model, r); break;
    case 'symbol': v = symbolView(model, r.id); break;
    default: return null;
  }
  v.route = route;
  v.sidebar = { ...v.sidebar, kind: r.type, route };
  v.mdHref = v.mdHref || `${route}.md`;
  return v;
}

const packageCount = (model, lang, product) => [...model.packages.values()].filter((e) => e.pkg.language === lang && e.product === product);

function homeView(model) {
  const card = (lang, product, label, extra, prose = false) => {
    const pkgs = packageCount(model, lang, product).sort((a, b) => b.usageScore - a.usageScore || b.symbolCount - a.symbolCount);
    if (!pkgs.length) return null;
    const pinned = ((model.config.homeNames || {})[`${lang}:${product}`] || []).filter((n) => pkgs.some((e) => e.pkg.name === n));
    const names = (pinned.length ? pinned : pkgs.slice(0, lang === 'cli' ? 1 : 2).map((e) => e.pkg.name));
    const more = pkgs.length - names.length;
    // REST and MCP cards name a product ("Future AGI Management API"), set in the body font, not as code.
    // Every card ends in the same kind of footer, a count of what the link leads to.
    const total = `${pkgs.length} ${lang === 'cli' ? (pkgs.length === 1 ? 'command-line tool' : 'command-line tools') : pkgs.length === 1 ? 'package' : 'packages'}`;
    return { label, href: `${BASE}/${lang}${['rest', 'mcp'].includes(lang) ? '' : `#${product}`}`, names, prose, note: extra || total, more };
  };
  const count = (lang, kind) => [...model.symbols.values()].filter((s) => s.id.startsWith(`${lang}:`) && s.kind === kind).length;
  const products = [
    { ...PRODUCTS[0], cards: [card('typescript', 'omega', 'TypeScript'), card('cli', 'omega', 'CLI')] },
    // One interface order everywhere: TypeScript, Python, then the platform's REST API and MCP server.
    { ...PRODUCTS[1], cards: [card('typescript', 'platform', 'TypeScript'), card('python', 'platform', 'Python'), card('rest', 'platform', 'REST API', `${count('rest', 'operation').toLocaleString('en-US')} endpoints`, true), card('mcp', 'platform', 'MCP server', `${count('mcp', 'tool').toLocaleString('en-US')} tools`, true)] },
  ].map((p) => ({ ...p, cards: p.cards.filter(Boolean) })).filter((p) => p.cards.length);
  const names = products.map((p) => p.id === 'platform' ? `the ${p.label}` : p.label).join(' and ');
  return {
    type: 'home', pageType: 'home', title: 'API reference | Future AGI Docs', heading: 'API reference',
    description: `Every class, function, command and endpoint${names ? ` of ${names}` : ''}, generated from source at a pinned commit.`,
    crumbs: [{ name: 'Reference' }], products, tabs: interfaceTabs(model, {}), toc: [], sidebar: {}, finder: finder(null),
  };
}

function languageView(model, language) {
  const iface = interfaceOf(language);
  const products = productGroups(model, language).map((p) => ({
    ...p,
    groups: p.groups.map((g) => ({ ...g, top: g.packages.slice(0, 3), more: Math.max(0, g.packages.length - 3) })),
  }));
  const single = ['rest', 'mcp'].includes(language) ? [...model.packages.values()].find((e) => e.pkg.language === language) : null;
  let facts = null;
  let areas = [];
  if (single) {
    const n = single.symbolCount;
    const ops = single.counts.operation || 0;
    const groups = single.subModules.filter((m) => m.symbols.some((s) => s.kind !== 'schema'));
    facts = language === 'rest'
      ? [['Cloud Base URL', model.config.apiBaseUrl || 'https://api.futureagi.com'], ['Self-hosted Base URL', model.config.apiBaseUrlSelfHost || 'http://localhost:8000'], ['Authentication', 'X-Api-Key and X-Secret-Key headers'], ['Public Endpoints', ops.toLocaleString('en-US')]]
      : [['Transport', 'Streamable HTTP'], ['Authentication', 'Your Future AGI API key'], ['Tools', n.toLocaleString('en-US')], ['Tool groups', String(groups.length)]];
    // The API's areas (REST tags, MCP tool groups) with their counts: the landing is a map, not one card.
    areas = groups.map((m) => ({ title: tagTitle(m.mod.slug), count: m.symbols.filter((s) => s.kind !== 'schema').length, href: m.route, summary: textOf(moduleSummaryOf(model, m)) }))
      .sort((a, b) => b.count - a.count || (a.title < b.title ? -1 : 1));
  }
  const cli = language === 'cli' ? cliLanding(model) : null;
  return {
    type: 'language', pageType: 'interface', title: title(`${iface.label} reference`), heading: `${iface.label} reference`,
    description: iface.lede, crumbs: crumbs({ name: iface.label }), language, iface, products, single, facts, areas, cli,
    tabs: interfaceTabs(model, { language }), sidebar: { language }, finder: { language: LANG_LABEL[language], package: '', kind: '' },
    toc: single ? [] : cli ? [{ id: 'omega-command', text: 'omega' }, ...products.map((p) => ({ id: p.product, text: p.label === 'Omega' ? 'Kits and harness' : p.label }))] : products.map((p) => ({ id: p.product, text: p.label })),
  };
}

/**
 * The CLI landing leads with the omega command (plan SP1-16): its command categories from the shard
 * ('Getting started', 'Build & run agents'), each command linked, and a link to all commands. The kits follow.
 */
function cliLanding(model) {
  const e = model.packages.get('cli:omega');
  if (!e) return null;
  const families = e.symbolIds.map((id) => model.symbols.get(id)).filter((s) => s.kind === 'command' && s.slug === model.modules.get(s.module)?.mod.slug && s.category && !/^more\b/i.test(s.category));
  const cats = new Map();
  for (const s of families) (cats.get(s.category) || cats.set(s.category, []).get(s.category)).push({ name: s.cli?.path || s.name, href: hrefOf(model, s.id), summary: textOf(cliLede(s)) });
  const total = e.subModules.length;
  return { route: e.route, summary: textOf(e.summary), categories: [...cats].map(([name, commands]) => ({ name: name.replace(/&/g, 'and'), commands })), total, all: model.routes.has(`${e.route}/-/modules`) ? `${e.route}/-/modules` : e.route };
}

function groupView(model, r) {
  const p = productGroups(model, r.language).flatMap((x) => x.groups.map((g) => ({ ...g, product: x.product }))).find((g) => g.slug === r.group);
  const rows = [...p.packages].sort((a, b) => (a.pkg.name.toLowerCase() < b.pkg.name.toLowerCase() ? -1 : 1));
  return {
    type: 'group', pageType: 'group', title: title(p.name, LANG_LABEL[r.language]), heading: p.name, description: p.summary || `${p.name} packages.`,
    crumbs: crumbs({ name: LANG_LABEL[r.language], href: `${BASE}/${r.language}` }, { name: p.name }), language: r.language, group: p, rows,
    tabs: interfaceTabs(model, { language: r.language }), sidebar: { language: r.language, group: p.name }, finder: { language: LANG_LABEL[r.language], package: '', kind: '' }, toc: [], product: p.product,
  };
}

const installRoute = '/docs/omega/get-started/installation';
export const OMEGA_INSTALL = isHiddenRoute(installRoute) ? undefined : installRoute;
/**
 * Install line (D6): the registry command, or how to get it. A CLI ships with the npm package that
 * owns its bin (`agent-harness` with @omega/agent-harness), linked to that package's page when published;
 * otherwise its source-install label links only the installation guide. Unpublished Omega packages do too.
 * `note`: the documented version when the registry's latest differs ("Documents 0.2.3; the latest release is 0.3.0.").
 */
export function installOf(e, model) {
  const { pkg } = e;
  if (['rest', 'mcp'].includes(pkg.language)) return null;
  if (model?.config?.publish?.deprecatedPackages?.[pkg.id]) return null;
  const latest = isPublished(pkg) ? pkg.registry.latest : null;
  const note = latest && pkg.version && latest !== pkg.version ? `Documents ${pkg.version}; the latest release is ${latest}.` : '';
  // A publication flag cannot make a third-party scope an Omega install command.
  const forbidden = (value) => typeof value === 'string' && value.includes('@omega/');
  if (pkg.install && isPublished(pkg) && ![pkg.install, pkg.name, pkg.registry?.name].some(forbidden)) return { command: pkg.install, note };
  if (pkg.language === 'cli') {
    const owner = pkg.registry?.name;
    const page = owner && model ? [...model.packages.values()].find((x) => x.pkg.language === 'typescript' && x.pkg.name === owner) : null;
    const pending = !owner || forbidden(owner)
      ? 'Not on npm yet · install from source'
      : `Ships with ${owner}${page && isPublished(page.pkg) ? '' : ' · Not on npm yet · install from source'}`;
    const href = page && isPublished(page.pkg) ? page.route : OMEGA_INSTALL;
    return href && !isHiddenRoute(href) ? { pending, href } : { pending };
  }
  const reg = pkg.language === 'python' ? 'PyPI' : 'npm';
  const pending = `Not on ${reg} yet · install from source`;
  const href = e.product === 'omega' ? OMEGA_INSTALL : e.docsUrl;
  return href && !isHiddenRoute(href) ? { pending, href } : { pending };
}
/** Guides of a package: its guide, then config `extraGuides`, each with its page title. */
export function guidesOf(model, e) {
  const list = [e.docsUrl && { url: e.docsUrl }, ...((model.config.extraGuides || {})[e.pkg.id] || [])].filter(Boolean);
  return list.filter((g) => !isHiddenRoute(g.url)).map((g) => ({ url: g.url, title: g.title || pageTitle(g.url) || 'Guide' }));
}
const documented = (s) => (summaryText(s.doc) ? 1 : 0);
/** The CLIs a TypeScript package installs (cli:omega ships with @omega/cli), as { name, href }. */
function commandsOf(model, e) {
  if (e.pkg.language !== 'typescript') return [];
  return [...model.packages.values()].filter((x) => x.pkg.language === 'cli' && (x.pkg.registry?.name || '') === e.pkg.name).map((x) => ({ name: x.pkg.name, href: x.route }));
}
/**
 * The package's import line. A package installed for its command (config `publish.commandPackages`: @omega/cli)
 * has none: its exports are the helpers its commands are built from, and the header names the command instead.
 */
function importOf(e, model) {
  const { pkg } = e;
  if ((model?.config.publish?.commandPackages || []).includes(pkg.id)) return null;
  if (pkg.language === 'typescript') {
    const notices = model.npmImportNotices?.get(pkg.id) ?? {};
    return Object.hasOwn(notices, pkg.name) ? notices[pkg.name] : `import { … } from "${pkg.name}";`;
  }
  if (pkg.language === 'python') { const p = e.rootModule?.mod.importPath || e.modules[0]?.mod.importPath; return p ? `import ${p}` : null; }
  return null;
}
/**
 * Start here: config `featured`, then symbols the docs use most, classes and functions first. Every card
 * has a summary it can stand on (cardWorthy): a featured symbol without one gives its place to the next
 * documented symbol, so no card is blank or broken (recheck R1-4). `featured: { id: [] }` turns Start here off.
 */
export function startHere(model, e) {
  const cfg = model.config.featured || {};
  if (Array.isArray(cfg[e.pkg.id]) && cfg[e.pkg.id].length === 0) return [];
  const out = (cfg[e.pkg.id] || []).map((id) => model.symbols.get(id)).filter((s) => s && cardWorthy(s));
  const rank = (s) => (['class', 'function', 'module-function', 'dataclass', 'pydantic-model', 'command', 'operation', 'tool'].includes(s.kind) ? 0 : 1);
  const pool = e.symbolIds.map((id) => model.symbols.get(id)).filter((s) => !out.includes(s) && !s.name.startsWith('_') && (!s.id.startsWith('cli:') || s.slug === model.modules.get(s.module)?.mod.slug) && cardWorthy(s));
  // The ones the docs use most, then classes and functions.
  pool.sort((a, b) => usagesOf(model, b).length - usagesOf(model, a).length || rank(a) - rank(b) || byListing(a, b));
  for (const s of pool) { if (out.length >= START_HERE) break; if (usagesOf(model, s).length || out.length < 3) out.push(s); }
  return out.slice(0, START_HERE);
}

function packageView(model, id) {
  const e = model.packages.get(id);
  const { pkg } = e;
  const cli = pkg.language === 'cli';
  const code = pkg.language === 'typescript' || pkg.language === 'python';
  const topics = e.topics.map((t) => ({ title: t.title, summary: t.summary, count: t.symbols.length, href: `${e.route}/-/${t.slug}` }));
  // REST tags and MCP tool groups are the topics of those packages; they keep their module URLs.
  const moduleTopics = !code && !cli ? e.subModules.map((m) => ({ title: tagTitle(m.mod.slug), summary: plain(moduleSummaryOf(model, m)), count: m.symbols.length, href: m.route })) : [];
  const modules = code || cli ? e.subModules.map((m) => ({ name: m.mod.importPath || m.mod.slug, summary: plain(moduleSummaryOf(model, m)), count: m.symbols.length, href: m.route })) : [];
  const list = e.symbolIds.map((x) => model.symbols.get(x)).filter((s) => !s.name.startsWith('_') && !s.id.startsWith('cli:'));
  const inline = code && e.symbolCount <= 30 ? sectionsOf(list.sort(byListing)) : [];
  const rootCommands = cli && e.rootModule ? e.rootModule.symbols : [];
  const toc = [];
  // A small package lists all its symbols below: 'Start here' would repeat them (plan SP2-12).
  const start = e.symbolCount > START_HERE ? startHere(model, e) : [];
  if (rootCommands.length) toc.push(...cliToc(rootCommands[0]).filter((t) => !(e.subModules.length && t.id === 'subcommands')));
  else if (start.length) toc.push({ id: 'start-here', text: 'Start here' });
  if (topics.length || moduleTopics.length) toc.push({ id: 'topics', text: 'Topics' });
  else if (modules.length && modules.length <= 24) toc.push({ id: 'modules', text: cli ? 'Commands' : 'Modules' });
  if (inline.length) toc.push({ id: 'symbols', text: 'Symbols' });
  // A CLI whose one command renders here in full (agent-harness, the kits: usage, subcommands, options, exit codes)
  // is that command's page, with a command page's budget; omega, whose families have pages of their own, stays a package page.
  const commandPage = cli && rootCommands.length > 0 && !e.subModules.length;
  return {
    type: 'package', pageType: commandPage ? 'command' : 'package', title: title(pkg.name), heading: pkg.name, description: plain(e.summary) || pkg.name,
    crumbs: crumbs({ name: LANG_LABEL[pkg.language], href: `${BASE}/${pkg.language}` }, { name: pkg.name }),
    entry: e, pkg, source: e.source, lede: e.summary, version: versionOf(pkg), install: installOf(e, model), importLine: importOf(e, model), commands: commandsOf(model, e),
    guide: e.docsUrl, guides: guidesOf(model, e), overridden: !!(model.config.publish?.summaries || {})[pkg.id], repo: e.source?.publicSourceLinks && e.source?.repo ? `https://github.com/${e.source.repo}` : null,
    start, topics: topics.length ? topics : moduleTopics, modules: topics.length || moduleTopics.length ? [] : modules, inline, rootCommands,
    links: {
      all: model.routes.has(`${e.route}/-/all`) ? { href: `${e.route}/-/all`, count: e.symbolCount } : null,
      modules: model.routes.has(`${e.route}/-/modules`) ? { href: `${e.route}/-/modules`, count: e.subModules.length } : null,
      readme: readmeRouteOf(model, e),
    },
    deprecatedPackage: model.config.publish?.deprecatedPackages?.[id] || null,
    restFacts: pkg.language === 'rest' ? { base: model.config.apiBaseUrl || 'https://api.futureagi.com', selfHost: model.config.apiBaseUrlSelfHost || 'http://localhost:8000' } : null,
    toc, tabs: interfaceTabs(model, { language: pkg.language, product: e.product, pkgId: id }),
    sidebar: { language: pkg.language, pkgId: id }, finder: finder(e), product: e.product,
  };
}
export { tagTitle };

function readmeView(model, id) {
  const e = model.packages.get(id);
  return {
    type: 'readme', pageType: 'readme', title: title('README', e.pkg.name), heading: `${e.pkg.name} README`, description: plain(e.summary),
    crumbs: crumbs({ name: LANG_LABEL[e.pkg.language], href: `${BASE}/${e.pkg.language}` }, { name: e.pkg.name, href: e.route }, { name: 'README' }),
    entry: e, pkg: e.pkg, markdown: readmeOf(model, e), ctx: { model, pkgId: id, links: e.pkg.readme?.links, language: e.pkg.language },
    tabs: interfaceTabs(model, { language: e.pkg.language, product: e.product, pkgId: id }), sidebar: { language: e.pkg.language, pkgId: id }, finder: finder(e), toc: [], product: e.product,
  };
}

const pager = (base, page, pages, at = (n) => (n === 1 ? base : `${base}/${n}`)) => ({ page, pages, prev: page > 1 ? at(page - 1) : null, next: page < pages ? at(page + 1) : null });

function listingView(model, r) {
  const e = model.packages.get(r.id);
  const t = r.type === 'topic' ? e.topics.find((x) => x.slug === r.topic) : null;
  const all = t ? t.symbols : e.allOrder.map((id) => model.symbols.get(id));
  const base = `${e.route}/-/${t ? t.slug : 'all'}`;
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const slice = all.slice((r.page - 1) * PAGE_SIZE, r.page * PAGE_SIZE).filter((s) => !s.name.startsWith('_'));
  const sections = sectionsOf(slice);
  const guides = [];
  const key = [];
  if (t && r.page === 1) {
    // Key symbols: the ones the docs use most. Guides: the pages that use the most of them.
    const used = t.symbols.map((s) => [s, usagesOf(model, s)]).filter(([, u]) => u.length).sort((a, b) => documented(b[0]) - documented(a[0]) || b[1].length - a[1].length || byListing(a[0], b[0]));
    // Key symbols are cards: only those with a summary to show (recheck R1-4).
    key.push(...used.filter(([s]) => cardWorthy(s)).slice(0, 12).map(([s]) => s));
    const pages = new Map();
    for (const [, u] of used) for (const x of u) { const p = pages.get(x.url) || pages.set(x.url, { ...x, n: 0 }).get(x.url); p.n++; }
    guides.push(...[...pages.values()].sort((a, b) => (/^Tested in CI/.test(b.evidence || '') - /^Tested in CI/.test(a.evidence || '')) || b.n - a.n || (a.url < b.url ? -1 : 1)).slice(0, 5));
  }
  const heading = t ? t.title : `All ${e.pkg.name} symbols`;
  const toc = [...(guides.length ? [{ id: 'guides', text: 'Guides' }] : []), ...(key.length ? [{ id: 'key-symbols', text: 'Key symbols' }] : []), ...sections.map(([h]) => ({ id: idOf(h), text: h }))];
  return {
    type: r.type, pageType: 'listing', title: title(heading, e.pkg.name), heading, description: t ? t.summary || `${t.title} in ${e.pkg.name}.` : `Every symbol of ${e.pkg.name}, by kind.`,
    crumbs: crumbs({ name: LANG_LABEL[e.pkg.language], href: `${BASE}/${e.pkg.language}` }, { name: e.pkg.name, href: e.route }, { name: t ? t.title : 'All symbols' }),
    entry: e, pkg: e.pkg, topic: t, total: all.length, sections, guides, key, ...pager(base, r.page, pages), noindexPage: r.page > 1,
    tabs: interfaceTabs(model, { language: e.pkg.language, product: e.product, pkgId: e.pkg.id }), sidebar: { language: e.pkg.language, pkgId: e.pkg.id, topic: t?.slug || (r.type === 'all' ? '-all' : null) },
    finder: finder(e), toc, product: e.product,
  };
}
export const idOf = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function modulesView(model, id) {
  const e = model.packages.get(id);
  const rows = e.subModules.map((m) => {
    const fam = e.pkg.language === 'cli' ? m.symbols.find((s) => s.slug === m.mod.slug) || m.symbols[0] : null;
    return { name: fam ? fam.cli?.path || fam.name : m.mod.importPath || m.mod.slug, summary: plain(moduleSummaryOf(model, m) || (fam ? cliLede(fam) : '')), count: fam ? fam.cli?.subcommands?.length || 0 : m.symbols.length, href: m.route };
  });
  return {
    type: 'modules', pageType: 'listing', title: title('Modules', e.pkg.name), heading: e.pkg.language === 'cli' ? `${e.pkg.name} commands` : `${e.pkg.name} modules`, description: `${rows.length} ${e.pkg.language === 'cli' ? 'command families' : 'modules'} of ${e.pkg.name}.`,
    crumbs: crumbs({ name: LANG_LABEL[e.pkg.language], href: `${BASE}/${e.pkg.language}` }, { name: e.pkg.name, href: e.route }, { name: 'Modules' }),
    entry: e, pkg: e.pkg, rows, tabs: interfaceTabs(model, { language: e.pkg.language, product: e.product, pkgId: id }),
    sidebar: { language: e.pkg.language, pkgId: id, topic: '-modules' }, finder: finder(e), toc: [], product: e.product,
  };
}

function moduleView(model, r) {
  const m = model.modules.get(r.id);
  const e = model.packages.get(m.pkgId);
  const { pkg } = e;
  const cli = pkg.language === 'cli';
  const commands = cli ? [...m.symbols].sort((a, b) => (a.slug === m.mod.slug ? -1 : b.slug === m.mod.slug ? 1 : a.slug < b.slug ? -1 : 1)) : [];
  const pages = Math.max(1, Math.ceil(m.symbols.length / PAGE_SIZE));
  const slice = cli ? [] : m.symbols.slice((r.page - 1) * PAGE_SIZE, r.page * PAGE_SIZE).filter((s) => !s.name.startsWith('_'));
  const sections = sectionsOf(slice);
  const family = cli ? commands[0] : null;
  const heading = cli ? family?.cli?.path || family?.name || m.mod.slug : pkg.language === 'rest' || pkg.language === 'mcp' ? tagTitle(m.mod.slug) : m.mod.importPath || m.mod.slug;
  const desc = plain(moduleSummaryOf(model, m) || (cli && family ? cliLede(family) : '') || '');
  return {
    type: 'module', pageType: cli ? 'command' : 'listing', title: title(heading, pkg.name), heading, description: desc || `${heading} in ${pkg.name}.`, summary: desc,
    crumbs: crumbs({ name: LANG_LABEL[pkg.language], href: `${BASE}/${pkg.language}` }, { name: pkg.name, href: e.route }, { name: cli || pkg.language === 'rest' || pkg.language === 'mcp' ? heading : m.mod.slug }),
    m, entry: e, pkg, source: e.source, sections, commands, cli, version: versionOf(pkg), ...pager(m.route, r.page, pages, (n) => (n === 1 ? m.route : `${m.route}/-/${n}`)), noindexPage: r.page > 1,
    tabs: interfaceTabs(model, { language: pkg.language, product: e.product, pkgId: pkg.id, sym: family || undefined }),
    sidebar: { language: pkg.language, pkgId: pkg.id, moduleId: m.mod.id }, finder: finder(e, cli ? 'Command' : ''), product: e.product,
    toc: cli ? cliToc(family) : sections.map(([h]) => ({ id: idOf(h), text: h })),
  };
}

/** TOC of a CLI family page, in the order CliCommand renders its blocks. */
function cliToc(c) {
  const x = c?.cli || {};
  return [
    x.usage?.length && { id: 'usage', text: 'Usage' }, x.subcommands?.length && { id: 'subcommands', text: 'Subcommands' },
    x.arguments?.length && { id: 'arguments', text: 'Arguments' }, x.flags?.length && { id: 'options', text: 'Options' },
    x.exitCodes?.length && { id: 'exit-codes', text: 'Exit codes' }, x.localEndpoints?.length && { id: 'local-routes', text: 'Local HTTP routes' },
    { id: 'learn', text: 'Learn' },
  ].filter(Boolean);
}

export { restTitle, INTERFACES };
