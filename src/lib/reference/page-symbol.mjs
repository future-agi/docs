/**
 * The view of a symbol page (spec section 2.0, the symbol frame): breadcrumb,
 * meta row, H1, lede, import, declaration or signature, contract blocks,
 * description, examples, members, Learn, "Also available as", source and
 * prev/next. Pure data (and HTML strings from blocks.mjs) in, a plain object out.
 */
import { BASE, LANG_LABEL, byListing, hrefOf, kindLabelOf, routeOf, sourceUrl } from './model.mjs';
import { codeCard, docHtml, inlineHtml, ledeAndBody, ledeOf, splitExamples, textOf } from './docs.mjs';
import { GLYPH, LEAD_PATH, TAIL_PATH, compactRows, contractHtml, declarationHtml, enumTable, inheritedHtml, isPublic, kindToken, methodCards, methodDetail, propertiesTable, restTitle } from './blocks.mjs';
import { alsoAvailable, interfaceTabs } from './counterparts.mjs';
import { learnFor } from './learn.mjs';
import { anchorOf, esc, shortCommit } from './render.mjs';
import { tagTitle } from './tags.mjs';

export { tagTitle };

const CLASSY = ['class', 'dataclass', 'pydantic-model', 'exception'];
const IFACE = ['interface', 'protocol', 'typed-dict'];
const METHOD = ['method', 'classmethod', 'staticmethod', 'call-signature'];
const PROP = ['property', 'field', 'attribute', 'index-signature'];

/**
 * Import lines, the one to use first (spec S6 as amended by plan D4): the symbol's own package root, then
 * its own subpaths, then other packages that re-export it (shortest first in each group). A @omega/memory
 * symbol is imported from @omega/memory even though @omega/core re-exports it.
 */
export function importLines(sym, pkg, notices = {}) {
  const own = (p) => (pkg.language === 'python' ? 0 : p === pkg.name ? 0 : p.startsWith(`${pkg.name}/`) ? 1 : 2);
  const paths = [...(sym.importPaths || [])].sort((a, b) => own(a) - own(b) || a.length - b.length || (a < b ? -1 : 1));
  if (!paths.length) return [];
  if (pkg.language === 'typescript') {
    const typeOnly = sym.kind === 'interface' || sym.kind === 'type';
    return paths.map((p) => Object.hasOwn(notices, p) ? notices[p] : `import ${typeOnly ? 'type ' : ''}{ ${sym.name} } from "${p}";`);
  }
  // Python importPaths are full statements ('from fi.datasets import Dataset'): printed as they are.
  if (pkg.language === 'python') return paths.map((p) => (/^(from|import)\s/.test(p) ? p : `from ${p} import ${sym.name}`));
  return [];
}

/** Own members split into the groups of section 2.1/2.2, private names left out, protected ones apart. */
export function memberGroups(sym) {
  const own = (sym.members || []).filter((m) => !m.inheritedFrom && isPublic(m.name));
  const shown = own.filter((m) => m.visibility !== 'protected' && m.visibility !== 'private');
  const by = (kinds) => shown.filter((m) => kinds.includes(m.kind)).sort((a, b) => (b.static ? 1 : 0) - (a.static ? 1 : 0));
  const ctor = shown.filter((m) => m.kind === 'constructor' || m.name === '__init__');
  // Inherited members, one group per base symbol ('inheritedFrom' names the base member: 'id#anchor').
  const inherited = new Map();
  for (const m of (sym.members || []).filter((x) => x.inheritedFrom)) { const base = m.inheritedFrom.split('#')[0]; (inherited.get(base) || inherited.set(base, []).get(base)).push(m); }
  return {
    constructors: ctor,
    properties: by(PROP),
    methods: by(METHOD).filter((m) => m.name !== '__init__'),
    accessors: by(['accessor']),
    enumMembers: by(['enum-member']),
    protectedMembers: own.filter((m) => m.visibility === 'protected'),
    inherited: [...inherited.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([from, list]) => ({ from, members: list })),
  };
}

/**
 * A symbol of an open-source package that the extractor marks `ee` (in @omega/sdk, the typed
 * client for an Omega server and its callback types) is open source itself: what needs the
 * enterprise build is the server it talks to. Its badge says so, instead of "Enterprise",
 * which reads as a type the reader cannot use. A package that is itself `ee` keeps "Enterprise".
 */
export const SERVER_API_BADGE = {
  label: 'Server API',
  tone: 'ee',
  title: 'Open source, in this package. It is used with an Omega server, and running that server needs the enterprise build.',
};

