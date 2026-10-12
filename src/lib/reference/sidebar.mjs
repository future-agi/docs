/**
 * Sidebar HTML for the reference. Groups by interface, then by function (the
 * owner's rule: one platform, never "Omega vs platform"), then the packages;
 * the current package expands to its modules. Never lists symbols, so a page
 * carries a few KB of navigation, not a few hundred. Cached per package+module.
 *
 * A package with more than INLINE_MODULES modules (agent-learning-kit has 516,
 * @omega/core 79) does not inline its module list into each of its pages: the
 * page carries the current module and an "All N modules" link to the package
 * page's module list (the no-JS path), and src/scripts/reference-ui.js swaps in
 * the full list from /reference/-/nav/<language>/<package>.json, one cached
 * file per package with the same markup (moduleNavHtml).
 */
import { BASE, INTERFACES, groupPackages, interfaceOf } from './model.mjs';
import { esc } from './render.mjs';

export const INLINE_MODULES = 12;

/** URL of the lazily loaded module list of a package entry. */
export const moduleNavUrl = (e) => `${BASE}/-/nav${e.route.slice(BASE.length)}.json`;

const linkFor = (cur) => (href, label, o = {}) => `<a class="sidebar-link${href === cur ? ' is-current' : ''}${o.cls ? ' ' + o.cls : ''}" href="${esc(href)}"${href === cur ? ' aria-current="page"' : ''}>${o.html ?? esc(label)}</a>`;
const modulesItems = (e, link) => [...e.modules].sort((a, b) => (a.mod.slug < b.mod.slug ? -1 : 1)).map((m) => `<li>${link(m.route, m.mod.slug)}</li>`).join('');

/** The <li> items of a package's module list, nothing marked current (the client marks it). */
export function moduleNavHtml(model, pkgId) {
  const e = model.packages.get(pkgId);
  return e ? modulesItems(e, linkFor(null)) : '';
}

export function sidebarHtml(model, ctx = {}) {
  // Only package, language and home pages have a link equal to their own route.
  const key = `${ctx.language || ''}|${ctx.pkgId || ''}|${ctx.moduleId || ''}|${['home', 'language', 'package', 'module'].includes(ctx.kind) ? ctx.kind : 'other'}`;
  const cache = model.sidebarCache;
  if (cache.has(key)) return cache.get(key);
  const cur = ctx.route;
  const current = interfaceOf(ctx.language);
  const link = linkFor(cur);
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
        if (isPkg) h += modulesHtml(e, ctx, link);
        h += '</li>';
      }
      h += '</ul>';
    }
    h += '</details>';
  }
  return h;
}

function modulesHtml(e, ctx, link) {
  if (e.modules.length <= INLINE_MODULES) return `<ul class="ref-nav ref-modules">${modulesItems(e, link)}</ul>`;
  // A large package: the current module, then a link to the package page's list.
  const here = e.modules.find((m) => m.mod.id === ctx.moduleId);
  return `<ul class="ref-nav ref-modules" data-ref-modules="${esc(moduleNavUrl(e))}">`
    + (here ? `<li>${link(here.route, here.mod.slug)}</li>` : '')
    + `<li>${link(`${e.route}#modules`, `All ${e.modules.length} modules`, { cls: 'ref-all-modules' })}</li></ul>`;
}
