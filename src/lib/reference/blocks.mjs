/**
 * HTML for the contract blocks of a symbol page (spec sections 2.1-2.11):
 * declarations, parameter / property / key / enum tables, returns, throws,
 * member cards and their detail sections, inherited members, compact rows.
 * Strings, not components: a 22k-page build pays no per-row component cost.
 * Every value is escaped here; doc bodies come from docs.mjs.
 */
import { anchorOf, breakableIdent, esc, highlight, signatureHtml, typeHtml } from './render.mjs';
import { docHtml, inlineHtml, summaryText, symbolIdByName, textOf } from './docs.mjs';
import { hrefOf, kindLabelOf } from './model.mjs';
import { tagTitle } from './tags.mjs';

export const GLYPH = { constructor: 'C', property: 'P', field: 'P', attribute: 'P', method: 'M', classmethod: 'M', staticmethod: 'M', accessor: 'A', 'enum-member': 'E', key: 'K', 'call-signature': 'M', 'index-signature': 'P' };
const KIND_TOKEN = { class: 'class', dataclass: 'class', 'pydantic-model': 'class', exception: 'class', interface: 'interface', protocol: 'interface', 'typed-dict': 'interface', function: 'function', 'module-function': 'function', method: 'function', type: 'type', enum: 'enum', 'enum-member': 'enum', variable: 'constant', attribute: 'constant', namespace: 'constant', command: 'command', operation: 'function', schema: 'interface', tool: 'tool', property: 'property' };
export const kindToken = (k) => KIND_TOKEN[k] || 'constant';
export const kindBadge = (sym) => `<span class="ref-kind-badge" data-kind="${kindToken(sym.kind)}">${esc(kindLabelOf(sym))}</span>`;
export const glyph = (kind, title) => `<span class="ref-glyph" data-kind="${kindToken(kind === 'method' ? 'function' : kind === 'property' || kind === 'field' || kind === 'attribute' ? 'property' : kind)}" title="${esc(title || kind)}" aria-hidden="true">${GLYPH[kind] || (kind[0] || '?').toUpperCase()}</span>`;
const sr = (t) => `<span class="sr-only">${esc(t)}</span>`;

/** A code card. `copy: false` for text that is not valid code (a truncated value or type): no Copy button. */
const codeBox = (inner, label = 'Copy', { copy = true, note = '' } = {}) => `<div class="ref-code${copy ? '' : ' is-partial'}"><pre tabindex="0"><code>${inner}</code></pre>${copy ? `<button type="button" class="ref-copy" data-copy aria-label="${esc(label)}">Copy</button>` : ''}</div>${note ? `<p class="ref-note">${esc(note)}</p>` : ''}`;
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

