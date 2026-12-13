// TypeScript package extractor (compiler API, no build, no installed deps).
// extractTsPackage() -> { modules, symbols, diagnostics } in the reference model shape.
import ts from 'typescript';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, dirname, resolve as presolve } from 'node:path';
import { assignSlugs, makeDoc, npmSlug } from '../lib/model.mjs';
import { jsdocOf, rangeText, typeIdents } from './ts-text.mjs';
import { buildMembers, buildParameters, typeParams } from './ts-members.mjs';

const OPTIONS = {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  noEmit: true, skipLibCheck: true, allowJs: false, jsx: ts.JsxEmit.ReactJSX, types: [], noResolve: false,
  resolveJsonModule: false, esModuleInterop: true, allowSyntheticDefaultImports: true,
};

/** Map one package.json export target (dist/...) back to a source file, or null. */
export function distToSrc(pkgDir, target) {
  if (typeof target !== 'string') return null;
  const m = target.replace(/^\.\//, '').replace(/^(dist|build|lib)\//, '').replace(/^(esm|cjs|src|types|es)\//, '').replace(/\.(d\.ts|d\.mts|d\.cts|js|mjs|cjs)$/, '');
  for (const c of [`src/${m}.ts`, `src/${m}.tsx`, `src/${m}/index.ts`, `${m}.ts`, `${m}/index.ts`]) if (existsSync(join(pkgDir, c))) return join(pkgDir, c);
  return null;
}

/** subpath -> source file for every exported entry of a package.json. */
export function entryPoints(pkgDir, pkg, diagnostics) {
  const entries = new Map();
  const pick = (v) => {
    if (typeof v === 'string') return v;
    if (!v || typeof v !== 'object') return null;
    return pick(v.types) ?? pick(v.import) ?? pick(v.default) ?? pick(v.require);
  };
  const exp = pkg.exports;
  if (exp && typeof exp === 'object' && !Array.isArray(exp)) {
    const isMap = Object.keys(exp).some((k) => k.startsWith('.'));
    const map = isMap ? exp : { '.': exp };
    for (const [sub, v] of Object.entries(map)) {
      if (sub.includes('*')) continue;
      const t = pick(v);
      if (!t) continue;
      if (!/\.(d\.ts|d\.mts|js|mjs|cjs|ts)$/.test(t)) continue;
      const src = distToSrc(pkgDir, t);
      if (src) entries.set(sub, src);
      else diagnostics.push({ code: 'entry-unresolved', message: `export ${sub} -> ${t} has no source file`, path: sub });
    }
  } else {
    const t = pkg.types ?? pkg.typings ?? pkg.module ?? pkg.main;
    const src = t ? distToSrc(pkgDir, t) : existsSync(join(pkgDir, 'src/index.ts')) ? join(pkgDir, 'src/index.ts') : null;
    if (src) entries.set('.', src);
  }
  return entries;
}

/** Checker-printed types spell out absolute import("...") qualifiers; keep only the names. */
const cleanType = (t) => t.replace(/import\("[^"]*"\)\./g, '');

const modSlug = (sub) => (sub === '.' ? 'index' : sub.replace(/^\.\//, ''));
const KIND_PRIORITY = ['class', 'interface', 'enum', 'function', 'type', 'variable', 'namespace'];

function kindsOf(sym, checker) {
  const kinds = new Set();
  for (const d of sym.declarations ?? []) {
    if (ts.isClassDeclaration(d)) kinds.add('class');
    else if (ts.isInterfaceDeclaration(d)) kinds.add('interface');
    else if (ts.isTypeAliasDeclaration(d)) kinds.add('type');
    else if (ts.isEnumDeclaration(d)) kinds.add('enum');
    else if (ts.isFunctionDeclaration(d)) kinds.add('function');
    else if (ts.isModuleDeclaration(d) || ts.isSourceFile(d)) kinds.add('namespace');
    else if (ts.isVariableDeclaration(d)) {
      const i = d.initializer;
      kinds.add(i && (ts.isArrowFunction(i) || ts.isFunctionExpression(i)) ? 'function' : 'variable');
    }
  }
  return [...kinds].sort((a, b) => KIND_PRIORITY.indexOf(a) - KIND_PRIORITY.indexOf(b));
}

export function extractTsPackage({ pkgDir, repoRoot, pkgId, pkgName }) {
  const diagnostics = [];
  const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const entries = entryPoints(pkgDir, pkg, diagnostics);
  const files = [...new Set(entries.values())];
  const program = ts.createProgram(files, { ...OPTIONS, baseUrl: pkgDir });
  const checker = program.getTypeChecker();
  const rel = (f) => relative(repoRoot, f).split('\\').join('/');
  const inPkg = (f) => !f.includes('/node_modules/') && presolve(f).startsWith(presolve(pkgDir) + '/');
  const unalias = (s) => { let n = 0; while (s && s.flags & ts.SymbolFlags.Alias && n++ < 8) { try { const t = checker.getAliasedSymbol(s); if (!t || t === s) break; s = t; } catch { break; } } return s; };

  // Phase 1: group exports by declaration.
  const groups = new Map(); // key -> {sym, sites:[{sub,name}]}
  for (const [sub, file] of entries) {
    const sf = program.getSourceFile(file);
    const ms = sf && checker.getSymbolAtLocation(sf);
    if (!ms) { diagnostics.push({ code: 'entry-unresolved', message: `no module symbol for ${sub}`, path: sub }); continue; }
    for (const ex of checker.getExportsOfModule(ms)) {
      const name = ex.name === 'default' ? (unalias(ex).name === 'default' ? 'default' : unalias(ex).name) : ex.name;
      const r = unalias(ex);
      const decl = r.declarations?.[0];
      if (!decl || (r.flags & ts.SymbolFlags.Alias)) { diagnostics.push({ code: 'export-unresolved', message: `${name} (from ${sub}) does not resolve to a declaration`, symbol: name, path: sub }); continue; }
      if (decl.getSourceFile().fileName.includes('/node_modules/') || program.isSourceFileDefaultLibrary(decl.getSourceFile())) continue;
      const key = `${decl.getSourceFile().fileName}:${decl.pos}:${r.name}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { sym: r, sites: [] }));
      g.sites.push({ sub, name });
    }
  }

  // Canonical site: non-root subpath first, then by path, then name.
  const symbols = [];
  const declToId = new Map(); // decl node -> symbol id (for link resolution)
  const modulesByPath = new Map();
  const perModule = new Map();
  for (const g of groups.values()) {
    g.sites.sort((a, b) => (a.sub === '.') - (b.sub === '.') || (a.sub < b.sub ? -1 : a.sub > b.sub ? 1 : 0) || (a.name < b.name ? -1 : 1));
    const canon = g.sites[0];
    const kinds = kindsOf(g.sym, checker);
    if (!kinds.length) { diagnostics.push({ code: 'kind-unsupported', message: `${canon.name}: unsupported declaration kind`, symbol: canon.name }); continue; }
    const jd = jsdocOf(g.sym.declarations[0].parent && ts.isVariableDeclarationList(g.sym.declarations[0].parent) ? g.sym.declarations[0].parent.parent : g.sym.declarations[0]);
    if (jd.internal) continue;
    const entry = { kind: kinds[0], name: canon.name, sub: canon.sub, g, kinds, jd };
    (perModule.get(canon.sub) ?? perModule.set(canon.sub, []).get(canon.sub)).push(entry);
    symbols.push(entry);
  }
  for (const [sub] of entries) modulesByPath.set(sub, { id: `${pkgId}/${modSlug(sub)}`, slug: modSlug(sub), importPath: sub === '.' ? pkgName : `${pkgName}/${sub.replace(/^\.\//, '')}` });
  const allSlugs = [...modulesByPath.values()].map((m) => m.slug);
  for (const [sub, list] of perModule) {
    const m = modulesByPath.get(sub);
    const reserved = new Set(allSlugs.filter((s) => s.startsWith(m.slug + '/')).map((s) => s.slice(m.slug.length + 1).split('/')[0]));
    assignSlugs(list, reserved);
    for (const e of list) { e.id = `${m.id}/${e.slug}`; for (const d of e.g.sym.declarations) declToId.set(d, e.id); }
  }

  // Link resolver.
  const resolveIdent = (id) => {
    let s;
    try { s = checker.getSymbolAtLocation(id); } catch { return null; }
    if (!s) return null;
    if (s.flags & ts.SymbolFlags.TypeParameter) return null;
    const imp = (s.declarations ?? []).find((d) => ts.isImportSpecifier(d) || ts.isImportClause(d) || ts.isNamespaceImport(d));
    const r = unalias(s);
    const decl = r.declarations?.[0];
    if (decl && declToId.has(decl)) return { target: declToId.get(decl) };
    if (decl && !decl.getSourceFile().fileName.includes('/node_modules/') && !program.isSourceFileDefaultLibrary(decl.getSourceFile())) return null;
    if (imp) {
      const spec = ts.findAncestor(imp, ts.isImportDeclaration)?.moduleSpecifier;
      const pk = spec && ts.isStringLiteral(spec) ? spec.text : null;
      if (pk && !pk.startsWith('.')) return { external: { package: pk, name: id.text } };
    }
    return null;
  };
  const ctx = { checker, rangeText, resolveIdent, rel, jsdocOf, typeIdents, unalias, diagnostics };

  // Phase 2: build symbols.
  const out = [];
  for (const e of symbols) {
    const decls = e.g.sym.declarations;
    const sf0 = decls[0].getSourceFile();
    const pos = sf0.getLineAndCharacterOfPosition(decls[0].getStart(sf0));
    const s = { id: e.id, name: e.name, slug: e.slug, kind: e.kind, module: modulesByPath.get(e.sub).id, source: { path: rel(sf0.fileName), line: pos.line + 1, endLine: sf0.getLineAndCharacterOfPosition(decls[decls.length - 1].end).line + 1 } };
    const imp = [...new Set(e.g.sites.map((x) => (x.sub === '.' ? pkgName : `${pkgName}/${x.sub.replace(/^\.\//, '')}`)))];
    s.importPaths = imp;
    if (e.kinds.length > 1) s.mergedKinds = e.kinds;
    if (e.jd.doc) s.doc = e.jd.doc;
    if (e.jd.deprecated !== undefined) s.deprecated = e.jd.deprecated ? { message: e.jd.deprecated } : {};
    if (e.jd.since) s.since = e.jd.since;
    if (e.jd.experimental) s.experimental = true;
    if (e.jd.category) s.category = e.jd.category;
    const byKind = (k) => decls.filter((d) => (k === 'class' ? ts.isClassDeclaration(d) : k === 'interface' ? ts.isInterfaceDeclaration(d) : k === 'type' ? ts.isTypeAliasDeclaration(d) : k === 'enum' ? ts.isEnumDeclaration(d) : k === 'function' ? ts.isFunctionDeclaration(d) || (ts.isVariableDeclaration(d)) : ts.isVariableDeclaration(d)));
    try { fill(s, e, byKind, ctx); } catch (err) { diagnostics.push({ code: 'extract-error', message: String(err.message ?? err), symbol: e.name }); }
    if (!s.doc) diagnostics.push({ code: 'undocumented', message: 'no doc comment', symbol: e.id });
    out.push(s);
  }
  return { modules: [...modulesByPath.values()], symbols: out, diagnostics, pkg };
}

function fill(s, e, byKind, ctx) {
  const { rangeText, resolveIdent, typeIdents } = ctx;
  const tx = (node) => rangeText(node.getSourceFile(), node.getStart(), node.end, typeIdents(node), resolveIdent);
  const k = e.kind;
  const d0 = e.g.sym.declarations[0];
  const sf = d0.getSourceFile();
  if (k === 'class') {
    const cls = byKind('class')[0];
    s.typeParameters = typeParams(cls, ctx);
    for (const h of cls.heritageClauses ?? []) {
      const list = h.types.map((t) => tx(t));
      if (h.token === ts.SyntaxKind.ExtendsKeyword) s.extends = list; else s.implements = list;
    }
    const ctors = cls.members.filter(ts.isConstructorDeclaration);
    if (ctors.length) s.signatures = ctors.map((c) => ({ text: { text: `new ${e.name}(${c.parameters.map((p) => p.getText()).join(', ')})` }, parameters: buildParameters(c, ctx), ...(ctx.jsdocOf(c).doc ? { doc: ctx.jsdocOf(c).doc } : {}) }));
    s.members = buildMembers(cls, ctx);
  } else if (k === 'interface') {
    const ifs = byKind('interface');
    s.typeParameters = typeParams(ifs[0], ctx);
    const ext = ifs.flatMap((i) => (i.heritageClauses ?? []).flatMap((h) => h.types.map((t) => tx(t))));
    if (ext.length) s.extends = ext;
    s.members = ifs.flatMap((i) => buildMembers(i, ctx));
  } else if (k === 'type') {
    const ta = byKind('type')[0];
    s.typeParameters = typeParams(ta, ctx);
    s.type = tx(ta.type);
    if (ts.isTypeLiteralNode(ta.type)) s.members = buildMembers(ta.type, ctx);
  } else if (k === 'enum') {
    const en = byKind('enum')[0];
    s.members = en.members.map((m) => {
      const jd = ctx.jsdocOf(m);
      const o = { name: m.name.getText(), kind: 'enum-member', anchor: m.name.getText() };
      if (m.initializer) o.default = m.initializer.getText().slice(0, 200);
      if (jd.doc) o.doc = jd.doc;
      return o;
    });
  } else if (k === 'function') {
    const decl = byKind('function');
    const sigs = [];
    const overloads = decl.filter((d) => ts.isFunctionDeclaration(d) && !d.body);
    const impl = decl.filter((d) => !(ts.isFunctionDeclaration(d) && !d.body));
    for (const d of overloads.length ? overloads : impl) {
      const fn = ts.isVariableDeclaration(d) ? d.initializer : d;
      if (!fn || !fn.parameters) continue;
      const jd = ctx.jsdocOf(ts.isVariableDeclaration(d) ? d.parent.parent : d);
      const from = fn.typeParameters ? fn.typeParameters.pos - 1 : fn.parameters.pos - 1;
      const end = fn.type ? fn.type.end : fn.parameters.end + 1;
      const head = rangeText(sf, Math.max(from, 0), end, typeIdents(fn).filter((i) => i.getStart(sf) >= from && i.end <= end), resolveIdent);
      const sig = { text: { text: e.name + head.text, ...(head.refs ? { refs: head.refs.map((r) => ({ ...r, start: r.start + e.name.length, end: r.end + e.name.length })) } : {}) }, parameters: buildParameters(fn, ctx, jd), typeParameters: typeParams(fn, ctx) };
      if (fn.type) sig.returns = { type: tx(fn.type), ...(jd.returns ? { doc: makeDoc(jd.returns) } : {}) };
      else { const t = (() => { try { const sg = ctx.checker.getSignatureFromDeclaration(fn); return sg ? cleanType(ctx.checker.typeToString(ctx.checker.getReturnTypeOfSignature(sg), fn, ts.TypeFormatFlags.NoTruncation)) : null; } catch { return null; } })(); if (t) sig.returns = { type: { text: t.length > 300 ? t.slice(0, 299) + '\u2026' : t }, ...(jd.returns ? { doc: makeDoc(jd.returns) } : {}) }; else if (jd.returns) sig.returns = { doc: makeDoc(jd.returns) }; }
      if (jd.throws.length) sig.throws = jd.throws.map((t) => ({ doc: makeDoc(t) }));
      if ((fn.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)) sig.async = true;
      if (!sig.typeParameters?.length) delete sig.typeParameters;
      sigs.push(sig);
    }
    s.signatures = sigs;
  } else if (k === 'namespace') {
    const names = ctx.checker.getExportsOfModule(e.g.sym).map((x) => x.name).sort();
    s.type = { text: `namespace { ${names.slice(0, 40).join(', ')}${names.length > 40 ? ', \u2026' : ''} }` };
  } else if (k === 'variable') {
    const v = byKind('variable')[0];
    if (v.type) s.type = tx(v.type);
    else {
      let t = null;
      try { t = cleanType(ctx.checker.typeToString(ctx.checker.getTypeOfSymbolAtLocation(e.g.sym, v), v, ts.TypeFormatFlags.NoTruncation)); } catch {}
      if (t) s.type = { text: t.length > 400 ? t.slice(0, 399) + '\u2026' : t };
    }
    const isConst = ts.isVariableDeclarationList(v.parent) && (v.parent.flags & ts.NodeFlags.Const) !== 0;
    if (isConst && v.initializer && v.initializer.getText().length <= 120 && !ts.isObjectLiteralExpression(v.initializer)) s.type = { text: (s.type?.text ?? '') + ' = ' + v.initializer.getText().replace(/\s+/g, ' ') };
  }
  if (!s.typeParameters?.length) delete s.typeParameters;
  if (s.members && !s.members.length) delete s.members;
}
