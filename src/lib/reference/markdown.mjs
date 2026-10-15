/**
 * Machine-readable reference (spec 1.3 rule 5, beats B2/B3): every page also
 * answers at '<route>.md' with the full contract (parameters, returns, members)
 * and resolved, absolute links; '/reference/llms.txt' indexes the packages and
 * '<package>/llms.txt' lists every symbol's twin with a plain summary, by topic.
 * A v1 '.md' address answers with a stub whose first line names the new twin.
 */
import { BASE, LANG_LABEL, hrefOf, sectionsOf } from './model.mjs';
import { viewFor } from './page.mjs';
import { cliLede, mdForTwin, summaryText, textOf } from './docs.mjs';
import { readmeOf } from './publish.mjs';
import { constantParts, restTitle, throwsRows } from './blocks.mjs';
import { bodySchemaOf, restExample } from './rest-body.mjs';

export const SITE = 'https://docs.futureagi.com';
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
const link = (r) => `${SITE}${r}`;
const mdUrl = (h) => { const [p, a] = h.split('#'); return `${link(p)}.md${a ? '#' + a : ''}`; };
/** Code in twins: JSDoc '{@link X}' inside a printed type reads as 'X'. */
const plainCode = (t) => String(t || '').replace(/\{@link(?:code|plain)?\s+([^}|\s]+)(?:\s*\|\s*([^}]+)|\s+([^}]+))?\}/g, (_, x, a, b) => (a || b || x).trim());
const fence = (lang) => (lang === 'python' ? 'python' : lang === 'typescript' ? 'ts' : lang === 'cli' ? 'sh' : '');

/** A Markdown table that leaves out every column empty in all rows (the first column always stays), as the HTML pages do. */
function mdTable(head, rows) {
  const keep = head.map((_, i) => i === 0 || rows.some((r) => String(r[i] ?? '').trim() !== ''));
  const pick = (list) => list.filter((_, i) => keep[i]);
  return [`| ${pick(head).join(' | ')} |`, `|${pick(head).map(() => '---').join('|')}|`, ...rows.map((r) => `| ${pick(r).join(' | ')} |`)].join('\n');
}

