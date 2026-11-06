/**
 * The interface switch (spec section 1.5): where each header tab
 * (Overview · TypeScript · Python · CLI · REST · MCP) goes from the current
 * page, computed at build time so no JavaScript is needed.
 *
 *   package page  the counterpart package (config `counterparts`), else the interface
 *   symbol page   the counterpart symbol: same name once case, '_' and '-' are
 *                 ignored; ties go to the matching module tail, then the
 *                 shortest import path. No match: the counterpart package with
 *                 ?from=<symbol id>. No pair: the product's only package in that
 *                 interface, else the interface page at the product's anchor.
 *   REST / MCP    the tool that wraps the endpoint, the endpoint a tool wraps,
 *                 and the SDK methods that call it (usages.calledBy)
 */
import { BASE, INTERFACES, hrefOf } from './model.mjs';

export const squash = (s) => String(s).toLowerCase().replace(/[_\-\s]/g, '');
const cache = new WeakMap();

function pairs(model) {
  let c = cache.get(model);
  if (c) return c;
  const pairOf = new Map();
  for (const [a, b] of model.config.counterparts || []) {
    if (!model.packages.has(a) || !model.packages.has(b)) continue;
    pairOf.set(a, (pairOf.get(a) || []).concat(b));
    pairOf.set(b, (pairOf.get(b) || []).concat(a));
  }
  const names = new Map(); // pkgId -> Map(squashed name -> [symbol])
  c = { pairOf, names };
  cache.set(model, c);
  return c;
}
function namesOf(model, pkgId) {
  const c = pairs(model);
  if (!c.names.has(pkgId)) {
    const map = new Map();
    for (const id of model.packages.get(pkgId)?.symbolIds || []) {
      if (id.startsWith('cli:')) continue;
      const s = model.symbols.get(id);
      const k = squash(s.name);
      (map.get(k) || map.set(k, []).get(k)).push(s);
    }
    c.names.set(pkgId, map);
  }
  return c.names.get(pkgId);
}
const tail = (model, s) => squash(model.modules.get(s.module)?.mod.slug.split('/').pop() || '');

/** Counterpart packages (ids) of a package in another language. */
export const counterpartPackages = (model, pkgId) => pairs(model).pairOf.get(pkgId) || [];

/** A configured counterpart of a renamed pair (`counterpartSymbols`: defineTool and omega_agents.tool) in `lang`, or null. */
export function symbolOverride(model, sym, lang) {
  for (const pair of model.config.counterpartSymbols || []) {
    const i = pair.indexOf(sym.id);
    if (i < 0) continue;
    const other = pair[1 - i];
    if (other?.startsWith(`${lang}:`) && model.symbols.has(other)) return other;
  }
  return null;
}

/** The counterpart of a symbol in another package, or null. */
export function counterpartSymbol(model, sym, otherPkgId) {
  const over = symbolOverride(model, sym, otherPkgId.split(':')[0]);
  if (over && over.startsWith(`${otherPkgId}/`)) return model.symbols.get(over);
  const list = namesOf(model, otherPkgId).get(squash(sym.name));
  if (!list?.length) return null;
  if (list.length === 1) return list[0];
  const t = tail(model, sym);
  const byPath = (s) => Math.min(...(s.importPaths || ['x'.repeat(999)]).map((p) => p.length));
  return [...list].sort((a, b) => (tail(model, b) === t) - (tail(model, a) === t) || byPath(a) - byPath(b) || (a.id < b.id ? -1 : 1))[0];
}

/** REST operations an SDK symbol calls: its own usages.calledBy (the sync stores them there) and the reverse index. */
export function opsCalledBy(model, s) {
  const out = new Set([...(s.usages?.calledBy || []).filter((x) => x.startsWith('rest:')), ...(model.callsBySymbol.get(s.id) || [])]);
  return [...out].filter((x) => model.symbols.has(x)).sort();
}
/** SDK methods (ids, maybe 'id#anchor') that call a REST operation, by language. */
function callersOf(model, opId) {
  const op = model.symbols.get(opId);
  const out = {};
  for (const c of op?.usages?.calledBy || []) {
    const lang = c.split(':')[0];
    if (!out[lang] && model.symbols.has(c.split('#')[0])) out[lang] = c;
  }
  return out;
}

/**
 * Tabs for a page: [{ id, label, href, current }]. `ctx`: { language, product,
 * pkgId?, sym? } (sym: the symbol of a symbol page).
 */
