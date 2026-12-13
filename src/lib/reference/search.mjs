/**
 * Symbol search indexes (spec 3.6): one file per interface,
 * /reference/-/search/<lang>.json, loaded the first time the modal searches
 * that interface. Rows follow SYMBOL_FIELDS (rank.mjs): every page symbol,
 * every own method as 'Class.method', REST endpoints (operation id, display
 * title, method and path), MCP tools, CLI commands and subcommands. Names
 * starting with '_' are left out; summaries are plain text, cut at a word
 * near 100 characters (budget: 3.5 MB raw per file).
 */
import { SYMBOL_FIELDS, FLAG, USES_MAX, USES_SHIFT } from './rank.mjs';
import { BASE, hrefOf } from './model.mjs';
import { cliLede, summaryText, textOf } from './docs.mjs';
import { restTitle } from './blocks.mjs';
import { anchorOf } from './render.mjs';

export const SEARCH_LANGS = ['typescript', 'python', 'cli', 'rest', 'mcp'];
// A row's summary: the whole first sentence (never cut at '(e.g.'), then cut at a word near 100 characters.
const cut = (doc) => { const t = typeof doc === 'string' ? textOf(doc) : summaryText(doc); return t.length > 100 ? t.slice(0, 99).replace(/\s+\S*$/, '') + '…' : t; };
const hidden = (name) => String(name).startsWith('_') && !/^__\w+__$/.test(name);
const METHODS = new Set(['method', 'classmethod', 'staticmethod']);

export function symbolRows(model, language = null) {
  const rows = [];
  const cliPaths = new Set([...model.symbols.values()].filter((x) => x.kind === 'command').map((x) => x.cli?.path || x.name));
  // How many docs pages use a symbol, packed above the flag bits (rank.mjs weighs it: createOmega over createAgentHandoff).
  const used = (id) => {
    const n = (model.usages?.get(id)?.length || 0) + (model.symbols.get(id)?.usages?.docs?.length || 0);
    return n ? FLAG.used | (Math.min(n, USES_MAX) << USES_SHIFT) : 0;
  };
  for (const [id, s] of model.symbols) {
    const lang = id.split(':')[0];
    if (language && lang !== language) continue;
    if (hidden(s.name)) continue;
    const mod = model.modules.get(s.module);
    const e = model.packages.get(mod?.pkgId);
    const pkg = e?.pkg;
    const url = hrefOf(model, id).slice(BASE.length);
    const flags = used(id) | (mod?.root ? FLAG.root : 0) | (s.deprecated ? FLAG.deprecated : 0);
    if (s.kind === 'operation' && s.rest) {
      rows.push([s.rest.operationId || s.name, s.kind, pkg?.name || '', lang, url, cut(s.doc), `${s.rest.method.toUpperCase()} ${s.rest.path}`, restTitle(s, model), '', flags]);
      continue;
    }
    // The module only when it says more than the package name (the root export of a TypeScript package does not).
    const modName = lang === 'cli' || mod?.root || mod?.mod.importPath === pkg?.name ? '' : mod?.mod.importPath || '';
    rows.push([s.name, s.kind, pkg?.name || '', lang, url, s.kind === 'command' ? cut(cliLede(s)) : cut(s.doc), modName, '', '', flags]);
    if (lang === 'cli') {
      // Subcommands and their own subcommands, anchored as CliCommand anchors them: the words after the command's path.
      const own = (s.cli?.path || s.name).trim().split(/\s+/);
      const slugOf = (p) => { const w = String(p || '').trim().split(/\s+/); const rest = w.slice(0, own.length).join(' ') === own.join(' ') ? w.slice(own.length) : w.slice(-1); return rest.join('-') || w.pop(); };
      for (const sc of (s.cli?.subcommands || []).flatMap((x) => [x, ...(x.subcommands || [])])) {
        if (sc.path !== s.cli?.path && cliPaths.has(sc.path)) continue; // the subcommand has its own row
        rows.push([sc.path, 'command', pkg?.name || '', lang, `${url.split('#')[0]}#${s.slug}-${slugOf(sc.path)}`, cut(sc.doc), '', '', s.name, 0]);
      }
      continue;
    }
    for (const m of s.members || []) {
      if (m.inheritedFrom || !METHODS.has(m.kind) || hidden(m.name) || m.visibility === 'private' || m.visibility === 'protected') continue;
      rows.push([`${s.name}.${m.name}`, 'method', pkg?.name || '', lang, `${url}#${anchorOf(m)}`, cut(m.doc), modName, '', s.name, FLAG.member | (m.deprecated ? FLAG.deprecated : 0)]);
    }
  }
  rows.sort((a, b) => (a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : 0));
  return { fields: SYMBOL_FIELDS, base: BASE, language, rows };
}