// A Python expression that is a value, not a type annotation: a literal, a call, a container, an operation.
const PY_VALUE = /^(?:["'`]|-?\d|[([{]|True$|False$|None$|lambda\b)|^[\w.]+\(|\s[-+*/%]\s/;
/**
 * Type and value of a constant or attribute: { type, value, truncated }. Python shards from an older
 * extractor put an unannotated value where the type belongs (`T: TypeVar('T')`): read it as the value.
 */
export function constantParts(s, language) {
  let type = s.type?.text ? s.type : null;
  let value = s.value?.text ? s.value : null;
  if (!value && type && language === 'python' && PY_VALUE.test(type.text.trim())) { value = type; type = null; }
  return { type, value, truncated: /…$/.test(value?.text || '') || /…$/.test(type?.text || '') };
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
  } else if ((s.kind === 'variable' || s.kind === 'attribute') && (s.type || s.value)) {
    const { type, value } = constantParts(s, language);
    const kw = py ? '' : kindLabelOf(s) === 'Constant' ? 'const ' : 'let ';
    if (!py && type && !value && /^(["'`].*["'`]|-?\d[\d_.]*|true|false|null)$/.test(type.text.trim())) tt = concat(`${kw}${s.name} = `, type);
    else {
      // NAME: T = value, NAME = value or NAME: T. A value cut at 200 characters prints as '…'.
      const v = value && (/…$/.test(value.text) ? { text: '…' } : value);
      tt = concat(`${kw}${s.name}`, type ? concat(': ', wrapUnion(type)) : '', v ? concat(' = ', v) : '');
    }
  }
  if (!tt) return '';
  // A declaration that was cut (a long type or value ends in '…') is not valid code: no Copy button.
  const partial = /…/.test(tt.text);
  return codeBox(typeHtml(tt, model), 'Copy declaration', partial ? { copy: false, note: /…$/.test(s.value?.text || '') || (s.kind === 'attribute' && !s.value && constantParts(s, language).value) ? 'Value truncated; the source has the full value.' : 'Type truncated; the source has the full declaration.' } : {});
}

// ── Tables ──────────────────────────────────────────────────────────────────
// A dataclass default written as a factory reads as the value it makes: field(default_factory=list) is [] (plan SP2-3).
const FACTORY = { list: '[]', dict: '{}', set: 'set()', tuple: '()' };
const defaultText = (d) => String(d).replace(/^(?:dataclasses\.)?field\(\s*default_factory\s*=\s*(list|dict|set|tuple)\s*\)$/, (_, f) => FACTORY[f]);
const defaultChip = (d) => (d === undefined || d === null || d === '' ? '' : `<span class="ref-default">Default: <code>${esc(defaultText(d))}</code></span>`);
/** A description cell: the doc, else nothing (an empty cell, never a placeholder dash). */
const docCell = (doc, ctx) => { const h = docHtml(doc, ctx, 5); return h ? `<div class="ref-prose">${h}</div>` : ''; };
const NAME_BREAK = 24; // table names this long or longer get break points at their seams
const req = '<span class="ref-req" title="required">*<span class="sr-only"> required</span></span>';
/**
 * A reference table from rows of cells ({ attrs, cells }). An undocumented cell is left empty
 * rather than filled with a dash, and a column that is empty in every row (no description,
 * no default, no constraint anywhere) is dropped with its heading, so a type with no prose
 * reads as a plain list of names and types. Columns in `keep` (the name) always stay.
 */
export function cellTable(cls, label, head, rows, { keep = [0] } = {}) {
  if (!rows.length) return '';
  const cols = head.map((_, i) => keep.includes(i) || rows.some((r) => String(r.cells[i] ?? '').trim() !== ''));
  const pick = (list) => list.filter((_, i) => cols[i]);
  const tr = (r) => `<tr${r.attrs || ''}>${pick(r.cells).map((c) => `<td>${c ?? ''}</td>`).join('')}</tr>`;
  return `<div class="ref-table-wrap"><table class="ref-table ${cls}" aria-label="${esc(label)}"><thead><tr>${pick(head).map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(tr).join('')}</tbody></table></div>`;
}

/**
 * Parameters (functions, methods, constructors): Name · Type · Description, with
 * required marks and default chips (2.11). A table where no parameter has a
 * description or a default drops the Description column instead of printing a
 * column of empty cells (OmegaClient: 856 parameters, none documented).
 */
export function paramTable(params, model, ctx, label = 'Parameters') {
  const flat = [];
  const add = (p, depth, prefix = '') => { flat.push([p, depth, prefix]); if (depth < 2) for (const q of p.properties || []) add(q, depth + 1, `${prefix}${p.name}.`); };
  for (const p of params || []) add(p, 0);
  if (!flat.length) return '';
  const rows = flat.map(([p, depth, prefix]) => {
    const star = /^\*/.test(p.name) ? '' : p.rest ? (ctx?.language === 'python' ? '*' : '...') : '';
    const required = !p.optional && (p.default === undefined || p.default === null) && !p.rest && !/^\*/.test(p.name);
    const chips = [p.kind === 'keyword-only' && 'keyword-only', p.kind === 'positional-only' && 'positional-only'].filter(Boolean).map((c) => `<span class="ref-chip">${c}</span>`).join('');
    return { attrs: depth ? ` data-depth="${depth}"` : '', cells: [`<code>${breakableIdent(`${star}${prefix}${p.name}`, NAME_BREAK)}</code>${required ? req : ''}${chips}`, typeHtml(p.type, model) || '', `${defaultChip(p.default)}${docCell(p.doc, ctx)}`] };
  });
  return cellTable('ref-params', label, ['Name', 'Type', 'Description'], rows);
}
export function typeParamTable(tps, model) {
  if (!tps?.length) return '';
  const rows = tps.map((t) => ({ cells: [`<code>${esc(t.name)}</code>`, t.type ? typeHtml(t.type, model) : '', t.default ? `<code>${esc(t.default)}</code>` : '', docCell(t.doc, {})] }));
  return cellTable('ref-tparams', 'Type parameters', ['Name', 'Constraint', 'Default', 'Description'], rows);
}
export function returnsHtml(sig, model, ctx) {
  const r = sig.returns;
  if (!r) return '';
  const t = r.type?.text || '';
  if (!r.doc && (!t || t === 'void' || t === 'None' || t === 'Promise<void>')) return '';
  return `<div class="ref-returns"><code class="ref-type">${typeHtml(r.type, model)}</code>${r.doc ? `<div class="ref-prose">${docHtml(r.doc, ctx, 5)}</div>` : ''}</div>`;
}
// "Error when x is empty.", "{TypeError} if ...", "Error - When ...": the error name belongs in the Type column.
const THROW_NAME = /^\{?((?:[A-Z]\w*)?(?:Error|Exception))\}?(\s*[-–—:]\s+|\s+)/;
const THROW_WHEN = /^(when|if|unless|on|for|while|after|before|because|during|in|once)\b/i;
/** Throws entries with the error name moved out of the text into the type when the extractor left the type empty. */
export function throwsRows(sig, model, pkgId) {
  return (sig.throws || []).map((t) => {
    if (t.type?.text) return t;
    const md = t.doc?.markdown || t.doc?.summary || '';
    const m = md.match(THROW_NAME);
    if (!m) return t;
    const rest = md.slice(m[0].length);
    if (!/[-–—:]/.test(m[2]) && !THROW_WHEN.test(rest)) return t;
    const target = model && pkgId ? symbolIdByName(model, pkgId, m[1]) : null;
    const text = rest.charAt(0).toUpperCase() + rest.slice(1);
    return { type: { text: m[1], ...(target ? { refs: [{ start: 0, end: m[1].length, target }] } : {}) }, doc: text ? { ...t.doc, summary: text.split('\n')[0], markdown: text } : undefined };
  });
}
export function throwsTable(sig, model, ctx) {
  if (!sig.throws?.length) return '';
  return cellTable('ref-throws', 'Throws', ['Type', 'When'], throwsRows(sig, model, ctx?.pkgId).map((t) => ({ cells: [typeHtml(t.type, model) || '', docCell(t.doc, ctx)] })), { keep: [] });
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
    return { attrs: ` id="${esc(anchorOf(m))}"`, cells: [`<code>${breakableIdent(m.name, NAME_BREAK)}</code>${required ? req : ''}${optional ? '<span class="ref-chip ref-chip--muted">optional</span>' : ''}${memberFlags(m)}`, typeHtml(m.type, model) || '', `${defaultChip(m.default)}${docCell(m.doc, ctx)}`] };
  });
  return cellTable('ref-props', label, ['Name', 'Type', 'Description'], rows);
}
export function enumTable(members, ctx) {
  if (!members.length) return '';
  return cellTable('ref-enum', 'Members', ['Name', 'Value', 'Description'], members.map((m) => ({ attrs: ` id="${esc(anchorOf(m))}"`, cells: [`<code>${breakableIdent(m.name, NAME_BREAK)}</code>`, m.default !== undefined && m.default !== null ? `<code>${esc(m.default)}</code>` : m.type?.text ? `<code>${esc(m.type.text)}</code>` : '', docCell(m.doc, ctx)] })));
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
    return `<li><a class="ref-member-card" href="#${esc(idOf(m))}"><span class="ref-glyph" data-g="${GLYPH[m.kind] || 'M'}" aria-hidden="true">${GLYPH[m.kind] || 'M'}</span><span class="ref-mc-name"><code>${breakableIdent(m.name, NAME_BREAK)}</code><span class="ref-mc-sig">${esc(sig)}</span></span>${m.static ? '<span class="ref-chip">static</span>' : ''}${sum ? `<span class="ref-mc-sum">${esc(sum)}</span>` : ''}</a></li>`;
  }).join('')}</ul>`;
}
/**
 * Detail section of one method (Part 1: anchored on the class page). `collapsed` (classes with more than
 * 40 methods, plan D7): the heading and the one-line signature stay visible, the contract and the
 * description fold into a disclosure, so OmegaClient is not 120 screens long.
 */
export function methodDetail(m, model, ctx, srcHtml = '', { collapsed = false } = {}) {
  const id = anchorOf(m);
  const sigs = m.signatures || [];
  let head = `<h3><a href="#${esc(id)}">${esc(m.name)}</a>${memberFlags(m)}</h3>`;
  let out = '';
  if (m.deprecated?.message) out += `<p class="ref-banner-inline">Deprecated. ${esc(m.deprecated.message)}</p>`;
  // The description follows the (first) signature and comes before Parameters and Returns, so it never reads as Returns text.
  const body = docHtml(m.doc, ctx, 5);
  const bodyHtml = body ? `<div class="ref-prose">${body}</div>` : '';
  sigs.forEach((g, i) => {
    if (sigs.length > 1) out += `<p class="ref-sig-label">Overload ${i + 1} of ${sigs.length}</p>`;
    out += codeBox(signatureHtml(g, model), 'Copy signature');
    if (i === 0) out += bodyHtml;
    out += contractHtml(g, model, ctx, { h: 'h4', pre: null });
  });
  if (!sigs.length) out += `${m.type ? `<p><span class="ref-type">${typeHtml(m.type, model)}</span></p>` : ''}${bodyHtml}`;
  out += srcHtml;
  if (collapsed) {
    const sum = textOf(m.doc?.summary || '');
    const line = `<code class="ref-fold-sig">${esc(m.name)}${esc(shortSig(m, ctx?.language))}</code>${sum ? `<span class="ref-fold-sum">${esc(sum)}</span>` : ''}`;
    return `<section class="ref-member is-folded" id="${esc(id)}">${head}<details class="ref-member-fold"><summary>${line}</summary>${out}</details></section>`;
  }
  return `<section class="ref-member" id="${esc(id)}">${head}${out}</section>`;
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
/**
 * Where a symbol lives, for a row with no summary: 'Interface in @omega/core/framework' (spec S P2-20).
 * An endpoint names its area ('Endpoint in Model hub'), never its own 'METHOD /path' (recheck R1-5).
 */
export function whereText(s, model) {
  const m = model.modules.get(s.module);
  const e = m && model.packages.get(m.pkgId);
  const where = m && !m.root ? (e?.pkg.language === 'rest' || e?.pkg.language === 'mcp' ? tagTitle(m.mod.slug) : m.mod.importPath || m.mod.slug) : e?.pkg.name || '';
  return `${kindLabelOf(s)}${where ? ` in ${where}` : ''}`;
}
/** A summary as a sentence for a card or row: a final period when the source left it out. */
export const asSentence = (t) => (t && /[\p{L}\p{N}`'")\]]$/u.test(t) ? `${t}.` : t);
/** A symbol's card and row summary: for an endpoint, without the 'METHOD /path' its summary may start with. */
export function cardText(s) {
  const t = summaryText(s.doc);
  if (s.kind !== 'operation') return t;
  const r = t.replace(LEAD_PATH, '').trim();
  return r.charAt(0).toUpperCase() + r.slice(1);
}
// Words a summary cannot end on (an extractor cut it: 'Types for'); 'turns on' and 'runs in' are whole.
const DANGLING = /\b(?:for|of|the|a|an|and|or|via|into)$/i;
/** True when a card can stand on the symbol's summary: three words or more, not stopping mid-phrase ('Types for'). */
export function cardWorthy(s) {
  const t = cardText(s).replace(/[.!?:…]+$/, '').trim();
  return t.split(/\s+/).filter(Boolean).length >= 3 && !DANGLING.test(t);
}
const rowSum = (s, model, cls) => {
  // An endpoint titled from its summary shows its method and path under the title, not the summary again;
  // one titled by its path shows the summary, else its area (recheck R1-5).
  if (s.kind === 'operation' && s.rest) {
    const path = `${s.rest.method.toUpperCase()} ${s.rest.path}`;
    if (restTitle(s, model) !== path) return `<span class="${cls} is-path"><code>${esc(path)}</code></span>`;
  }
  const t = cardText(s);
  return t ? `<span class="${cls}">${esc(asSentence(t))}</span>` : `<span class="${cls} is-empty">${esc(whereText(s, model))}</span>`;
};
/** An endpoint titled by a sentence ('Retrieve a trace by its ID') reads as prose, not code. */
const proseTitle = (s, model) => s.kind === 'operation' && s.rest && restTitle(s, model) !== `${s.rest.method.toUpperCase()} ${s.rest.path}`;
/** One compact row per symbol: glyph, mono name, plain summary. */
export function compactRows(list, model) {
  return `<ul class="ref-rows">${list.map((s) => {
    const title = s.kind === 'operation' ? restTitle(s, model) : s.name;
    const name = proseTitle(s, model) ? `<span class="ref-op-title">${esc(title)}</span>` : `<code>${esc(title)}</code>`;
    return `<li>${glyph(s.kind, kindLabelOf(s))}${sr(kindLabelOf(s) + ' ')}<a href="${esc(hrefOf(model, s.id))}">${name}</a>${rowSum(s, model, 'ref-row-sum')}${s.deprecated ? '<span class="ref-chip" data-tone="danger">deprecated</span>' : ''}</li>`;
  }).join('')}</ul>`;
}
/** Member-style cards for 'Start here' and 'Key symbols'. */
export function symbolCards(list, model) {
  return `<ul class="ref-sym-cards">${list.map((s) => `<li><a class="ref-sym-card" href="${esc(hrefOf(model, s.id))}">${kindBadge(s)}<code class="ref-sym-name${proseTitle(s, model) ? ' is-prose' : ''}">${esc(s.kind === 'operation' ? restTitle(s, model) : s.name)}</code>${rowSum(s, model, 'ref-sym-sum')}</a></li>`).join('')}</ul>`;
}