export function interfaceTabs(model, ctx = {}) {
  const present = new Set([...model.packages.values()].map((e) => e.pkg.language));
  const tabs = [{ id: 'overview', label: 'Overview', href: BASE, current: !ctx.language }];
  for (const i of INTERFACES) {
    if (!present.has(i.id)) continue;
    tabs.push({ id: i.id, label: i.label, href: tabHref(model, ctx, i.id), current: ctx.language === i.id });
  }
  return tabs;
}

function tabHref(model, ctx, lang) {
  const iface = `${BASE}/${lang}`;
  if (!ctx.pkgId || ctx.language === lang) {
    if (ctx.language === lang && ctx.pkgId) return model.packages.get(ctx.pkgId).route;
    return iface;
  }
  const s = ctx.sym;
  // REST endpoints and MCP tools: the wrapped endpoint, the wrapping tool, the calling SDK method.
  if (s && (s.kind === 'operation' || s.kind === 'tool')) {
    const opId = s.kind === 'operation' ? s.id : s.tool?.operation;
    if (lang === 'rest' && opId && model.symbols.has(opId)) return hrefOf(model, opId);
    if (lang === 'mcp') { const t = (model.toolByOperation.get(opId) || [])[0]; if (t) return hrefOf(model, t); }
    const caller = opId ? callersOf(model, opId)[lang] : null;
    if (caller) return hrefOf(model, caller);
    return iface;
  }
  // SDK symbol -> the endpoint it calls, and the tool that wraps that endpoint.
  if (s && (lang === 'rest' || lang === 'mcp')) {
    const ops = opsCalledBy(model, s);
    if (ops.length === 1) {
      if (lang === 'rest') return hrefOf(model, ops[0]);
      const t = (model.toolByOperation.get(ops[0]) || [])[0];
      if (t) return hrefOf(model, t);
    }
  }
  const over = s ? symbolOverride(model, s, lang) : null;
  if (over) return hrefOf(model, over);
  const other = counterpartPackages(model, ctx.pkgId).find((p) => p.startsWith(`${lang}:`));
  if (other) {
    if (!s) return model.packages.get(other).route;
    const hit = counterpartSymbol(model, s, other);
    if (hit) return hrefOf(model, hit.id);
    return `${model.packages.get(other).route}?from=${encodeURIComponent(s.id)}`;
  }
  const product = ctx.product;
  const same = [...model.packages.values()].filter((e) => e.pkg.language === lang && e.product === product);
  const from = s ? `?from=${encodeURIComponent(s.id)}` : '';
  if (same.length === 1) return same[0].route + from;
  if (!same.length) return iface; // nothing of this product there: the interface page, never a dead tab
  return `${iface}${from}${product ? `#${product}` : ''}`;
}

/** "Also available as" rows for a symbol: [{ label, name, href }]. */
export function alsoAvailable(model, sym, pkgId) {
  const out = [];
  const seen = new Set([sym.id]); // a page never lists itself (the operation's calledBy holds its own MCP tool)
  const add = (label, id) => {
    if (!id || seen.has(id)) return;
    const [base, anchor] = id.split('#');
    const t = model.symbols.get(base);
    if (!t) return;
    const m = anchor ? t.members?.find((x) => (x.anchor || x.name) === anchor) : null;
    const name = t.kind === 'operation' ? `${t.rest?.method?.toUpperCase()} ${t.rest?.path}` : m ? `${t.name}.${m.name}` : t.name;
    seen.add(id);
    out.push({ label, name, href: hrefOf(model, id) });
  };
  const lbl = (id) => ({ typescript: 'TypeScript', python: 'Python', rest: 'REST', mcp: 'MCP', cli: 'CLI' })[id.split(':')[0]];
  for (const lang of ['typescript', 'python']) { const over = symbolOverride(model, sym, lang); if (over) add(lbl(over), over); }
  for (const other of counterpartPackages(model, pkgId)) { const hit = counterpartSymbol(model, sym, other); if (hit) add(lbl(other), hit.id); }
  if (sym.kind === 'operation') {
    for (const t of model.toolByOperation.get(sym.id) || []) add('MCP', t);
    for (const c of sym.usages?.calledBy || []) if (!c.startsWith('rest:')) add(lbl(c), c);
  } else if (sym.kind === 'tool') {
    if (sym.tool?.operation) add('REST', sym.tool.operation);
    for (const c of model.symbols.get(sym.tool?.operation)?.usages?.calledBy || []) add(lbl(c), c);
  } else {
    for (const op of opsCalledBy(model, sym).slice(0, 6)) { add('REST', op); for (const t of model.toolByOperation.get(op) || []) add('MCP', t); }
  }
  return out.slice(0, 12);
}