export function badgesOf(sym, pkg) {
  const out = [];
  const edition = sym.edition || pkg.edition;
  if (edition === 'ee') out.push(pkg.edition === 'oss' ? SERVER_API_BADGE : { label: 'Enterprise', tone: 'ee' });
  else if (edition === 'cloud') out.push({ label: 'Cloud', tone: 'cloud' });
  if (sym.experimental) out.push({ label: 'Experimental', tone: 'warn' });
  if (sym.deprecated) out.push({ label: 'Deprecated', tone: 'danger' });
  for (const b of sym.rest?.badges || []) if (b === 'sdk') out.push({ label: 'SDK', tone: 'info' }); else if (b === 'mcp') out.push({ label: 'MCP', tone: 'info' }); else if (b === 'deprecated' && !sym.deprecated) out.push({ label: 'Deprecated', tone: 'danger' }); else if (b === 'ee') out.push({ label: 'Enterprise', tone: 'ee' });
  return out;
}

/** Registry commands and release labels require confirmed publication. */
export const isPublished = (pkg) => pkg.registry?.published === true;

/**
 * The version a page shows. The commit it was generated from stays in the tooltip and the .md
 * twin's Source line, not in the label: a bare short SHA on every page means nothing to a
 * reader, and a link to it would 404 while the source repository is private. A published package shows
 * its documented version only when the registry confirms that exact version or names it as latest,
 * so a source version never reads like a release without a matching publication receipt.
 */
export const versionOf = (pkg) => (isPublished(pkg) && (pkg.registry.versionPublished === true || pkg.registry.latest === pkg.version) ? pkg.version || '' : '');

/**
 * Previous and next symbol in the same topic (or module), in listing order. A package's Start here symbols
 * (config `featured`) lead to each other in that order instead: createOmega, agent, tool, runAgent, not
 * their alphabetical neighbours.
 */
function neighbours(model, s, e, m) {
  const featured = ((model.config.featured || {})[e.pkg.id] || []).filter((id) => id.startsWith(`${e.pkg.id}/`) && model.symbols.has(id) && hrefOf(model, id));
  const fi = featured.indexOf(s.id);
  if (fi >= 0 && featured.length > 1) {
    const atF = (k) => (k >= 0 && k < featured.length ? (() => { const x = model.symbols.get(featured[k]); return { name: x.kind === 'operation' ? restTitle(x, model) : x.name, href: hrefOf(model, x.id) }; })() : null);
    return { prev: atF(fi - 1), next: atF(fi + 1) };
  }
  const t = model.symTopic.get(s.id);
  const list = (t ? t.symbols : m.symbols).filter((x) => !x.id.startsWith('cli:'));
  const sorted = t ? list : [...list].sort(byListing);
  const i = sorted.findIndex((x) => x.id === s.id);
  const at = (k) => (k >= 0 && k < sorted.length ? { name: sorted[k].kind === 'operation' ? restTitle(sorted[k], model) : sorted[k].name, href: hrefOf(model, sorted[k].id) } : null);
  return { prev: at(i - 1), next: at(i + 1) };
}

/** Section ids of a symbol page carry a prefix, so a member named description, source or signature keeps its own anchor (plan SP2-8). */
export const SEC = 'sec-';
export const secId = (id) => `${SEC}${id}`;
const BIG_CLASS = 40; // over this many methods, method details are collapsed to their signature (plan D7)
const MANY_PROPS = 12; // over this many properties, the table is collapsed

