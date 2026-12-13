// Parameters, type parameters and class/interface members for the TS extractor.
import ts from 'typescript';
import { makeDoc } from '../lib/model.mjs';

const hidden = (m) => (m.modifiers ?? []).some((x) => x.kind === ts.SyntaxKind.PrivateKeyword) || (m.name && (ts.isPrivateIdentifier(m.name) || (ts.isIdentifier(m.name) && m.name.text.startsWith('_'))));
const has = (m, kind) => (m.modifiers ?? []).some((x) => x.kind === kind);

export function typeParams(node, ctx) {
  const tx = (n) => ctx.rangeText(n.getSourceFile(), n.getStart(), n.end, ctx.typeIdents(n), ctx.resolveIdent);
  return (node.typeParameters ?? []).map((t) => {
    const o = { name: t.name.text };
    if (t.constraint) o.type = tx(t.constraint);
    if (t.default) o.default = t.default.getText().replace(/\s+/g, ' ');
    return o;
  });
}

function literalProps(typeNode, ctx) {
  if (!typeNode) return undefined;
  let lit = ts.isTypeLiteralNode(typeNode) ? typeNode : null;
  if (!lit && ts.isTypeReferenceNode(typeNode)) {
    let sym;
    try { sym = ctx.unalias(ctx.checker.getSymbolAtLocation(typeNode.typeName)); } catch {}
    const d = sym?.declarations?.[0];
    if (d && !d.getSourceFile().fileName.includes('/node_modules/')) {
      if (ts.isInterfaceDeclaration(d)) lit = d;
      else if (ts.isTypeAliasDeclaration(d) && ts.isTypeLiteralNode(d.type)) lit = d.type;
    }
  }
  if (!lit) return undefined;
  const props = lit.members.filter((m) => (ts.isPropertySignature(m) || ts.isPropertyDeclaration(m)) && m.name && !hidden(m)).slice(0, 60).map((m) => {
    const jd = ctx.jsdocOf(m);
    const o = { name: m.name.getText() };
    if (m.type) o.type = ctx.rangeText(m.getSourceFile(), m.type.getStart(), m.type.end, ctx.typeIdents(m.type), ctx.resolveIdent);
    if (m.questionToken) o.optional = true;
    if (jd.doc) o.doc = jd.doc;
    return o;
  });
  return props.length ? props : undefined;
}

export function buildParameters(fn, ctx, jd) {
  jd = jd ?? ctx.jsdocOf(fn);
  return fn.parameters.map((p, i) => {
    const name = ts.isIdentifier(p.name) ? p.name.text : jd.params.has(`options`) ? 'options' : `arg${i}`;
    const o = { name };
    if (p.type) o.type = ctx.rangeText(p.getSourceFile(), p.type.getStart(), p.type.end, ctx.typeIdents(p.type), ctx.resolveIdent);
    if (p.questionToken || p.initializer) o.optional = true;
    if (p.initializer) o.default = p.initializer.getText().replace(/\s+/g, ' ').slice(0, 200);
    if (p.dotDotDotToken) o.rest = true;
    const d = makeDoc(jd.params.get(name) ?? [...jd.params.entries()].find(([k]) => k.split('.')[0] === name && !k.includes('.'))?.[1]);
    if (d) o.doc = d;
    const props = literalProps(p.type, ctx);
    if (props) {
      o.properties = props;
      for (const pr of props) { const sub = jd.params.get(`${name}.${pr.name}`); if (sub && !pr.doc) pr.doc = makeDoc(sub); }
    }
    return o;
  });
}

