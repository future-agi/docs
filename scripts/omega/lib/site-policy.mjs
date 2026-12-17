import policy from '../../../src/data/omega-site-policy.json' with { type: 'json' };
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PAGES_DIR } from './routes.mjs';

export const sitePolicy = policy;
export const siteOwnedSlugs = new Set(policy.siteOwnedPages);
export const siteOwnedFiles = new Set(policy.siteOwnedPages.map((slug) => `${PAGES_DIR}/${slug}.mdx`));

function hrefForSlug(slug) {
  if (slug === 'index') return '/docs/omega';
  if (slug.endsWith('/index')) return `/docs/omega/${slug.slice(0, -'/index'.length)}`;
  return `/docs/omega/${slug}`;
}

/**
 * Site-owned pages live in the docs repository: sync does not regenerate them, whether or not
 * upstream emits a page with the same slug. They are not exempt from drift checks. Each needs a
 * reason in siteOwnedReasons, and one whose upstream source exists in the Omega checkout also needs
 * a siteOwnedUpstream pin. check:omega (lib/site-drift.mjs) fails when the page or its upstream
 * source changes after the pin, so a fix on one side is carried to the other before re-pinning.
 */
export async function retainedSitePages(root, generatedSlugs = new Set()) {
  const pages = [];
  for (const slug of policy.siteOwnedPages) {
    const file = path.join(root, PAGES_DIR, slug + '.mdx');
    if (!existsSync(file)) continue;
    const content = await readFile(file, 'utf8');
    const title = /^title: (.+)$/m.exec(content)?.[1];
    const parsedTitle = title ? (() => { try { return JSON.parse(title); } catch { return title.replace(/^['"]|['"]$/g, ''); } })() : slug;
    pages.push({
      slug,
      markdown: slug + '.md',
      title: parsedTitle,
      content,
      overridesGenerated: generatedSlugs.has(slug)
    });
  }
  return pages;
}

export function addRetainedNavigation(navigation, retained) {
  const unplaced = retained.filter((page) => !navigation.listed.has(page.slug));
  if (unplaced.length === 0) return;
  const navConfig = policy.siteOwnedNav ?? {};
  const fallback = [];
  for (const page of unplaced) {
    const cfg = navConfig[page.slug];
    const link = { title: cfg?.title ?? page.title, href: hrefForSlug(page.slug) };
    if (!cfg) {
      fallback.push(link);
      navigation.listed.add(page.slug);
      continue;
    }
    const section = navigation.sections.find((s) => s.tab === cfg.tab) ?? navigation.sections[0];
    let group = section.groups.find((g) => g.group === cfg.group);
    if (!group) {
      group = { group: cfg.group, items: [] };
      section.groups.push(group);
    }
    if (cfg.parent) {
      let parentItem = group.items.find((item) => item.title === cfg.parent && Array.isArray(item.items));
      if (!parentItem) {
        parentItem = { title: cfg.parent, href: link.href, items: [] };
        group.items.push(parentItem);
      }
      parentItem.items.push(link);
    } else {
      group.items.push(link);
    }
    navigation.listed.add(page.slug);
  }
  if (fallback.length > 0) {
    const target = navigation.sections.find((section) => section.tab === 'Guides') ?? navigation.sections[0];
    target.groups.push({ group: 'Site-owned guides', items: fallback });
  }
}
