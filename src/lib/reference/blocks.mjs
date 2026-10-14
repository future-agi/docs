/**
 * HTML for the contract blocks of a symbol page (spec sections 2.1-2.11):
 * declarations, parameter / property / key / enum tables, returns, throws,
 * member cards and their detail sections, inherited members, compact rows.
 * Strings, not components: a 22k-page build pays no per-row component cost.
 * Every value is escaped here; doc bodies come from docs.mjs.
 */
import { anchorOf, breakableIdent, esc, highlight, signatureHtml, typeHtml } from './render.mjs';
import { docHtml, inlineHtml, summaryText, textOf } from './docs.mjs';
import { hrefOf, kindLabelOf } from './model.mjs';

export const GLYPH = { constructor: 'C', property: 'P', field: 'P', attribute: 'P', method: 'M', classmethod: 'M', staticmethod: 'M', accessor: 'A', 'enum-member': 'E', key: 'K', 'call-signature': 'M', 'index-signature': 'P' };
const KIND_TOKEN = { class: 'class', dataclass: 'class', 'pydantic-model': 'class', exception: 'class', interface: 'interface', protocol: 'interface', 'typed-dict': 'interface', function: 'function', 'module-function': 'function', method: 'function', type: 'type', enum: 'enum', 'enum-member': 'enum', variable: 'constant', attribute: 'constant', namespace: 'constant', command: 'command', operation: 'function', schema: 'interface', tool: 'tool', property: 'property' };
export const kindToken = (k) => KIND_TOKEN[k] || 'constant';
export const kindBadge = (sym) => `<span class="ref-kind-badge" data-kind="${kindToken(sym.kind)}">${esc(kindLabelOf(sym))}</span>`;
export const glyph = (kind, title) => `<span class="ref-glyph" data-kind="${kindToken(kind === 'method' ? 'function' : kind === 'property' || kind === 'field' || kind === 'attribute' ? 'property' : kind)}" title="${esc(title || kind)}" aria-hidden="true">${GLYPH[kind] || (kind[0] || '?').toUpperCase()}</span>`;
const sr = (t) => `<span class="sr-only">${esc(t)}</span>`;

const codeBox = (inner, label = 'Copy') => `<div class="ref-code"><pre tabindex="0"><code>${inner}</code></pre><button type="button" class="ref-copy" data-copy aria-label="${esc(label)}">Copy</button></div>`;
const isPublic = (name) => !String(name).startsWith('_') || /^__\w+__$/.test(name);
const withoutDunder = (name) => name !== '__init__';

// ── Declarations ────────────────────────────────────────────────────────────
function tparamsText(tps) {
  if (!tps?.length) return { text: '', refs: [] };
  let text = '<';
  const refs = [];
  tps.forEach((t, i) => {
    if (i) text += ', ';
    text += t.name;
    if (t.type?.text && t.type.text !== t.default) { text += ' extends '; for (const r of t.type.refs || []) refs.push({ ...r, start: r.start + text.length, end: r.end + text.length }); text += t.type.text; }
    if (t.default) text += ` = ${t.default}`;
  });
  return { text: text + '>', refs };
}
function joinTypes(prefix, list) {
  let text = prefix;
  const refs = [];
  list.forEach((tt, i) => { if (i) text += ', '; for (const r of tt.refs || []) refs.push({ ...r, start: r.start + text.length, end: r.end + text.length }); text += tt.text; });
  return { text, refs };
}
function concat(...parts) {
  let text = '';
  const refs = [];
  for (const p of parts) { if (!p) continue; const t = typeof p === 'string' ? { text: p } : p; for (const r of t.refs || []) refs.push({ ...r, start: r.start + text.length, end: r.end + text.length }); text += t.text; }
  return { text, refs };
}
/** Union types over 80 characters: one member per line. */
export function wrapUnion(tt, width = 80) {
  const text = tt?.text || '';
  if (text.length <= width || text.includes('\n')) return tt;
  let depth = 0;
  const cuts = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ('([{<'.includes(c)) depth++;
    else if (')]}>'.includes(c) && !(c === '>' && text[i - 1] === '=')) depth--;
    else if (c === '|' && depth === 0 && text[i - 1] === ' ') cuts.push(i);
  }
  if (!cuts.length) return tt;
  let out = '';
  let last = 0;
  const shifts = [];
  for (const c of cuts) { out += text.slice(last, c - 1) + '\n  '; shifts.push([c - 1, 2]); last = c; }
  out += text.slice(last);
  const shift = (p) => shifts.reduce((d, [pos, delta]) => (pos < p ? d + delta : d), 0);
  return { text: out, refs: (tt.refs || []).map((r) => ({ ...r, start: r.start + shift(r.start), end: r.end + shift(r.end - 1) })) };
}