function paramTable(params, ctx) {
  if (!params?.length) return '';
  const rows = [];
  const add = (p, prefix = '') => {
    const required = !p.optional && (p.default === undefined || p.default === null) && !p.rest;
    rows.push([`\`${prefix}${p.name}\``, p.type?.text ? '`' + cell(plainCode(p.type.text)) + '`' : '', required ? 'yes' : 'no', p.default ? '`' + cell(p.default) + '`' : '', cell(textOf(mdForTwin(p.doc?.markdown || p.doc?.summary || '', ctx)))]);
    for (const q of p.properties || []) add(q, `${prefix}${p.name}.`);
  };
  for (const p of params) add(p);
  return mdTable(['Name', 'Type', 'Required', 'Default', 'Description'], rows);
}
function sigMd(out, g, lang, ctx) {
  const throws = throwsRows(g, ctx.model, ctx.pkgId);
  out.push('```' + fence(lang), plainCode(g.text.text), '```', '');
  if (g.parameters?.length) out.push('**Parameters**', '', paramTable(g.parameters, ctx), '');
  if (g.returns?.type || g.returns?.doc) out.push(`**Returns** ${g.returns.type ? '`' + plainCode(g.returns.type.text) + '`' : ''} ${mdForTwin(g.returns.doc?.markdown || '', ctx)}`.trim(), '');
  if (throws.length) out.push(`**${lang === 'python' ? 'Raises' : 'Throws'}**`, '', ...throws.map((t) => `- ${t.type?.text ? `\`${t.type.text}\` ` : ''}${textOf(t.doc?.summary || t.doc?.markdown || '')}`), '');
}

function symbolMd(model, v, out) {
  const { sym: s, pkg } = v;
  const ctx = { model, pkgId: pkg.id, links: s.doc?.links };
  out.push(`> ${v.kindLabel} in \`${pkg.name}\` (${LANG_LABEL[pkg.language]})${v.version ? ' · ' + v.version : ''}`, '');
  out.push(`Page: ${link(v.route)}`, '');
  if (s.deprecated) out.push(`**Deprecated.** ${s.deprecated.message || ''}`, '');
  if (s.doc?.markdown || s.doc?.summary) out.push(mdForTwin(s.doc.markdown || s.doc.summary, ctx), '');
  if (v.imports.length) out.push('## Import', '', '```' + fence(pkg.language), ...v.imports, '```', '');
  if (s.rest) {
    const r = s.rest;
    out.push('## Request', '', `\`${r.method.toUpperCase()} ${(model.config.apiBaseUrl || '')}${r.path}\``, '');
    const params = (r.parameters || []).map((p) => ({ ...p, name: `${p.name} (${p.in})`, optional: !p.required }));
    if (params.length) out.push(paramTable(params, ctx), '');
    if (r.requestBody) {
      out.push(`Body (${r.requestBody.contentType || 'application/json'}): \`${r.requestBody.schema?.text || ''}\``, '');
      const body = bodySchemaOf(model, r);
      const sent = (body?.fields || []).filter((f) => !f.readonly); // read-only fields stay on the schema's twin
      if (sent.length) out.push(paramTable(sent, ctx), '');
    }
    out.push('## Responses', '', ...(r.responses || []).map((x) => `- \`${x.status}\` ${x.description || ''}${x.schema ? ' — `' + x.schema.text + '`' : ''}`), '');
    const ex = restExample(model, s);
    out.push('## Example', '', '```' + ex.lang, ex.code, '```', '');
  }
  if (s.schema) out.push(s.kind === 'tool' ? '## Input' : '## Fields', '', '```json', JSON.stringify(s.schema, null, 2), '```', '');
  if (s.tool?.operation) out.push(`Backed by: [${restTitle(model.symbols.get(s.tool.operation) || s, model)}](${mdUrl(hrefOf(model, s.tool.operation) || '')})`, '');
  if (!['operation', 'tool'].includes(s.kind)) {
    const decl = [s.extends?.length && `extends ${s.extends.map((x) => x.text).join(', ')}`, s.implements?.length && `implements ${s.implements.map((x) => x.text).join(', ')}`].filter(Boolean).join(' ');
    if (decl) out.push(`Declaration: \`${s.name}${s.typeParameters?.length ? `<${s.typeParameters.map((t) => t.name).join(', ')}>` : ''} ${decl}\``, '');
    if (s.typeParameters?.length) out.push('## Type parameters', '', paramTable(s.typeParameters.map((t) => ({ ...t, optional: true })), ctx), '');
    for (const g of s.signatures || []) { out.push('## Signature', ''); sigMd(out, g, pkg.language, ctx); }
    if ((s.type || s.value) && !s.signatures?.length) {
      // A constant: its type and its value, never the value printed as a type (plan SP0-3).
      const { type, value } = constantParts(s, pkg.language);
      if (type) out.push('## Type', '', '```' + fence(pkg.language), plainCode(type.text), '```', '');
      if (value) out.push('## Value', '', /…$/.test(value.text) ? 'Truncated; see the source.' : '```' + fence(pkg.language) + '\n' + value.text + '\n```', '');
    }
  }
  const groups = [['Properties', v.sym.members?.filter((m) => ['property', 'field', 'attribute', 'accessor'].includes(m.kind) && !m.inheritedFrom && !m.name.startsWith('_'))], ['Members', v.sym.members?.filter((m) => m.kind === 'enum-member')]];
  for (const [h, list] of groups) {
    if (!list?.length) continue;
    out.push(`## ${h}`, '', mdTable(['Name', 'Type', 'Default', 'Description'], list.map((m) => [`\`${m.name}\``, m.type?.text ? '`' + cell(plainCode(m.type.text)) + '`' : '', m.default ? '`' + cell(m.default) + '`' : '', cell(textOf(m.doc?.summary || m.doc?.markdown || ''))])), '');
  }
  const methods = (s.members || []).filter((m) => ['method', 'classmethod', 'staticmethod', 'constructor'].includes(m.kind) && !m.inheritedFrom && !m.name.startsWith('_'));
  if (methods.length) {
    out.push('## Methods', '');
    for (const m of methods) {
      out.push(`### \`${m.name}\``, '');
      if (m.doc?.markdown) out.push(mdForTwin(m.doc.markdown, ctx), '');
      for (const g of m.signatures || []) sigMd(out, g, pkg.language, ctx);
    }
  }
  const learn = v.learn;
  if (learn.entries.length) out.push('## Learn', '', ...learn.entries.slice(0, 10).map((e) => `- [${e.title}](${link(e.url)})${e.tested ? ' (tested in CI)' : ''}`), '');
  else if (learn.fallback) out.push('## Learn', '', `- Guide: [${learn.fallback.title}](${link(learn.fallback.url)})`, '');
  if (v.also.length) out.push('## Also available as', '', ...v.also.map((x) => `- ${x.label}: [${x.name}](${mdUrl(x.href)})`), '');
  if (s.source?.path) out.push(`Source: ${s.source.path}${s.source.line ? `:${s.source.line}` : ''} at ${(v.commit || '').slice(0, 7)}`, '');
}

