/**
 * Markdown twins: every reference route also answers at '<route>.md' with a
 * compact Markdown rendering for agents and "Copy page". Plain text, no HTML.
 */
import { BASE, KIND_LABEL, LANG_LABEL, hrefOf, routeOf, summaryOf } from './model.mjs';
import { viewFor } from './page.mjs';

const SITE = 'https://docs.futureagi.com';
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
const mdDoc = (d) => (d ? d.markdown || d.summary || '' : '');
const link = (r) => `${SITE}${r}`;
const mdUrl = (h) => { const [p, a] = h.split('#'); return `${link(p)}.md${a ? '#' + a : ''}`; };

function sigBlock(sig, lang) {
  const fence = lang === 'python' ? 'python' : lang === 'typescript' ? 'ts' : '';
  return '```' + fence + '\n' + sig.text.text + '\n```';
}
function paramTable(params) {
  if (!params?.length) return '';
  const rows = params.map((p) => `| \`${p.name}\` | ${p.type ? '`' + cell(p.type.text) + '`' : ''} | ${p.optional ? 'no' : 'yes'} | ${p.default ? '`' + cell(p.default) + '`' : ''} | ${cell(summaryOf(p.doc))} |`);
  return ['| Name | Type | Required | Default | Description |', '|---|---|---|---|---|', ...rows].join('\n');
}