/** The declaration line of a class, interface, enum, type alias or constant (S7), as HTML, or ''. */
export function declarationHtml(s, model, language) {
  const py = language === 'python';
  const tp = tparamsText(s.typeParameters);
  const ext = s.extends?.length ? joinTypes(py ? '' : ' extends ', s.extends) : null;
  const imp = s.implements?.length ? joinTypes(' implements ', s.implements) : null;
  let tt = null;
  if (['class', 'dataclass', 'pydantic-model', 'exception'].includes(s.kind)) {
    tt = py ? concat(`class ${s.name}`, ext ? concat('(', ext, ')') : '') : concat(`class ${s.name}`, tp, ext, imp);
  } else if (['interface', 'protocol', 'typed-dict'].includes(s.kind)) {
    tt = py ? concat(`class ${s.name}`, ext ? concat('(', ext, ')') : s.kind === 'protocol' ? '(Protocol)' : '(TypedDict)') : concat(`interface ${s.name}`, tp, ext);
  } else if (s.kind === 'enum') {
    tt = py ? concat(`class ${s.name}`, ext ? concat('(', ext, ')') : '(Enum)') : { text: `enum ${s.name}` };
  } else if (s.kind === 'type' && s.type) {
    tt = concat(`type ${s.name}`, tp, ' = ', wrapUnion(s.type));
  } else if ((s.kind === 'variable' || s.kind === 'attribute') && s.type) {
    const literal = /^(["'`].*["'`]|-?\d[\d_.]*|true|false|null)$/.test(s.type.text.trim());
    const kw = py ? '' : kindLabelOf(s) === 'Constant' ? 'const ' : 'let ';
    tt = literal ? concat(`${kw}${s.name} = `, s.type) : concat(`${kw}${s.name}: `, wrapUnion(s.type));
  }
  if (!tt) return '';
  return codeBox(typeHtml(tt, model), 'Copy declaration');
}

// ── Tables ──────────────────────────────────────────────────────────────────
const defaultChip = (d) => (d === undefined || d === null || d === '' ? '' : `<span class="ref-default">Default: <code>${esc(d)}</code></span>`);
const NONE = '<span class="ref-muted">—</span>';
/** A description cell: the doc, else a muted dash (none when a default chip already fills the cell). */
const docCell = (doc, ctx, dflt) => { const h = docHtml(doc, ctx, 5); return h ? `<div class="ref-prose">${h}</div>` : dflt !== undefined && dflt !== null && dflt !== '' ? '' : NONE; };
const NAME_BREAK = 24; // table names this long or longer get break points at their seams
const req = '<span class="ref-req" title="required">*<span class="sr-only"> required</span></span>';
const table = (cls, label, head, rows) => `<div class="ref-table-wrap"><table class="ref-table ${cls}" aria-label="${esc(label)}"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

/**
 * Parameters (functions, methods, constructors): Name · Type · Description, with
 * required marks and default chips (2.11). A table where no parameter has a
 * description or a default drops the Description column instead of printing a
 * column of dashes (OmegaClient: 856 parameters, none documented).
 */
export function paramTable(params, model, ctx, label = 'Parameters') {
  const flat = [];
  const add = (p, depth, prefix = '') => { flat.push([p, depth, prefix]); if (depth < 2) for (const q of p.properties || []) add(q, depth + 1, `${prefix}${p.name}.`); };
  for (const p of params || []) add(p, 0);
  if (!flat.length) return '';
  const third = flat.some(([p]) => (p.default !== undefined && p.default !== null && p.default !== '') || docHtml(p.doc, ctx, 5));
  const rows = flat.map(([p, depth, prefix]) => {
    const star = /^\*/.test(p.name) ? '' : p.rest ? (p.kind === 'var-keyword' ? '**' : p.kind === 'var-positional' ? '*' : '...') : '';
    const required = !p.optional && (p.default === undefined || p.default === null) && !p.rest && !/^\*/.test(p.name);
    const chips = [p.kind === 'keyword-only' && 'keyword-only', p.kind === 'positional-only' && 'positional-only'].filter(Boolean).map((c) => `<span class="ref-chip">${c}</span>`).join('');
    return `<tr${depth ? ` data-depth="${depth}"` : ''}><td><code>${breakableIdent(`${star}${prefix}${p.name}`, NAME_BREAK)}</code>${required ? req : ''}${chips}</td><td>${typeHtml(p.type, model) || NONE}</td>${third ? `<td>${defaultChip(p.default)}${docCell(p.doc, ctx, p.default)}</td>` : ''}</tr>`;
  });
  return table('ref-params', label, third ? ['Name', 'Type', 'Description'] : ['Name', 'Type'], rows);
}
export function typeParamTable(tps, model) {
  if (!tps?.length) return '';
  const rows = tps.map((t) => `<tr><td><code>${esc(t.name)}</code></td><td>${t.type ? typeHtml(t.type, model) : NONE}</td><td>${t.default ? `<code>${esc(t.default)}</code>` : NONE}</td><td>${docCell(t.doc, {})}</td></tr>`);
  return table('ref-tparams', 'Type parameters', ['Name', 'Constraint', 'Default', 'Description'], rows);
}
export function returnsHtml(sig, model, ctx) {
  const r = sig.returns;
  if (!r) return '';
  const t = r.type?.text || '';
  if (!r.doc && (!t || t === 'void' || t === 'None' || t === 'Promise<void>')) return '';
  return `<div class="ref-returns"><code class="ref-type">${typeHtml(r.type, model)}</code>${r.doc ? `<div class="ref-prose">${docHtml(r.doc, ctx, 5)}</div>` : ''}</div>`;
}
export function throwsTable(sig, model, ctx) {
  if (!sig.throws?.length) return '';
  return table('ref-throws', 'Throws', ['Type', 'When'], sig.throws.map((t) => `<tr><td>${typeHtml(t.type, model) || NONE}</td><td>${docCell(t.doc, ctx)}</td></tr>`));
}

/** The contract of one signature: type parameters, parameters, returns, throws. `h` is the heading tag, `pre` the id prefix (none for nested). */
export function contractHtml(sig, model, ctx, { h = 'h2', pre = null, tool = false } = {}) {
  const id = (n) => (pre === null ? '' : ` id="${pre}${n}"`);
  let out = '';
  if (sig.typeParameters?.length) out += `<${h}${id('type-parameters')}>Type parameters</${h}>${typeParamTable(sig.typeParameters, model)}`;
  if (sig.parameters?.length) out += `<${h}${id('parameters')}>${tool ? 'Input' : 'Parameters'}</${h}>${paramTable(sig.parameters, model, ctx)}`;
  const ret = returnsHtml(sig, model, ctx);
  if (ret) out += `<${h}${id('returns')}>Returns</${h}>${ret}`;
  const thr = throwsTable(sig, model, ctx);
  if (thr) out += `<${h}${id('throws')}>${ctx.language === 'python' ? 'Raises' : 'Throws'}</${h}>${thr}`;
  return out;
}

const memberFlags = (m) => [m.static && 'static', m.readonly && 'readonly', m.optional && 'optional', m.visibility === 'protected' && 'protected', m.abstract && 'abstract', m.deprecated && 'deprecated'].filter(Boolean).map((f) => `<span class="ref-chip"${f === 'deprecated' ? ' data-tone="danger"' : ''}>${f}</span>`).join('');

/** Properties / attributes / TypedDict keys as one table (2.1, 2.2). `keys`: TypedDict mode with Required. */
export function propertiesTable(members, model, ctx, { keys = false, label = 'Properties' } = {}) {
  if (!members.length) return '';
  const typed = (m) => m.type?.text || '';
  const anyReq = keys && members.some((m) => /^Required\[/.test(typed(m)));
  const anyNot = keys && members.some((m) => /^NotRequired\[/.test(typed(m)));
  const rows = members.map((m) => {
    let required = false;
    if (keys) required = anyReq ? /^Required\[/.test(typed(m)) : anyNot ? !/^NotRequired\[/.test(typed(m)) : false;
    else required = m.kind === 'field' && !m.optional && (m.default === undefined || m.default === null);
    const optional = keys ? ((anyReq || anyNot) && !required) : false;
    return `<tr id="${esc(anchorOf(m))}"><td><code>${breakableIdent(m.name, NAME_BREAK)}</code>${required ? req : ''}${optional ? '<span class="ref-chip ref-chip--muted">optional</span>' : ''}${memberFlags(m)}</td><td>${typeHtml(m.type, model) || NONE}</td><td>${defaultChip(m.default)}${docCell(m.doc, ctx, m.default)}</td></tr>`;
  });
  return table('ref-props', label, ['Name', 'Type', 'Description'], rows);
}
export function enumTable(members, ctx) {
  if (!members.length) return '';
  return table('ref-enum', 'Members', ['Name', 'Value', 'Description'], members.map((m) => `<tr id="${esc(anchorOf(m))}"><td><code>${breakableIdent(m.name, NAME_BREAK)}</code></td><td>${m.default !== undefined && m.default !== null ? `<code>${esc(m.default)}</code>` : m.type?.text ? `<code>${esc(m.type.text)}</code>` : NONE}</td><td>${docCell(m.doc, ctx)}</td></tr>`));
}

/** One-line signature of a method for its card: '(a, b?) → R', in Python '(a, b=…, **kwargs) → R'. */
function shortSig(m, language) {
  const g = m.signatures?.[0];
  if (!g) return m.type?.text ? `: ${m.type.text}` : '';
  const py = language === 'python';
  const one = (p) => {
    const starred = /^\*/.test(p.name);
    if (py) return `${!starred && p.rest ? (p.kind === 'var-keyword' ? '**' : '*') : ''}${p.name}${!p.rest && !starred && (p.optional || p.default !== undefined) ? '=…' : ''}`;
    return `${p.rest ? '...' : ''}${p.name}${p.optional || p.default !== undefined ? '?' : ''}`;
  };
  const ps = (g.parameters || []).filter((p) => p.name !== 'self' && p.name !== 'cls').map(one).join(', ');
  const r = g.returns?.type?.text;
  return `(${ps})${r ? ` → ${r}` : ''}`;
}
/** Method index: one card per method, linking to its detail section. */
export function methodCards(members, ctx, idOf = anchorOf) {
  if (!members.length) return '';
  return `<ul class="ref-member-cards">${members.map((m) => {
    const sig = shortSig(m, ctx?.language);
    const sum = textOf(m.doc?.summary || m.doc?.markdown?.split('\n\n')[0] || '');
    return `<li><a class="ref-member-card" href="#${esc(idOf(m))}"><span class="ref-glyph" data-g="${GLYPH[m.kind] || 'M'}" aria-hidden="true">${GLYPH[m.kind] || 'M'}</span><span class="ref-mc-name"><code>${esc(m.name)}</code><span class="ref-mc-sig">${esc(sig)}</span></span>${m.static ? '<span class="ref-chip">static</span>' : ''}${sum ? `<span class="ref-mc-sum">${esc(sum)}</span>` : ''}</a></li>`;
  }).join('')}</ul>`;
}
/** Detail section of one method (Part 1: anchored on the class page). */
export function methodDetail(m, model, ctx, srcHtml = '') {
  const id = anchorOf(m);
  const sigs = m.signatures || [];
  let out = `<section class="ref-member" id="${esc(id)}"><h3><a href="#${esc(id)}">${esc(m.name)}</a>${memberFlags(m)}</h3>`;
  if (m.deprecated?.message) out += `<p class="ref-banner-inline">Deprecated. ${esc(m.deprecated.message)}</p>`;
  sigs.forEach((g, i) => {
    if (sigs.length > 1) out += `<p class="ref-sig-label">Overload ${i + 1} of ${sigs.length}</p>`;
    out += codeBox(signatureHtml(g, model), 'Copy signature');
    out += contractHtml(g, model, ctx, { h: 'h4', pre: null });
  });
  if (!sigs.length && m.type) out += `<p><span class="ref-type">${typeHtml(m.type, model)}</span></p>`;
  const body = docHtml(m.doc, ctx, 5);
  if (body) out += `<div class="ref-prose">${body}</div>`;
  return out + srcHtml + '</section>';
}

/** Inherited members, collapsed per base, as compact rows linking to the base's member. */
export function inheritedHtml(groups, model) {
  return groups.map((b) => {
    const href = hrefOf(model, b.from);
    const name = b.from.split('/').pop();
    const rows = b.members.filter((m) => isPublic(m.name)).map((m) => {
      const base = model.symbols.get(b.from);
      const shown = base?.members?.some((x) => (x.anchor || x.name) === (m.inheritedFrom.split('#')[1] || anchorOf(m)) && !x.inheritedFrom && x.visibility !== 'private');
      const link = href ? (shown ? hrefOf(model, m.inheritedFrom.includes('#') ? m.inheritedFrom : `${b.from}#${anchorOf(m)}`) : href) : null;
      const n = `<code>${esc(m.name)}</code>`;
      return `<li>${glyph(m.kind)}${link ? `<a href="${esc(link)}">${n}</a>` : n}<span class="ref-row-sum">${esc(textOf(m.doc?.summary || ''))}</span></li>`;
    });
    return `<details class="ref-inherited"><summary>Inherited from ${href ? `<a href="${esc(href)}"><code>${esc(name)}</code></a>` : `<code>${esc(name)}</code>`} <span class="ref-muted">(${rows.length})</span></summary><ul class="ref-rows">${rows.join('')}</ul></details>`;
  }).join('');
}

