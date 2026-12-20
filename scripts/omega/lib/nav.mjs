/**
 * @module omega/lib/nav
 *
 * src/lib/omega-navigation.ts: the Omega sidebar for this site, as `omegaNavigation`, one
 * OmegaSection per Omega docs tab (the contract the site shell imports).
 *
 * The structure is Omega's own: its NAV (docs/public-docs/site/nav/) resolved against the
 * built pages with its own resolveNav, so groups, nested groups and short sidebar labels are
 * the ones the Omega site shows, in its order. pages.json carries each page's tab and group,
 * from the same NAV. If the checkout's NAV modules cannot be imported, the sidebar falls
 * back to pages.json alone: its tab and group per page, in its order, without nested groups.
 *
 * Pages are placed on the agent lifecycle (build, deploy, monitor, products) by the tables
 * below. A listed stub is labelled with its own title rather than the label Omega's NAV
 * plans for it. Pages with an empty body (most `status=stub` pages are a heading and one line, the
 * line being the lead the layout shows) and retired pages are generated but left out of the
 * navigation. A stub that does have a body (the Reference overview, the events map) is listed.
 */

import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { isRecipeSlug, recipeTitle } from './cookbook-names.mjs';
import { plainText } from './inline.mjs';
import { normalizeFrontmatterTitle } from './site-notes.mjs';

/** Omega's tabs, in its order, and where each sits on the lifecycle. */
const TABS = [
  { tab: 'Get started', lifecycle: 'build' },
  { tab: 'Guides', lifecycle: 'build' },
  { tab: 'How-to', lifecycle: 'build' },
  { tab: 'Integrations', lifecycle: 'build' },
  { tab: 'Examples', lifecycle: 'build' },
  { tab: 'Reference', lifecycle: 'build' },
  { tab: 'Help', lifecycle: 'build' }
];

/**
 * Groups that leave their Omega tab for a section of their own, listed after the tabs.
 * Deploying Omega (Docker, Kubernetes, the managed offering) is the Deploy stage. Omega's
 * "Production" group stays in Guides: most of it is testing, evals, benchmarking,
 * observability and cost, and the self-improvement concepts, which is how LangChain files a
 * framework's own test, deploy and observability pages (under the framework's Build tab,
 * not the platform's Test, Deploy and Monitor stages). The terminal agent (`omega chat`) is
 * a product of its own.
 */
const SPLITS = [
  // Named for its product: it sits in Deploy beside Agent Command Center and Protect.
  { from: 'Guides', groups: ['Deploy'], section: 'Omega', lifecycle: 'deploy', tab: 'Deploy Omega' },
  { from: 'Guides', groups: ['Terminal agent'], section: 'Omega terminal agent', lifecycle: 'products', tab: 'Terminal agent' }
];

/**
 * Topic tabs. Omega files a big subject across its tabs: memory has a Guides group, a How-to
 * group, its backends under Integrations and a handbook under Reference, and orchestration is
 * split between Guides and two How-to groups. Like LangChain's per-product tabs, each topic
 * gets one Build tab that holds all of it, placed after the tab named in `after`, with its
 * groups renamed (`as`) in the order listed.
 */
const TOPICS = [
  {
    tab: 'Orchestration',
    after: 'Guides',
    groups: [
      { from: 'Guides', group: 'Orchestration', as: 'Guides' },
      { from: 'How-to', group: 'Multi-agent', as: 'Multi-agent how-tos' },
      { from: 'How-to', group: 'Workflows & durability', as: 'Workflow how-tos' }
    ]
  },
  {
    tab: 'Memory',
    after: 'Orchestration',
    groups: [
      { from: 'Guides', group: 'Memory', as: 'Guides' },
      { from: 'How-to', group: 'Memory', as: 'How-tos' },
      { from: 'Integrations', group: 'Memory backends', as: 'Backends' },
      { from: 'Reference', group: 'Memory chapters', as: 'Handbook' }
    ]
  }
];

const HIDDEN_STATUS = new Set(['retired']);

/** Omega's sidebar groups: [{ tab, title, items }] with items { slug, label } or { title, items }. */
async function omegaGroups(omegaDir, pages) {
  const siteDir = path.join(omegaDir, 'docs', 'public-docs', 'site');
  try {
    const { NAV } = await import(pathToFileURL(path.join(siteDir, 'nav', 'index.mjs')).href);
    const { resolveNav } = await import(pathToFileURL(path.join(siteDir, 'pages.mjs')).href);
    const copies = pages.map((page) => ({ slug: page.slug, title: page.title }));
    const { groups } = resolveNav(NAV, copies);
    const toItem = (item) =>
      item.items ? { title: item.title, items: item.items.map(toItem) } : { slug: item.page.slug, label: item.page.navTitle };
    return { source: 'nav', groups: groups.map((group) => ({ tab: group.tab, title: group.title, items: group.items.map(toItem) })) };
  } catch (error) {
    const groups = [];
    for (const page of pages) {
      let group = groups.find((candidate) => candidate.tab === page.tab && candidate.title === page.group);
      if (!group) groups.push((group = { tab: page.tab, title: page.group, items: [] }));
      group.items.push({ slug: page.slug, label: page.title.split(' — ')[0] });
    }
    return { source: `pages.json (NAV import failed: ${error.message})`, groups };
  }
}

/**
 * Build the sections. `pages` are pages.json entries; `hrefOf(slug)` gives a page's URL;
 * `emptySlugs` are the pages whose converted body is empty, `excludedSlugs` the pages this site
 * does not publish (lib/excluded.mjs). Returns { sections, listed, hidden, source }.
 */
