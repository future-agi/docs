import policy from '../../../src/data/omega-site-policy.json' with { type: 'json' };
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PAGES_DIR } from './routes.mjs';

export const sitePolicy = policy;
export const siteOwnedFiles = new Set(policy.siteOwnedPages.map((slug) => `${PAGES_DIR}/${slug}.mdx`));

/** Upstream may retire these pages; their site-owned bytes remain until the site edits them. */
export async function retainedSitePages(root, generatedSlugs) {
  const pages = [];
  for (const slug of policy.siteOwnedPages) {
    if (generatedSlugs.has(slug)) continue;
    const content = await readFile(path.join(root, PAGES_DIR, slug + '.mdx'), 'utf8');
    const title = /^title: (.+)$/m.exec(content)?.[1];
    pages.push({ slug, markdown: slug + '.md', title: title ? JSON.parse(title) : slug, content });
  }
  return pages;
}

export function addRetainedNavigation(navigation, retained) {
  if (retained.length === 0) return;
  const target = navigation.sections.find((section) => section.tab === 'Guides') ?? navigation.sections[0];
  target.groups.push({ group: 'Site-owned guides', items: retained.map((page) => ({ title: page.title, href: '/docs/omega/' + page.slug })) });
  for (const page of retained) navigation.listed.add(page.slug);
}