// ── Listings ────────────────────────────────────────────────────────────────
/** One compact row per symbol: glyph, mono name, plain summary. */
export function compactRows(list, model) {
  return `<ul class="ref-rows">${list.map((s) => {
    const title = s.kind === 'operation' ? restTitle(s, model) : s.name;
    return `<li>${glyph(s.kind, kindLabelOf(s))}${sr(kindLabelOf(s) + ' ')}<a href="${esc(hrefOf(model, s.id))}"><code>${esc(title)}</code></a><span class="ref-row-sum">${esc(summaryText(s.doc))}</span>${s.deprecated ? '<span class="ref-chip" data-tone="danger">deprecated</span>' : ''}</li>`;
  }).join('')}</ul>`;
}
/** Member-style cards for 'Start here' and 'Key symbols'. */
export function symbolCards(list, model) {
  return `<ul class="ref-sym-cards">${list.map((s) => `<li><a class="ref-sym-card" href="${esc(hrefOf(model, s.id))}">${kindBadge(s)}<code class="ref-sym-name">${esc(s.kind === 'operation' ? restTitle(s, model) : s.name)}</code><span class="ref-sym-sum">${esc(summaryText(s.doc))}</span></a></li>`).join('')}</ul>`;
}

// ── REST titles (2.8) ───────────────────────────────────────────────────────
const titleCache = new WeakMap();
/** Display title of an endpoint: its summary when short and unique in its tag, else 'METHOD /path'. */
export function restTitle(s, model) {
  if (s.kind !== 'operation' || !s.rest) return s.name;
  let byTag = titleCache.get(model);
  if (!byTag) {
    byTag = new Map();
    const counts = new Map();
    const clean = (x) => textOf(x?.doc?.summary || '').replace(/\.$/, '');
    for (const o of model.symbols.values()) if (o.kind === 'operation') { const k = `${o.module}|${clean(o).toLowerCase()}`; counts.set(k, (counts.get(k) || 0) + 1); }
    for (const o of model.symbols.values()) if (o.kind === 'operation') {
      const t = clean(o);
      const ok = t && t.length <= 60 && counts.get(`${o.module}|${t.toLowerCase()}`) === 1;
      byTag.set(o.id, ok ? t : `${o.rest.method.toUpperCase()} ${o.rest.path}`);
    }
    titleCache.set(model, byTag);
  }
  return byTag.get(s.id) || s.name;
}

export { esc, highlight, inlineHtml, isPublic, withoutDunder, codeBox };