// ── REST titles (2.8) ───────────────────────────────────────────────────────
const titleCache = new WeakMap();
// Longer titles lose their parentheticals, or become their clause before ':' or a dash, or the path: a title is never cut mid-sentence (recheck R1-6).
const TITLE_MAX = 100;
// 'Complete AWS Marketplace customer signup This endpoint is called after ...': a heading and a sentence run together.
const RUN_ON = /\s+(?=(?:This|The|It)\s+(?:endpoint|API|view|viewset|method|function|route|call)\b)/;
// 'Get error analysis for a specific trace GET /api/trace-error-analysis/<trace_id>/': the endpoint bar shows the method and path.
export const TAIL_PATH = /\s+(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\/\S*.*$/;
// 'Get paginated list of call executions Query Parameters: - search: ...': a parameter list run into the sentence.
const TAIL_PARAMS = /\s+(?:Query|Path|Request|Body)\s+(?:[Pp]arameters|[Pp]arams|[Bb]ody)\s*:.*$/;
const GENERIC_TITLE = /^(request(?: body)?|response(?: body)?|returns?|examples?|parameters|params|body|query(?: params| parameters)?|notes?|usage)$/i;
export const LEAD_PATH = /^(?:(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)(?:\s*\/\s*(?:GET|POST|PUT|PATCH|DELETE))*\s+)?\/[^\s]*\s*(?:[-–—:]\s*)?/i;
const ACTION_SEGMENTS = new Set(['list', 'create', 'update', 'delete', 'detail', 'details', 'get', 'set', 'setup', 'confirm', 'options', 'verify', 'regenerate', 'status', 'retry', 'run', 'start', 'stop', 'bulk']);
const words = (t) => new Set(String(t).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).flatMap((w) => [w, w.replace(/s$/, '')]));
/**
 * An endpoint's title from its summary (spec 2.8, plan SP1-15): the first sentence, without a leading
 * 'METHOD /path' (65 summaries start with it), cut to the clause before ':' or at a word within 60
 * characters, and prefixed with its area when it names nothing of the path ('2FA: Get remaining count').
 * '' when there is no usable summary.
 */
