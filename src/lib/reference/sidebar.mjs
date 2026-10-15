/**
 * Sidebar HTML for the reference (spec section 3.2). One interface at a time
 * (the header tabs pick it): Overview, then each product's groups as
 * disclosures, then the packages. The current package opens to its topics (or
 * modules when 24 or fewer), "All symbols" and the README. Symbols never
 * appear here: a page carries about a hundred links, never thousands.
 * Fully server-rendered and cached per (interface, package, current item).
 */
import { BASE, LANG_LABEL, productGroups } from './model.mjs';
import { esc } from './render.mjs';
import { tagTitle } from './page-symbol.mjs';

export const INLINE_MODULES = 24;
/** The package an interface's sidebar lists first, outside the groups (plan SP1-16: the CLI leads with omega). */
const LEAD = { cli: 'cli:omega' };

const link = (cur) => (href, label, o = {}) => {
  const here = href === cur;
  return `<a class="sidebar-link${here ? ' is-current' : ''}${o.cls ? ' ' + o.cls : ''}" href="${esc(href)}"${here ? ' aria-current="page"' : ''}>${o.html ?? esc(label)}</a>`;
};

/** Items under the current package: Overview, topics or modules, All symbols, README. */
function packageItems(model, e, ctx, a) {
  const code = e.pkg.language === 'typescript' || e.pkg.language === 'python';
  const items = [`<li>${a(e.route, 'Overview')}</li>`];
  const cur = ctx.topic ? `${e.route}/-/${ctx.topic}` : ctx.moduleId ? model.modules.get(ctx.moduleId)?.route : null;
  const hl = (href, label, cls = '', html) => {
    const here = href === cur && href !== ctx.route;
    return `<li>${a(href, label, { cls: `${cls}${here ? ' is-section' : ''}`.trim(), html })}</li>`;
  };
  // A module name breaks only at its dots ('fi.<wbr>datasets.<wbr>dataset'), never mid-word.
  const hlMod = (m) => { const n = m.mod.importPath || m.mod.slug; return hl(m.route, n, 'is-mono is-module', esc(n).replace(/([./])/g, '$1<wbr>')); };
  if (e.topics.length) for (const t of e.topics) items.push(hl(`${e.route}/-/${t.slug}`, t.title));
  else if (e.pkg.language === 'cli') for (const m of e.subModules) items.push(hl(m.route, m.mod.slug, 'is-mono'));
  else if (!code && e.subModules.length) for (const m of e.subModules) items.push(hl(m.route, tagTitle(m.mod.slug)));
  else if (e.subModules.length && e.subModules.length <= INLINE_MODULES) for (const m of e.subModules) items.push(hlMod(m));
  else if (e.subModules.length) {
    const here = e.subModules.find((m) => m.mod.id === ctx.moduleId);
    if (here) items.push(hlMod(here));
  }
  if (model.routes.has(`${e.route}/-/modules`) && (e.topics.length || e.subModules.length > INLINE_MODULES)) items.push(`<li>${a(`${e.route}/-/modules`, `All modules (${e.subModules.length})`)}</li>`);
  if (model.routes.has(`${e.route}/-/all`)) items.push(`<li>${a(`${e.route}/-/all`, 'All symbols')}</li>`);
  if (model.routes.has(`${e.route}/-/readme`)) items.push(`<li>${a(`${e.route}/-/readme`, 'README')}</li>`);
  // A lone "Overview" under a small package repeats the package link above it.
  if (items.length === 1) return '';
  return `<ul class="ref-nav ref-pkg-items">${items.join('')}</ul>`;
}