const listMd = (model, list) => list.map((s) => `- [${s.kind === 'operation' ? restTitle(s, model) : s.name}](${mdUrl(hrefOf(model, s.id))})${summaryText(s.doc) ? `: ${summaryText(s.doc)}` : ''}`);

export function markdownFor(model, route) {
  const v = viewFor(model, route);
  if (!v) return null;
  const out = [`# ${v.heading}`, ''];
  if (v.type === 'symbol') symbolMd(model, v, out);
  else {
    if (v.description) out.push(`> ${v.description}`, '');
    out.push(`Page: ${link(route)}`, '');
    if (v.type === 'home') for (const p of v.products) { out.push(`## ${p.label}`, ''); for (const c of p.cards) out.push(`- [${c.label}](${link(c.href.split('#')[0])}.md): ${c.names.join(', ')} ${c.note}`); out.push(''); }
    if (v.type === 'language') {
      if (v.single) out.push(`- [${v.single.pkg.name}](${link(v.single.route)}.md): ${textOf(v.single.summary)}`, '', ...v.areas.map((a) => `- [${a.title}](${link(a.href)}.md) (${a.count})${a.summary ? `: ${a.summary}` : ''}`), '');
      if (v.cli) for (const c of v.cli.categories) out.push(`## omega: ${c.name}`, '', ...c.commands.map((x) => `- [${x.name}](${mdUrl(x.href)})${x.summary ? `: ${x.summary}` : ''}`), '');
      for (const p of v.products) { out.push(`## ${p.label}`, ''); for (const g of p.groups) for (const e of g.packages) out.push(`- [${e.pkg.name}](${link(e.route)}.md) (${g.name}): ${textOf(e.summary)}`); out.push(''); }
    }
    if (v.type === 'group') out.push(...v.rows.map((e) => `- [${e.pkg.name}](${link(e.route)}.md): ${textOf(e.summary)}`), '');
    if (v.type === 'package') {
      if (v.install?.command) out.push('```sh', v.install.command, '```', '', ...(v.install.note ? [v.install.note, ''] : []));
      if (v.install?.pending) out.push(v.install.pending, '');
      if (v.guides?.length) out.push(...v.guides.map((g) => `Guide: [${g.title}](${link(g.url)})`), '', `Symbols: ${link(v.entry.route)}/llms.txt`, '');
      if (v.topics.length) out.push('## Topics', '', ...v.topics.map((t) => `- [${t.title}](${link(t.href)}.md) (${t.count}): ${t.summary}`), '');
      if (v.modules.length) out.push('## Modules', '', ...v.modules.map((m) => `- [${m.name}](${link(m.href)}.md) (${m.count}): ${m.summary}`), '');
      for (const [h, list] of v.inline) out.push(`## ${h}`, '', ...listMd(model, list), '');
    }
    if (v.type === 'readme') out.push(mdForTwin(v.markdown, v.ctx), '');
    if (v.type === 'modules') out.push(...v.rows.map((m) => `- [${m.name}](${link(m.href)}.md) (${m.count}): ${m.summary}`), '');
    if (['topic', 'all', 'module'].includes(v.type)) for (const [h, list] of v.sections || []) out.push(`## ${h}`, '', ...listMd(model, list), '');
    // As on the page (CliCommand): no separator-only flag value, no subcommand usage that repeats the family's.
    const flagMd = (f) => `- \`${f.name}${f.value && !/^[\s|,;/]+$/.test(f.value) ? ' ' + f.value : ''}\`${f.default ? ` (default ${f.default})` : ''}: ${textOf(f.doc?.summary || f.doc?.markdown || '')}`;
    for (const c of v.commands || []) {
      const usage = (c.cli?.usage || []).join('\n');
      out.push(`## ${c.cli?.path || c.name}`, '', textOf(cliLede(c)), '', '```sh', ...(c.cli?.usage || []), '```', '');
      for (const f of c.cli?.flags || []) out.push(flagMd(f));
      // Each subcommand, then its own subcommands (agent-harness bench list), with its summary and flags.
      for (const sc of (c.cli?.subcommands || []).flatMap((x) => [x, ...(x.subcommands || [])])) out.push(`### ${sc.path}`, '', ...(sc.doc?.summary ? [textOf(sc.doc.summary), ''] : []), ...(sc.usage?.length && sc.usage.join('\n') !== usage ? ['```sh', ...sc.usage, '```', ''] : []), ...(sc.flags || []).map(flagMd), '');
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

/** The stub at a v1 '.md' address: its first line names the new twin. */
export const legacyMarkdown = (to) => `Moved: ${link(to.split('#')[0])}.md\n\nThis page moved. Fetch the URL above.\n`;

export function llmsTxt(model) {
  const lines = ['# Future AGI API reference', '', '> Generated reference for Omega and the Future AGI platform: packages, commands, REST endpoints and MCP tools. Every page also answers as Markdown at the same URL with `.md` added; each package lists its symbols in `<package>/llms.txt`.', ''];
  for (const lang of ['typescript', 'python', 'cli', 'rest', 'mcp']) {
    const pkgs = [...model.packages.values()].filter((e) => e.pkg.language === lang);
    if (!pkgs.length) continue;
    lines.push(`## ${LANG_LABEL[lang]}`, '');
    for (const e of pkgs.sort((a, b) => (a.pkg.name < b.pkg.name ? -1 : 1))) lines.push(`- [${e.pkg.name}](${link(e.route)}/llms.txt): ${textOf(e.summary)} (${e.symbolCount} entries)`);
    lines.push('');
  }
  return lines.join('\n');
}

/** '<package>/llms.txt': every symbol's twin with a one-line summary, grouped by topic (or module). */
export function packageLlmsTxt(model, e) {
  const lines = [`# ${e.pkg.name}`, '', `> ${textOf(e.summary)}`, '', `Reference: ${link(e.route)}.md${e.docsUrl ? ` · Guide: ${link(e.docsUrl)}` : ''}`, ''];
  const groups = e.topics.length ? e.topics.map((t) => [t.title, t.symbols]) : e.modules.map((m) => [m.root ? e.pkg.name : m.mod.importPath || m.mod.slug, m.symbols]);
  for (const [title, list] of groups) {
    const items = list.filter((s) => !s.name.startsWith('_'));
    if (!items.length) continue;
    lines.push(`## ${title}`, '');
    for (const [, l] of sectionsOf(items)) lines.push(...listMd(model, l));
    lines.push('');
  }
  return lines.join('\n');
}
export { BASE };