export async function buildNavigation({ omegaDir, pages, hrefOf, emptySlugs = new Set(), excludedSlugs = new Set() }) {
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  const isHidden = (page) => HIDDEN_STATUS.has(page.status) || emptySlugs.has(page.slug) || excludedSlugs.has(page.slug);
  const { source, groups } = await omegaGroups(omegaDir, pages);
  const listed = new Set();
  const hidden = new Set();

  const link = (item) => {
    const page = bySlug.get(item.slug);
    if (!page || isHidden(page)) {
      if (page) hidden.add(page.slug);
      return null;
    }
    listed.add(page.slug);
    // A stub's sidebar label names the page it is meant to become ("Navigating the library"
    // for the Reference landing, whose content is the package list): show its real title.
    // A cookbook recipe is listed by name, not by its list number ("01 · Your first agent").
    const rawTitle = page.status === 'stub' ? plainText(page.title).split(' — ')[0] : isRecipeSlug(page.slug) ? recipeTitle(item.label) : item.label;
    const title = normalizeFrontmatterTitle(rawTitle, page.slug);
    return { title, href: hrefOf(page.slug) };
  };
  const flatten = (items) => items.flatMap((item) => (item.items ? flatten(item.items) : [item]));
  const toNavItems = (items) =>
    items
      .map((item) => {
        if (!item.items) return link(item);
        const children = flatten(item.items).map(link).filter(Boolean);
        if (children.length === 0) return null;
        return { title: item.title, href: children[0].href, items: children };
      })
      .filter(Boolean);

  const sections = [];
  const sectionFor = (key, make) => {
    let section = sections.find((candidate) => candidate.key === key);
    if (!section) sections.push((section = { key, ...make(), groups: [] }));
    return section;
  };
  for (const { tab, lifecycle } of TABS) {
    sectionFor(`tab:${tab}`, () => ({ section: 'Omega', lifecycle, tab }));
    for (const topic of TOPICS.filter((candidate) => candidate.after === tab)) placeTopic(topic);
  }
  // A topic placed after another topic follows it.
  function placeTopic(topic) {
    sectionFor(`topic:${topic.tab}`, () => ({ section: 'Omega', lifecycle: 'build', tab: topic.tab }));
    for (const next of TOPICS.filter((candidate) => candidate.after === topic.tab)) placeTopic(next);
  }
  for (const split of SPLITS) sectionFor(`split:${split.tab}`, () => ({ section: split.section, lifecycle: split.lifecycle, tab: split.tab }));

  for (const group of groups) {
    const split = SPLITS.find((candidate) => candidate.from === group.tab && candidate.groups.includes(group.title));
    const topic = TOPICS.find((candidate) => candidate.groups.some((g) => g.from === group.tab && g.group === group.title));
    const section = split
      ? sectionFor(`split:${split.tab}`, () => ({}))
      : topic
        ? sectionFor(`topic:${topic.tab}`, () => ({}))
        : sectionFor(`tab:${group.tab ?? 'More'}`, () => ({ section: 'Omega', lifecycle: 'build', tab: group.tab ?? 'More' }));
    const title = topic ? topic.groups.find((g) => g.from === group.tab && g.group === group.title).as : group.title;
    const items = toNavItems(group.items);
    if (items.length > 0) section.groups.push({ group: title, items, from: group.tab });
  }
  // A topic lists its groups in the order TOPICS names them.
  for (const topic of TOPICS) {
    const section = sections.find((candidate) => candidate.key === `topic:${topic.tab}`);
    const rank = (g) => topic.groups.findIndex((t) => t.as === g.group && t.from === g.from);
    section?.groups.sort((left, right) => rank(left) - rank(right));
  }
  for (const section of sections) for (const g of section.groups) delete g.from;
  // A split section lists its groups in the order SPLITS names them.
  for (const split of SPLITS) {
    const section = sections.find((candidate) => candidate.key === `split:${split.tab}`);
    section.groups.sort((left, right) => split.groups.indexOf(left.group) - split.groups.indexOf(right.group));
  }

  const result = sections
    .filter((section) => section.groups.length > 0)
    .map(({ section, lifecycle, tab, groups: sectionGroups }) => ({
      section,
      lifecycle,
      tab,
      href: sectionGroups[0].items[0].href,
      groups: sectionGroups
    }));
  for (const slug of listed) hidden.delete(slug);
  for (const page of pages) if (isHidden(page)) hidden.add(page.slug);
  return { sections: result, listed, hidden, source };
}

/** The TypeScript module. */
export function navigationModule({ sections, repo, commit }) {
  return `// Generated by scripts/omega/sync.mjs from ${repo} at ${commit}.
// Do not edit by hand: run \`npm run sync:omega -- --omega <path to an omega checkout>\`.
//
// The Omega docs sidebar, one section per Omega docs tab, placed on the agent lifecycle.
// Every href is a page under /docs/omega (an index page is served at its directory's URL).

import { filterNavigation } from './hidden-routes.mjs';

export interface OmegaNavLink {
  title: string;
  href: string;
}

export interface OmegaNavItem {
  title: string;
  href: string;
  items?: OmegaNavLink[];
}

export interface OmegaNavGroup {
  group: string;
  items: OmegaNavItem[];
}

export interface OmegaSection {
  section: string;
  lifecycle: 'build' | 'deploy' | 'monitor' | 'products';
  tab: string;
  href: string;
  groups: OmegaNavGroup[];
}

export const omegaSource = ${JSON.stringify({ repo, commit })} as const;

export const omegaNavigation: OmegaSection[] = filterNavigation(${JSON.stringify(sections, null, 2)});
`;
}