export function markdownFor(model, route) {
  const v = viewFor(model, route);
  if (!v) return null;
  const out = [];
  out.push(`# ${v.heading}`, '');
  if (v.type === 'symbol') {
    const { sym: s, pkg } = v;
    out.push(`> ${v.kindLabel} in \`${pkg.name}\` (${LANG_LABEL[pkg.language]})${v.version ? ' · ' + v.version : ''}`, '');
    out.push(`Page: ${link(route)}`, '');
    if (v.badges.length) out.push(v.badges.map((b) => `**${b.label}**`).join(' '), '');
    if (s.deprecated) out.push(`**Deprecated.** ${s.deprecated.message || ''}`, '');
    out.push(mdDoc(s.doc), '');
    if (v.imports.length) out.push('## Import', '', '```' + (pkg.language === 'python' ? 'python' : 'ts'), ...v.imports, '```', '');
    if (s.rest) {
      out.push('## Request', '', `\`${s.rest.method.toUpperCase()} ${s.rest.path}\``, '');
      const params = (s.rest.parameters || []).map((p) => ({ ...p, name: `${p.name} (${p.in})`, optional: !p.required }));
      if (params.length) out.push(paramTable(params), '');
      if (s.rest.requestBody) out.push(`Body (${s.rest.requestBody.contentType || 'application/json'}): \`${s.rest.requestBody.schema?.text || ''}\``, '');
      out.push('## Responses', '', ...(s.rest.responses || []).map((r) => `- \`${r.status}\` ${r.description || ''}${r.schema ? ' — `' + r.schema.text + '`' : ''}`), '');
      for (const sm of s.rest.samples || []) out.push(`### ${sm.lang}`, '', '```' + sm.lang, sm.code, '```', '');
    }
    if (s.schema) out.push('## Fields', '', '```json', JSON.stringify(s.schema, null, 2), '```', '');
    for (const g of s.signatures || []) {
      out.push('## Signature', '', sigBlock(g, pkg.language), '');
      if (g.doc) out.push(mdDoc(g.doc), '');
      if (g.parameters?.length) out.push('### Parameters', '', paramTable(g.parameters), '');
      if (g.returns) out.push('### Returns', '', g.returns.type ? '`' + g.returns.type.text + '`' : '', mdDoc(g.returns.doc), '');
      if (g.throws?.length) out.push('### Throws', '', ...g.throws.map((t) => `- \`${t.type?.text || ''}\` ${summaryOf(t.doc)}`), '');
    }
    if (s.type && !s.signatures?.length) out.push('## Type', '', '```ts', s.type.text, '```', '');
    for (const g of v.mem.groups) {
      out.push(`## ${g.heading}`, '');
      for (const m of g.members) {
        out.push(`### \`${m.name}\``, '');
        if (m.deprecated) out.push(`Deprecated. ${m.deprecated.message || ''}`, '');
        for (const sg of m.signatures || []) out.push(sigBlock(sg, pkg.language), '');
        if (m.type && !m.signatures?.length) out.push('`' + m.type.text + '`' + (m.optional ? ' (optional)' : '') + (m.default ? ` default \`${m.default}\`` : ''), '');
        out.push(mdDoc(m.doc), '');
      }
    }
    if (s.usages?.docs?.length) out.push('## Used in docs', '', ...s.usages.docs.map((d) => `- [${d.title}](${d.url.startsWith('/') ? SITE + d.url : d.url})`), '');
    if (s.usages?.examples?.length) out.push('## Tested examples', '', ...s.usages.examples.map((e) => `- \`${e.path}\` (${e.evidence || 'untested'})`), '');
  } else {
    if (v.description) out.push(`> ${v.description}`, '');
    out.push(`Page: ${link(route)}`, '');
    if (v.type === 'home') for (const i of v.interfaces) out.push(`- [${i.label}](${link(i.href)}.md): ${i.packages} packages, ${i.symbols} entries`);
    if (v.type === 'language') for (const g of v.groups) { out.push(`## ${g.group}`, ''); for (const sg of g.subgroups) for (const e of sg.packages) out.push(`- [${e.pkg.name}](${link(e.route)}.md): ${e.pkg.summary || ''}`); out.push(''); }
    if (v.type === 'package') {
      if (v.pkg.install) out.push('```sh', v.pkg.install, '```', '');
      out.push('## Modules', '', ...v.mods.map((m) => `- [${m.mod.importPath}](${link(m.route)}.md) (${m.count}): ${m.mod.summary || ''}`), '');
      for (const [h, list] of v.sections) out.push(`## ${h}`, '', ...list.map((s) => `- [${s.name}](${mdUrl(hrefOf(model, s.id))}): ${summaryOf(s.doc)}`), '');
    }
    if (v.type === 'module' || v.type === 'listing') {
      for (const c of v.categories || []) out.push(`- [${c.name}](${link(c.href)}.md) (${c.count})`);
      for (const [h, list] of v.sections) out.push(`## ${h}`, '', ...list.map((s) => `- [${s.name}](${mdUrl(hrefOf(model, s.id))}): ${summaryOf(s.doc)}`), '');
      for (const c of v.commands || []) out.push(`## ${c.name}`, '', summaryOf(c.doc), '', '```', ...(c.cli?.usage || []), '```', '', ...(c.cli?.flags || []).map((f) => `- \`${f.name}${f.value ? ' ' + f.value : ''}\`${f.default ? ` (default ${f.default})` : ''}: ${summaryOf(f.doc)}`), '');
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function llmsTxt(model) {
  const lines = ['# Future AGI API reference', '', '> Generated reference for Omega and the Future AGI platform: packages, commands, REST endpoints and MCP tools. Every page also answers as Markdown at the same URL with `.md` added.', ''];
  for (const lang of ['typescript', 'python', 'cli', 'rest', 'mcp']) {
    const pkgs = [...model.packages.values()].filter((e) => e.pkg.language === lang);
    if (!pkgs.length) continue;
    lines.push(`## ${LANG_LABEL[lang]}`, '');
    for (const e of pkgs.sort((a, b) => (a.pkg.name < b.pkg.name ? -1 : 1))) lines.push(`- [${e.pkg.name}](${link(e.route)}.md): ${e.pkg.summary || ''} (${e.symbolCount} entries)`);
    lines.push('');
  }
  return lines.join('\n');
}
export { KIND_LABEL, BASE };
