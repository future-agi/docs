/**
 * The view of a symbol page (spec section 2.0, the symbol frame): breadcrumb,
 * meta row, H1, lede, import, declaration or signature, contract blocks,
 * description, examples, members, Learn, "Also available as", source and
 * prev/next. Pure data (and HTML strings from blocks.mjs) in, a plain object out.
 */
import { BASE, LANG_LABEL, byListing, hrefOf, kindLabelOf, routeOf, sourceUrl } from './model.mjs';
import { bodyWithoutLede, codeCard, docHtml, inlineHtml, ledeOf, splitExamples, textOf } from './docs.mjs';
import { GLYPH, compactRows, contractHtml, declarationHtml, enumTable, inheritedHtml, isPublic, kindToken, methodCards, methodDetail, propertiesTable, restTitle } from './blocks.mjs';
import { alsoAvailable, interfaceTabs } from './counterparts.mjs';
import { learnFor } from './learn.mjs';
import { anchorOf, esc, shortCommit } from './render.mjs';

// Words a tag title keeps in capitals or in their brand spelling (not 'Api', 'Mcp', 'V1').
const TAG_WORDS = { ai: 'AI', api: 'API', mcp: 'MCP', sdk: 'SDK', saml2: 'SAML2', saml: 'SAML', sso: 'SSO', llm: 'LLM', id: 'ID', url: 'URL', http: 'HTTP', json: 'JSON', csv: 'CSV', '2fa': '2FA', totp: 'TOTP', otel: 'OTel', agentcc: 'AgentCC', websocket: 'WebSocket' };
/** 'run-tests---eval-configs' or 'Run Tests - Eval Configs' -> 'Run tests: eval configs'; 'ai-tools' -> 'AI tools', 'v1' -> 'V1 API'. */
export function tagTitle(s) {
  const t = String(s).replace(/\s*-{2,}\s*|\s+-\s+/g, ': ').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (/^v\d+$/.test(t)) return `${t.toUpperCase()} API`;
  const words = t.split(' ').map((w) => TAG_WORDS[w] || w);
  return words.join(' ').replace(/^[a-z]/, (c) => c.toUpperCase());
}

const CLASSY = ['class', 'dataclass', 'pydantic-model', 'exception'];
const IFACE = ['interface', 'protocol', 'typed-dict'];
const METHOD = ['method', 'classmethod', 'staticmethod', 'call-signature'];
const PROP = ['property', 'field', 'attribute', 'index-signature'];