export function symbolView(model, id) {
  const s = model.symbols.get(id);
  const m = model.modules.get(s.module);
  const e = model.packages.get(m.pkgId);
  const { pkg } = e;
  const ctx = { model, pkgId: pkg.id, links: s.doc?.links, language: pkg.language };
  const route = routeOf(id);
  const toc = [];
  // Entries go in the order SymbolPage renders its blocks (plan SP2-9).
  const T = (tid, text, extra = {}) => toc.push({ id: secId(tid), text, ...extra });
  const name = s.kind === 'operation' ? restTitle(s, model) : s.name;

  // Lede, description, examples. An endpoint's summary that starts with its own 'METHOD /path' loses it
  // (the H1 and the endpoint bar already say it); one that is nothing else is no lede.
  // A trailing 'GET /api/…' (the endpoint bar shows the real method and path) goes from the lede too; the
  // description drops the sentence the lede came from.
  const ledeFull = s.kind === 'operation' ? ledeOf(s.doc).replace(LEAD_PATH, '').replace(/^[a-z]/, (c) => c.toUpperCase()) : ledeOf(s.doc);
  const lede = s.kind === 'operation' ? ledeFull.replace(TAIL_PATH, '') : ledeFull;
  // A first paragraph that opens with a pronoun ('This is ...') goes right under the lede it refers to, and the
  // Description starts after it: neither repeats the lede (ledeAndBody).
  const parts = ledeAndBody(s.doc?.markdown || '', ledeFull);
  const introHtml = parts.intro ? docHtml(parts.intro, ctx, 4) : '';
  const split = splitExamples(parts.body);
  const descriptionHtml = split.markdown ? docHtml(split.markdown, ctx, 4) : '';
  // An example under the Example heading needs no "Example" title of its own (plan SP2-1).
  const examples = split.examples.map((x) => codeCard(x.code, x.lang || (pkg.language === 'python' ? 'python' : 'ts'), /^(Examples?|Usage)$/i.test(x.title) ? '' : x.title));

  // Import, declaration, signatures
  const imports = importLines(s, pkg, model.npmImportNotices?.get(pkg.id));
  let declHtml = s.kind === 'operation' || s.kind === 'tool' || s.kind === 'schema' ? '' : declarationHtml(s, model, pkg.language);
  // A declaration that only says 'class X' or 'interface X' tells nothing the badge does not (plan SP1-8).
  if (declHtml && bareDeclaration(s, pkg.language)) declHtml = '';
  const fnLike = s.kind === 'function' || s.kind === 'module-function' || (s.kind === 'type' && s.signatures?.length) || ((s.kind === 'variable' || s.kind === 'attribute') && s.signatures?.length);
  const sigs = fnLike ? (s.signatures || []).map((g, i) => ({ html: g, contract: contractHtml(g, model, ctx, { h: 'h3', pre: i === 0 ? SEC : `${SEC}o${i}-` }) })) : [];
  // The import is a caption on the first code card when there is one, else a block of its own.
  const importOwn = imports.length > 0 && !declHtml && !sigs.length;
  if (importOwn) T('import', 'Import');

  // Kind-specific blocks (rendered right after the import)
  if (s.kind === 'operation') T('endpoint', 'Request'), T('responses', 'Responses'), T('examples', 'Example');
  if (s.kind === 'tool') { T('call', 'Call'); if (s.schema) T('input', 'Input'); if (model.symbols.get(s.tool?.operation)) T('backed-by', 'Backed by'); }
  if (s.kind === 'schema' && s.schema) T('fields', 'Fields');

  if (declHtml || sigs.length) T('signature', declHtml ? 'Declaration' : 'Signature');
  if (s.typeParameters?.length && !fnLike && declHtml) T('type-parameters', 'Type parameters');
  // Each contract entry links to the first overload that has it (ids of overload i carry 'o<i>-').
  const sigList = fnLike ? s.signatures || [] : [];
  const firstWith = (pred) => { const i = sigList.findIndex(pred); return i < 0 ? null : i === 0 ? '' : `o${i}-`; };
  const hasReturns = (g) => g.returns && (g.returns.doc || !/^(void|None|Promise<void>)?$/.test(g.returns.type?.text || ''));
  for (const [key, pred, text] of [['type-parameters', (g) => g.typeParameters?.length, 'Type parameters'], ['parameters', (g) => g.parameters?.length, 'Parameters'], ['returns', hasReturns, 'Returns'], ['throws', (g) => g.throws?.length, pkg.language === 'python' ? 'Raises' : 'Throws']]) {
    const pre = firstWith(pred);
    if (pre !== null) T(`${pre}${key}`, text);
  }
  if (descriptionHtml) T('description', 'Description');
  if (examples.length && s.kind !== 'operation') T('examples', examples.length > 1 ? 'Examples' : 'Example');

  // Members
  const g = memberGroups(s);
  const isClass = CLASSY.includes(s.kind);
  const isTypedDict = s.kind === 'typed-dict';
  const fieldsMode = s.kind === 'dataclass' || s.kind === 'pydantic-model';
  const memberToc = [];
  // `listed: false`: the group's entry only, not one rail entry per member (a folded properties table).
  const add = (gid, label, list, listed = true) => { if (!list.length) return; T(gid, label); if (listed) for (const x of list) memberToc.push({ id: anchorOf(x), text: x.name, glyph: GLYPH[isTypedDict && PROP.includes(x.kind) ? 'key' : x.kind] || 'M', group: secId(gid) }); };
  // Constructor: a 'constructor' member, or the class's own signature (Python __init__, and TypeScript
  // classes whose extractor put the constructor on the class: AgentCC, Dataset, every traceAI instrumentor).
  const ctorSigs = g.constructors.flatMap((c) => c.signatures || []);
  const ownCtor = isClass && !ctorSigs.length && s.signatures?.length ? s.signatures : [];
  const constructors = (fieldsMode && g.properties.length ? [] : [...ctorSigs, ...ownCtor]).map((sg) => ({ sig: namedConstructor(sg, s.name), contract: contractHtml(sg, model, ctx, { h: 'h3', pre: null }) }));
  if (constructors.length) T('constructor', 'Constructor');
  const collapseMethods = g.methods.length > BIG_CLASS;
  const propLabel = isTypedDict ? 'Keys' : fieldsMode ? 'Fields' : 'Properties';
  const propsTable = g.properties.length ? propertiesTable(g.properties, model, ctx, { keys: isTypedDict, label: propLabel }) : '';
  // A class's long properties table folds (OmegaRuntime: 41 rows). Fields of a dataclass or model, keys of a
  // TypedDict and properties of an interface are what readers come for: they stay open (recheck R1-15).
  const foldProps = isClass && !fieldsMode && g.properties.length > MANY_PROPS;
  const membersHtml = {
    properties: propsTable && foldProps ? `<details class="ref-more ref-props-more"><summary>Show all ${g.properties.length} ${propLabel.toLowerCase()}</summary>${propsTable}</details>` : propsTable,
    // Folded details are their own index: no cards above them (they would repeat every signature).
    methods: g.methods.length && !collapseMethods ? methodCards(g.methods, ctx) : '',
    methodDetails: g.methods.map((x) => methodDetail(x, model, ctx, sourceLine(e.source, x.source), { collapsed: collapseMethods })).join(''),
    accessors: g.accessors.length ? propertiesTable(g.accessors, model, ctx, { label: 'Accessors' }) : '',
    enumMembers: g.enumMembers.length ? enumTable(g.enumMembers, ctx) : '',
    protected: g.protectedMembers.length ? propertiesTable(g.protectedMembers.filter((x) => !METHOD.includes(x.kind)), model, ctx, { label: 'Protected properties' }) + g.protectedMembers.filter((x) => METHOD.includes(x.kind)).map((x) => methodDetail(x, model, ctx)).join('') : '',
    inherited: g.inherited.length ? inheritedHtml(g.inherited, model) : '',
  };
  // A class reads by what it does: Methods before Properties (plan SP1-9). Interfaces and models keep their fields first.
  const methodsFirst = isClass && !fieldsMode;
  const propId = isTypedDict ? 'keys' : fieldsMode ? 'fields' : 'properties';
  if (methodsFirst) add('methods', 'Methods', g.methods);
  add(propId, propLabel, g.properties, !foldProps);
  add('accessors', 'Accessors', g.accessors);
  add('members', 'Members', g.enumMembers);
  if (!methodsFirst) add('methods', 'Methods', g.methods);
  if (g.protectedMembers.length) T('protected', 'Protected');
  if (g.inherited.length) T('inherited', 'Inherited');
  const implementedBy = IFACE.includes(s.kind) ? (model.implementedBy.get(id) || []).map((x) => ({ name: model.symbols.get(x)?.name, href: hrefOf(model, x) })).filter((x) => x.href) : [];
  if (implementedBy.length) T('implemented-by', 'Implemented by');

  // Learn, also, source
  const learn = learnFor(model, s, e);
  T('learn', 'Learn');
  const also = alsoAvailable(model, s, pkg.id);
  if (also.length) T('also', 'Also available as');
  const srcUrl = sourceUrl(e.source, s.source);

  // Breadcrumb: language, package, topic (root symbols of a package with topics), module, name.
  const trail = [{ name: LANG_LABEL[pkg.language], href: `${BASE}/${pkg.language}` }, { name: pkg.name, href: e.route }];
  const topic = model.symTopic.get(id);
  if (m.root && topic && e.topics.length) trail.push({ name: topic.title, href: `${e.route}/-/${topic.slug}` });
  if (!m.root) trail.push({ name: pkg.language === 'rest' || pkg.language === 'mcp' ? tagTitle(m.mod.slug) : m.mod.slug, href: m.route });
  trail.push({ name });

  const kindLabel = kindLabelOf(s);
  const desc = textOf(lede) || `${kindLabel} in ${pkg.name}`;
  return {
    type: 'symbol', pageType: 'symbol', title: `${name} | ${pkg.name} | API reference | Future AGI Docs`, heading: name,
    description: desc.length > 200 ? desc.slice(0, 197) + '…' : desc,
    crumbs: [{ name: 'Reference', href: BASE }, ...trail].map((c, i, a) => (i === a.length - 1 ? { name: c.name } : c)),
    sym: s, mod: m, entry: e, pkg, source: e.source, kindLabel, kindToken: kindToken(s.kind), badges: badgesOf(s, pkg),
    version: versionOf(pkg), commit: e.source?.commit || '', repo: e.source?.repo || '',
    // An endpoint whose title is its summary needs no lede that says it again.
    hasMethods: g.methods.length > 0, ledeHtml: s.kind === 'operation' && textOf(lede).replace(/[.!?]$/, '').toLowerCase() === String(name).toLowerCase() ? '' : inlineHtml(lede, ctx), imports, importOwn, declHtml, sigs, constructors, fieldsMode, methodsFirst, propId, propLabel, collapseMethods,
    introHtml, descriptionHtml, examples, membersHtml, memberToc, implementedBy, learn, also, srcUrl, ctx,
    replacementHref: s.deprecated?.replacement ? hrefOf(model, s.deprecated.replacement) : null,
    replacementName: s.deprecated?.replacement ? s.deprecated.replacement.split('/').pop().replace('#', '.') : null,
    toc, ...neighbours(model, s, e, m), tabs: interfaceTabs(model, { language: pkg.language, product: e.product, pkgId: pkg.id, sym: s }),
    sidebar: { route, language: pkg.language, pkgId: pkg.id, moduleId: m.mod.id, topic: topic?.slug || null },
    finder: { language: LANG_LABEL[pkg.language], package: pkg.name, kind: kindLabel }, mdHref: `${route}.md`, product: e.product,
  };
}