export function sidebarHtml(model, ctx = {}) {
  const key = `${ctx.language || ''}|${ctx.pkgId || ''}|${ctx.topic || ''}|${ctx.moduleId || ''}|${ctx.group || ''}|${['home', 'language', 'package', 'group', 'readme', 'modules', 'all', 'topic'].includes(ctx.kind) ? ctx.route : ''}`;
  const cache = model.sidebarCache;
  if (cache.has(key)) return cache.get(key);
  const a = link(ctx.route);
  let h = '';
  if (!ctx.language) {
    h += `<ul class="ref-nav">${`<li>${a(BASE, 'Overview')}</li>`}${['typescript', 'python', 'cli', 'rest', 'mcp'].filter((l) => model.routes.has(`${BASE}/${l}`)).map((l) => `<li>${a(`${BASE}/${l}`, LANG_LABEL[l] + (l === 'rest' ? ' API' : l === 'mcp' ? ' server' : ''))}</li>`).join('')}</ul>`;
  } else {
    h += `<ul class="ref-nav"><li>${a(`${BASE}/${ctx.language}`, 'Overview')}</li></ul>`;
    for (const p0 of productGroups(model, ctx.language)) {
      // The interface's lead package (the omega command on the CLI) comes first, on its own, not inside a group.
      const leadId = LEAD[ctx.language];
      const lead = leadId ? p0.groups.flatMap((g) => g.packages).find((e) => e.pkg.id === leadId) : null;
      const p = lead ? { ...p0, groups: p0.groups.map((g) => ({ ...g, packages: g.packages.filter((e) => e !== lead) })).filter((g) => g.packages.length) } : p0;
      h += `<p class="ref-product">${esc(p.label)}</p>`;
      if (lead) { const open = lead.pkg.id === ctx.pkgId; h += `<ul class="ref-nav ref-pkgs ref-pkgs--flat"><li>${a(lead.route, lead.pkg.name, { cls: `is-mono${open ? ' is-open' : ''}` })}${open ? packageItems(model, lead, ctx, a) : ''}</li></ul>`; }
      const flat = p.groups.length === 1 && p.groups[0].packages.length <= 3;
      // A group that holds one package needs no disclosure: those packages are listed flat, first.
      const singles = flat ? [] : p.groups.filter((g) => g.packages.length === 1);
      if (singles.length) {
        h += `<ul class="ref-nav ref-pkgs ref-pkgs--flat">${singles.map((g) => { const e = g.packages[0]; const open = e.pkg.id === ctx.pkgId; return `<li>${a(e.route, e.pkg.name, { cls: `is-mono${open ? ' is-open' : ''}` })}${open ? packageItems(model, e, ctx, a) : ''}</li>`; }).join('')}</ul>`;
      }
      for (const g of p.groups) {
        if (singles.includes(g)) continue;
        const holds = g.packages.some((e) => e.pkg.id === ctx.pkgId) || ctx.group === g.name;
        const pkgs = g.packages.slice().sort((x, y) => (x.pkg.name.toLowerCase() < y.pkg.name.toLowerCase() ? -1 : 1)).map((e) => {
          const open = e.pkg.id === ctx.pkgId;
          return `<li>${a(e.route, e.pkg.name, { cls: `is-mono${open ? ' is-open' : ''}` })}${open ? packageItems(model, e, ctx, a) : ''}</li>`;
        }).join('');
        const groupLink = g.href ? `<li>${a(g.href, `All ${g.name.toLowerCase()} packages`, { cls: 'ref-group-all' })}</li>` : '';
        if (flat) h += `<ul class="ref-nav ref-pkgs">${pkgs}</ul>`;
        else h += `<details class="ref-group"${holds ? ' open' : ''}><summary>${esc(g.name)}${g.packages.length > 3 ? ` <span class="ref-count">${g.packages.length}</span>` : ''}</summary><ul class="ref-nav ref-pkgs">${g.packages.length > 8 ? groupLink : ''}${pkgs}</ul></details>`;
      }
    }
  }
  cache.set(key, h);
  return h;
}

/** The interface switch at the top of the mobile drawer (below 1024 px). */
export function drawerTabsHtml(tabs = []) {
  if (!tabs.length) return '';
  return `<nav class="ref-drawer-tabs hide-scrollbar" aria-label="API reference interfaces">${tabs.map((t) => `<a href="${esc(t.href)}"${t.current ? ' aria-current="page" class="is-current"' : ''}>${esc(t.label)}</a>`).join('')}</nav>`;
}