export function importLines(sym, pkg) {
  const paths = [...(sym.importPaths || [])].sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  if (!paths.length) return [];
  if (pkg.language === 'typescript') {
    const typeOnly = sym.kind === 'interface' || sym.kind === 'type';
    return paths.map((p) => `import ${typeOnly ? 'type ' : ''}{ ${sym.name} } from "${p}";`);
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

export function badgesOf(sym, pkg) {
  const out = [];
  const edition = sym.edition || pkg.edition;
  if (edition === 'ee') out.push({ label: 'Enterprise', tone: 'ee' });
  else if (edition === 'cloud') out.push({ label: 'Cloud', tone: 'cloud' });
  if (sym.experimental) out.push({ label: 'Experimental', tone: 'warn' });
  if (sym.deprecated) out.push({ label: 'Deprecated', tone: 'danger' });
  for (const b of sym.rest?.badges || []) if (b === 'sdk') out.push({ label: 'SDK', tone: 'info' }); else if (b === 'mcp') out.push({ label: 'MCP', tone: 'info' }); else if (b === 'deprecated' && !sym.deprecated) out.push({ label: 'Deprecated', tone: 'danger' }); else if (b === 'ee') out.push({ label: 'Enterprise', tone: 'ee' });
  return out;
}

export const versionOf = (pkg, source) => [pkg.version, source?.commit && shortCommit(source.commit)].filter(Boolean).join(' · ');

/** Previous and next symbol in the same topic (or module), in listing order. */
function neighbours(model, s, e, m) {
  const t = model.symTopic.get(s.id);
  const list = (t ? t.symbols : m.symbols).filter((x) => !x.id.startsWith('cli:'));
  const sorted = t ? list : [...list].sort(byListing);
  const i = sorted.findIndex((x) => x.id === s.id);
  const at = (k) => (k >= 0 && k < sorted.length ? { name: sorted[k].kind === 'operation' ? restTitle(sorted[k], model) : sorted[k].name, href: hrefOf(model, sorted[k].id) } : null);
  return { prev: at(i - 1), next: at(i + 1) };
}

export function symbolView(model, id) {
  const s = model.symbols.get(id);
  const m = model.modules.get(s.module);
  const e = model.packages.get(m.pkgId);
  const { pkg } = e;
  const ctx = { model, pkgId: pkg.id, links: s.doc?.links, language: pkg.language };
  const route = routeOf(id);
  const toc = [];
  const T = (tid, text, extra = {}) => toc.push({ id: tid, text, ...extra });
  const name = s.kind === 'operation' ? restTitle(s, model) : s.name;

  // Lede, description, examples
  const lede = ledeOf(s.doc);
  const split = splitExamples(bodyWithoutLede(s.doc?.markdown || '', lede));
  const descriptionHtml = split.markdown ? docHtml(split.markdown, ctx, 4) : '';
  const examples = split.examples.map((x) => codeCard(x.code, x.lang || (pkg.language === 'python' ? 'python' : 'ts'), x.title));

  // Import, declaration, signatures
  const imports = importLines(s, pkg);
  if (imports.length) T('import', 'Import');
  const declHtml = s.kind === 'operation' || s.kind === 'tool' || s.kind === 'schema' ? '' : declarationHtml(s, model, pkg.language);
  const fnLike = s.kind === 'function' || s.kind === 'module-function' || (s.kind === 'type' && s.signatures?.length) || ((s.kind === 'variable' || s.kind === 'attribute') && s.signatures?.length);
  const sigs = fnLike ? (s.signatures || []).map((g, i) => ({ html: g, contract: contractHtml(g, model, ctx, { h: 'h3', pre: i === 0 ? '' : `o${i}-` }) })) : [];
  if (declHtml || sigs.length) T('signature', declHtml ? 'Declaration' : 'Signature');
  if (s.typeParameters?.length && !fnLike) T('type-parameters', 'Type parameters');
  // Each contract entry links to the first overload that has it (ids of overload i carry 'o<i>-').
  const sigList = fnLike ? s.signatures || [] : [];
  const firstWith = (pred) => { const i = sigList.findIndex(pred); return i < 0 ? null : i === 0 ? '' : `o${i}-`; };
  const hasReturns = (g) => g.returns && (g.returns.doc || !/^(void|None|Promise<void>)?$/.test(g.returns.type?.text || ''));
  for (const [key, pred, text] of [['type-parameters', (g) => g.typeParameters?.length, 'Type parameters'], ['parameters', (g) => g.parameters?.length, 'Parameters'], ['returns', hasReturns, 'Returns'], ['throws', (g) => g.throws?.length, pkg.language === 'python' ? 'Raises' : 'Throws']]) {
    const pre = firstWith(pred);
    if (pre !== null) T(`${pre}${key}`, text);
  }
  if (descriptionHtml) T('description', 'Description');
  if (examples.length) T('examples', 'Examples');

  // Members
  const g = memberGroups(s);
  const isClass = CLASSY.includes(s.kind);
  const isTypedDict = s.kind === 'typed-dict';
  const fieldsMode = s.kind === 'dataclass' || s.kind === 'pydantic-model';
  const memberToc = [];
  const add = (gid, label, list) => { if (!list.length) return; T(gid, label); for (const x of list) memberToc.push({ id: anchorOf(x), text: x.name, glyph: GLYPH[isTypedDict && PROP.includes(x.kind) ? 'key' : x.kind] || 'M', group: gid }); };
  // Constructor: TS 'constructor' member, or a Python class's own signature.
  const ctorSigs = g.constructors.flatMap((c) => c.signatures || []);
  const pyCtor = isClass && !ctorSigs.length && pkg.language === 'python' && s.signatures?.length ? s.signatures : [];
  const constructors = (fieldsMode && g.properties.length ? [] : [...ctorSigs, ...pyCtor]).map((sg) => ({ sig: sg, contract: contractHtml(sg, model, ctx, { h: 'h3', pre: null }) }));
  if (constructors.length) T('constructor', 'Constructor');
  const membersHtml = {
    properties: g.properties.length ? propertiesTable(g.properties, model, ctx, { keys: isTypedDict, label: isTypedDict ? 'Keys' : fieldsMode ? 'Fields' : 'Properties' }) : '',
    methods: g.methods.length ? methodCards(g.methods, ctx) : '',
    methodDetails: g.methods.map((x) => methodDetail(x, model, ctx, sourceLine(e.source, x.source))).join(''),
    accessors: g.accessors.length ? propertiesTable(g.accessors, model, ctx, { label: 'Accessors' }) : '',
    enumMembers: g.enumMembers.length ? enumTable(g.enumMembers, ctx) : '',
    protected: g.protectedMembers.length ? propertiesTable(g.protectedMembers.filter((x) => !METHOD.includes(x.kind)), model, ctx, { label: 'Protected properties' }) + g.protectedMembers.filter((x) => METHOD.includes(x.kind)).map((x) => methodDetail(x, model, ctx)).join('') : '',
    inherited: g.inherited.length ? inheritedHtml(g.inherited, model) : '',
  };
  const propLabel = isTypedDict ? 'Keys' : fieldsMode ? 'Fields' : 'Properties';
  add(isTypedDict ? 'keys' : fieldsMode ? 'fields' : 'properties', propLabel, g.properties);
  add('methods', 'Methods', g.methods);
  add('accessors', 'Accessors', g.accessors);
  add('members', 'Members', g.enumMembers);
  if (g.protectedMembers.length) T('protected', 'Protected');
  if (g.inherited.length) T('inherited', 'Inherited');
  const implementedBy = IFACE.includes(s.kind) ? (model.implementedBy.get(id) || []).map((x) => ({ name: model.symbols.get(x)?.name, href: hrefOf(model, x) })).filter((x) => x.href) : [];
  if (implementedBy.length) T('implemented-by', 'Implemented by');

  // Kind-specific blocks
  if (s.kind === 'operation') T('endpoint', 'Request'), T('responses', 'Responses'), T('examples', 'Example');
  if (s.kind === 'tool') { T('call', 'Call'); if (s.schema) T('input', 'Input'); if (s.tool?.operation) T('backed-by', 'Backed by'); }
  if (s.kind === 'schema' && s.schema) T('fields', 'Fields');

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
    version: versionOf(pkg, e.source), commit: e.source?.commit || '', repo: e.source?.repo || '',
    ledeHtml: inlineHtml(lede, ctx), imports, declHtml, sigs, constructors, fieldsMode,
    descriptionHtml, examples, membersHtml, memberToc, implementedBy, learn, also, srcUrl, ctx,
    replacementHref: s.deprecated?.replacement ? hrefOf(model, s.deprecated.replacement) : null,
    replacementName: s.deprecated?.replacement ? s.deprecated.replacement.split('/').pop().replace('#', '.') : null,
    toc, ...neighbours(model, s, e, m), tabs: interfaceTabs(model, { language: pkg.language, product: e.product, pkgId: pkg.id, sym: s }),
    sidebar: { route, language: pkg.language, pkgId: pkg.id, moduleId: m.mod.id, topic: topic?.slug || null },
    finder: { language: LANG_LABEL[pkg.language], package: pkg.name, kind: kindLabel }, mdHref: `${route}.md`, product: e.product,
  };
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
