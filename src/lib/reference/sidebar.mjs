/**
 * Sidebar HTML for the reference. Groups by interface, then by function (the
 * owner's rule: one platform, never "Omega vs platform"), then the packages;
 * the current package expands to its modules. Never lists symbols, so a page
 * carries a few KB of navigation, not a few hundred. Cached per package+module.
 */
import { BASE, INTERFACES, groupPackages, interfaceOf } from './model.mjs';
import { esc } from './render.mjs';

export function sidebarHtml(model, ctx = {}) {
  // Only package, language and home pages have a link equal to their own route.
  const key = `${ctx.language || ''}|${ctx.pkgId || ''}|${ctx.moduleId || ''}|${['home', 'language', 'package', 'module'].includes(ctx.kind) ? ctx.kind : 'other'}`;
  const cache = model.sidebarCache;
  if (cache.has(key)) return cache.get(key);
  const cur = ctx.route;
  const current = interfaceOf(ctx.language);
  const link = (href, label, o = {}) => `<a class="sidebar-link${href === cur ? ' is-current' : ''}${o.cls ? ' ' + o.cls : ''}" href="${esc(href)}"${href === cur ? ' aria-current="page"' : ''}>${o.html ?? esc(label)}</a>`;
  let h = `<p class="sidebar-group-heading"><a href="${BASE}" class="ref-home-link"${cur === BASE ? ' aria-current="page"' : ''}>API reference</a></p><ul class="ref-nav ref-ifaces">`;
  for (const i of INTERFACES) {
    const present = [...model.packages.values()].some((e) => i.langs.includes(e.pkg.language));
    if (!present) continue;
    const here = current?.id === i.id;
    h += `<li><a class="sidebar-link ref-iface${here ? ' is-section' : ''}" href="${BASE}/${i.langs[0]}"${here && cur === `${BASE}/${i.langs[0]}` ? ' aria-current="page"' : ''}>${esc(i.label)}</a>`;
    if (here) h += groupsHtml(model, i, ctx, link);
    h += '</li>';
  }
  h += '</ul>';
  cache.set(key, h);
  return h;
}

function groupsHtml(model, iface, ctx, link) {
  let h = '';
  for (const g of groupPackages(model, iface.langs)) {
    const holds = g.subgroups.some((sg) => sg.packages.some((e) => e.pkg.id === ctx.pkgId));
    h += `<details class="ref-group"${holds ? ' open' : ''}><summary>${esc(g.group)}</summary>`;
    for (const sg of g.subgroups) {
      if (sg.name) h += `<p class="ref-subgroup">${esc(sg.name)}</p>`;
      h += '<ul class="ref-nav">';
      for (const e of sg.packages) {
        const label = e.pkg.language === 'rest' || e.pkg.language === 'mcp' ? `${e.pkg.name}` : e.pkg.name;
        const isPkg = e.pkg.id === ctx.pkgId;
        h += `<li>${link(e.route, label, { cls: isPkg ? 'is-open' : '' })}`;
        if (isPkg) {
          h += '<ul class="ref-nav ref-modules">';
          for (const m of [...e.modules].sort((a, b) => (a.mod.slug < b.mod.slug ? -1 : 1))) {
            h += `<li>${link(m.route, m.mod.slug, { cls: m.mod.id === ctx.moduleId ? '' : '' })}</li>`;
          }
          h += '</ul>';
        }
        h += '</li>';
      }
      h += '</ul>';
    }
    h += '</details>';
  }
  return h;
}