export function buildMembers(node, ctx) {
  const tx = (n) => ctx.rangeText(n.getSourceFile(), n.getStart(), n.end, ctx.typeIdents(n), ctx.resolveIdent);
  const out = [];
  const anchors = new Map();
  const anchor = (base) => { const n = anchors.get(base) ?? 0; anchors.set(base, n + 1); return n ? `${base}-${n + 1}` : base; };
  const byName = new Map();
  for (const m of node.members) {
    if (hidden(m) || ts.isConstructorDeclaration(m) || ts.isSemicolonClassElement?.(m)) continue;
    const jd = ctx.jsdocOf(m);
    if (jd.internal) continue;
    const isStatic = has(m, ts.SyntaxKind.StaticKeyword);
    const vis = has(m, ts.SyntaxKind.ProtectedKeyword) ? 'protected' : undefined;
    const sf = m.getSourceFile();
    const base = { source: { path: ctx.rel(sf.fileName), line: sf.getLineAndCharacterOfPosition(m.getStart(sf)).line + 1, endLine: sf.getLineAndCharacterOfPosition(m.end).line + 1 } };
    if (isStatic) base.static = true;
    if (vis) base.visibility = vis;
    if (jd.deprecated !== undefined) base.deprecated = jd.deprecated ? { message: jd.deprecated } : {};
    if (jd.doc) base.doc = jd.doc;
    if (ts.isPropertySignature(m) || ts.isPropertyDeclaration(m)) {
      const name = m.name.getText();
      const o = { name, kind: 'property', anchor: anchor((isStatic ? 'static-' : '') + name), ...base };
      if (m.type) o.type = tx(m.type);
      if (m.questionToken) o.optional = true;
      if (has(m, ts.SyntaxKind.ReadonlyKeyword)) o.readonly = true;
      if (m.initializer && m.initializer.getText().length <= 120) o.default = m.initializer.getText().replace(/\s+/g, ' ');
      out.push(o);
    } else if (ts.isMethodSignature(m) || ts.isMethodDeclaration(m)) {
      const name = m.name.getText();
      const key = (isStatic ? 's:' : '') + name;
      const sigFrom = m.typeParameters ? m.typeParameters.pos - 1 : m.parameters.pos - 1;
      const end = m.type ? m.type.end : m.parameters.end + 1;
      const head = ctx.rangeText(sf, sigFrom, end, ctx.typeIdents(m).filter((i) => i.getStart(sf) >= sigFrom && i.end <= end), ctx.resolveIdent);
      const sig = { text: { text: name + head.text, ...(head.refs ? { refs: head.refs.map((r) => ({ ...r, start: r.start + name.length, end: r.end + name.length })) } : {}) }, parameters: buildParameters(m, ctx, jd) };
      if (m.type) sig.returns = { type: tx(m.type), ...(jd.returns ? { doc: makeDoc(jd.returns) } : {}) };
      else if (jd.returns) sig.returns = { doc: makeDoc(jd.returns) };
      if (jd.throws.length) sig.throws = jd.throws.map((t) => ({ doc: makeDoc(t) }));
      const tp = typeParams(m, ctx);
      if (tp.length) sig.typeParameters = tp;
      if (has(m, ts.SyntaxKind.AsyncKeyword)) sig.async = true;
      const prev = byName.get(key);
      if (prev && ts.isMethodDeclaration(m) && m.body) { if (!prev.doc && jd.doc) prev.doc = jd.doc; continue; }
      if (prev) { prev.signatures.push(sig); if (!prev.doc && jd.doc) prev.doc = jd.doc; continue; }
      const o = { name, kind: 'method', anchor: anchor((isStatic ? 'static-' : '') + name), signatures: [sig], ...base };
      if (m.questionToken) o.optional = true;
      byName.set(key, o);
      out.push(o);
    } else if (ts.isGetAccessor(m) || ts.isSetAccessor(m)) {
      const name = m.name.getText();
      const key = 'a:' + (isStatic ? 's:' : '') + name;
      const prev = byName.get(key);
      const ty = ts.isGetAccessor(m) ? m.type : m.parameters[0]?.type;
      if (prev) { if (!prev.type && ty) prev.type = tx(ty); if (ts.isGetAccessor(m)) prev.readonly = prev.readonly && true; else delete prev.readonly; if (!prev.doc && jd.doc) prev.doc = jd.doc; continue; }
      const o = { name, kind: 'accessor', anchor: anchor((isStatic ? 'static-' : '') + name), ...base };
      if (ty) o.type = tx(ty);
      if (ts.isGetAccessor(m)) o.readonly = true;
      byName.set(key, o);
      out.push(o);
    } else if (ts.isIndexSignatureDeclaration(m)) {
      const o = { name: `[${m.parameters.map((p) => p.getText()).join(', ')}]`, kind: 'index-signature', anchor: anchor('index-signature'), ...base };
      if (m.type) o.type = tx(m.type);
      out.push(o);
    } else if (ts.isCallSignatureDeclaration(m) || ts.isConstructSignatureDeclaration(m)) {
      const ctor = ts.isConstructSignatureDeclaration(m);
      const sig = { text: { text: (ctor ? 'new ' : '') + `(${m.parameters.map((p) => p.getText()).join(', ')})` + (m.type ? ': ' + m.type.getText() : '') }, parameters: buildParameters(m, ctx, jd) };
      if (m.type) sig.returns = { type: tx(m.type) };
      out.push({ name: ctor ? 'new' : '()', kind: ctor ? 'constructor' : 'call-signature', anchor: anchor(ctor ? 'new' : 'call'), signatures: [sig], ...base });
    }
  }
  return out;
}