/** A constructor signature with its class name: 'new (options: …)' prints as 'new OmegaRuntime(options: …)'. */
export function namedConstructor(sig, name) {
  const text = sig?.text?.text || '';
  const m = text.match(/^new\s*(?=[<(])/);
  if (!m || !name) return sig;
  const at = m[0].length;
  const add = (m[0].endsWith(' ') ? '' : ' ') + name;
  const shift = add.length;
  return { ...sig, text: { ...sig.text, text: `${text.slice(0, at).trimEnd()} ${name}${text.slice(at)}`, refs: (sig.text.refs || []).map((r) => (r.start >= at ? { ...r, start: r.start + shift, end: r.end + shift } : r)) } };
}

/** True when a class, interface or enum declaration would print only its keyword and name. */
export function bareDeclaration(s, language) {
  const py = language === 'python';
  if (s.typeParameters?.length || s.extends?.length || s.implements?.length) return false;
  if (['class', 'dataclass', 'pydantic-model', 'exception'].includes(s.kind)) return true;
  if (['interface'].includes(s.kind)) return !py;
  if (s.kind === 'enum') return !py;
  return false;
}

/** 'Source: path:line' for a member; a link only when the repository is public (D7). */
/**
 * "On this page" entries (3.4): each block, with the members of its group. Every
 * member is listed; those past the first `limit` carry `more` (rendered hidden
 * until "Show all N" reveals them), and `cut` says where the button goes: the
 * entry and the position of the first hidden member in it.
 */
export function tocEntries(toc, memberToc, limit = 60) {
  const groups = new Map();
  for (const m of memberToc || []) (groups.get(m.group) || groups.set(m.group, []).get(m.group)).push(m);
  let n = 0;
  let cut = null;
  const entries = (toc || []).map((t, i) => {
    const list = (groups.get(t.id) || []).map((m) => ({ ...m, more: n++ >= limit }));
    const at = list.findIndex((m) => m.more);
    if (!cut && at >= 0) cut = { entry: i, index: at };
    return { ...t, list };
  });
  // The first `limit` members end exactly at a group's end: the button closes that group.
  if (cut && cut.index === 0 && cut.entry > 0) {
    let e = cut.entry - 1;
    while (e > 0 && !entries[e].list.length) e--;
    if (entries[e].list.length) cut = { entry: e, index: entries[e].list.length };
  }
  return { entries, total: n, cut };
}

export function sourceLine(source, ref) {
  if (!ref?.path) return '';
  const url = sourceUrl(source, ref);
  return url ? `<p class="ref-source"><a href="${esc(url)}" rel="noopener">View source</a></p>` : '';
}
export { compactRows };
