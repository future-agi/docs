/**
 * Symbol search indexes (spec 3.6): one file per interface,
 * /reference/-/search/<lang>.json, loaded the first time the modal searches
 * that interface. Rows follow SYMBOL_FIELDS (rank.mjs): every page symbol,
 * every own method as 'Class.method', REST endpoints (operation id, display
 * title, method and path), MCP tools, CLI commands and subcommands. Names
 * starting with '_' are left out; summaries are plain text, cut at a word
 * near 100 characters (budget: 3.5 MB raw per file).
 */
import { SYMBOL_FIELDS, FLAG } from './rank.mjs';
import { BASE, hrefOf } from './model.mjs';
import { textOf } from './docs.mjs';
import { restTitle } from './blocks.mjs';
import { anchorOf } from './render.mjs';

export const SEARCH_LANGS = ['typescript', 'python', 'cli', 'rest', 'mcp'];
const cut = (s) => { const t = textOf(s); return t.length > 100 ? t.slice(0, 99).replace(/\s+\S*$/, '') + '…' : t; };
const hidden = (name) => String(name).startsWith('_') && !/^__\w+__$/.test(name);
const METHODS = new Set(['method', 'classmethod', 'staticmethod']);

export function symbolRows(model, language = null) {
  const rows = [];
  const cliPaths = new Set([...model.symbols.values()].filter((x) => x.kind === 'command').map((x) => x.cli?.path || x.name));
  const used = (id) => (model.usages?.has(id) || model.symbols.get(id)?.usages?.docs?.length ? FLAG.used : 0);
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
      rows.push([s.rest.operationId || s.name, s.kind, pkg?.name || '', lang, url, cut(s.doc?.summary), `${s.rest.method.toUpperCase()} ${s.rest.path}`, restTitle(s, model), '', flags]);
      continue;
    }
    // The module only when it says more than the package name (the root export of a TypeScript package does not).
    const modName = lang === 'cli' || mod?.root || mod?.mod.importPath === pkg?.name ? '' : mod?.mod.importPath || '';
    rows.push([s.name, s.kind, pkg?.name || '', lang, url, cut(s.doc?.summary), modName, '', '', flags]);
    if (lang === 'cli') {
      for (const sc of s.cli?.subcommands || []) {
        if (sc.path !== s.cli?.path && cliPaths.has(sc.path)) continue; // the subcommand has its own row
        const slug = (sc.path || '').trim().split(/\s+/).pop();
        rows.push([sc.path, 'command', pkg?.name || '', lang, `${url.split('#')[0]}#${s.slug}-${slug}`, cut(sc.doc?.summary || sc.usage?.[0] || ''), '', '', s.name, 0]);
      }
      continue;
    }
    for (const m of s.members || []) {
      if (m.inheritedFrom || !METHODS.has(m.kind) || hidden(m.name) || m.visibility === 'private' || m.visibility === 'protected') continue;
      rows.push([`${s.name}.${m.name}`, 'method', pkg?.name || '', lang, `${url}#${anchorOf(m)}`, cut(m.doc?.summary), modName, '', s.name, FLAG.member | (m.deprecated ? FLAG.deprecated : 0)]);
    }
  }
  rows.sort((a, b) => (a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : 0));
  return { fields: SYMBOL_FIELDS, base: BASE, language, rows };
}