export function restTitleText(o) {
  let t = summaryText(o.doc).replace(LEAD_PATH, '').trim().replace(TAIL_PATH, '').replace(TAIL_PARAMS, '').trim();
  const runOn = t.split(RUN_ON);
  if (runOn.length > 1 && runOn[0].length >= 8) t = runOn[0].trim();
  // "Edit scenario Updates scenario name, ..." (a heading and a sentence run together): keep the heading.
  const run = t.match(/^([A-Z][a-z]+(?: [a-z][\w-]*){1,4}) (?=(?:[A-Z][a-z]+-)?[A-Z]?[a-z]+s\b [a-z])/);
  if (run && /^[A-Z][a-z]+(?:-[a-z]+)?s$/.test(t.slice(run[0].length).split(' ')[0])) t = run[1];
  t = t.replace(/\.$/, '').trim();
  // A summary that only opens a list ("Supports two modes: 1") or is a section label ("Request body") names nothing.
  if (!t || /:\s*(?:\d+|[a-z])?$/i.test(t) || GENERIC_TITLE.test(t.split(/:\s/)[0])) return '';
  // A long 'Heading: explanation' is titled by its heading.
  const head = t.split(/:\s|\s[—–-]\s/)[0].trim();
  if (t.length > 60 && head !== t && head.length >= 8 && !GENERIC_TITLE.test(head)) t = head;
  if (t.length > TITLE_MAX) {
    // Without its parentheticals, else its clause before ';', else no title (the page uses the path).
    const bare = t.replace(/\s*\([^()]*\)/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
    const clause = bare.split(/;\s/)[0].trim();
    if (bare.length <= TITLE_MAX) t = bare;
    else if (clause.length >= 8 && clause.length <= TITLE_MAX && !GENERIC_TITLE.test(clause)) t = clause;
    else return '';
  }
  t = t.charAt(0).toUpperCase() + t.slice(1);
  // The resource the path names after the tag ('/accounts/2fa/recovery-codes/' -> 2fa, recovery-codes).
  const segs = o.rest.path.split('/').filter((x) => x && !/^[{<:]/.test(x)).slice(1).filter((x) => !ACTION_SEGMENTS.has(x));
  if (segs.length) {
    const have = words(t);
    const named = segs.some((seg) => seg.split(/[-_]/).some((w) => w.length > 1 && have.has(w.toLowerCase())));
    if (!named && t.split(' ').length <= 5) t = `${tagTitle(segs[0], { names: false })}: ${t}`;
  }
  return t;
}
/** Display title of an endpoint: restTitleText when it is unique in its tag, else 'METHOD /path'. */
export function restTitle(s, model) {
  if (s.kind !== 'operation' || !s.rest) return s.name;
  let byTag = titleCache.get(model);
  if (!byTag) {
    byTag = new Map();
    const counts = new Map();
    const titles = new Map();
    for (const o of model.symbols.values()) if (o.kind === 'operation' && o.rest) { const t = restTitleText(o); titles.set(o.id, t); const k = `${o.module}|${t.toLowerCase()}`; counts.set(k, (counts.get(k) || 0) + 1); }
    for (const [id, t] of titles) {
      const o = model.symbols.get(id);
      byTag.set(id, t && counts.get(`${o.module}|${t.toLowerCase()}`) === 1 ? t : `${o.rest.method.toUpperCase()} ${o.rest.path}`);
    }
    titleCache.set(model, byTag);
  }
  return byTag.get(s.id) || s.name;
}

export { esc, highlight, inlineHtml, isPublic, withoutDunder, codeBox };
