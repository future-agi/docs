import type { APIRoute } from 'astro';
import { isHiddenRoute } from '../lib/hidden-routes.mjs';
import fs from 'fs/promises';
import path from 'path';
import { allMenuPages, normalizeHref } from '../lib/navigation';
import { DOCS_DIR, SITE, readPageContent, walkDocsPages } from '../lib/page-markdown';

const NAV_HIDDEN_FILE = path.join(process.cwd(), 'scripts/tools/nav-hidden.json');

async function loadNavHiddenRoutes(): Promise<Set<string>> {
  try {
    const raw = await fs.readFile(NAV_HIDDEN_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { hidden?: { path?: string }[] };
    return new Set((parsed.hidden ?? []).map((e) => normalizeHref(String(e?.path ?? ''))).filter(Boolean));
  } catch {
    return new Set();
  }
}

/**
 * Generate /llms-full.txt — full documentation content for LLMs.
 * Strips frontmatter and imports, keeps markdown prose and code blocks.
 */
export const GET: APIRoute = async () => {
  const lines: string[] = [];

  lines.push('# Future AGI Documentation (Full)');
  lines.push('');
  lines.push('> Complete documentation content for building, testing, deploying and monitoring AI agents: Omega, the open-source TypeScript framework for agents that work together (pages under /docs/omega/), and Future AGI, the platform that evaluates, simulates, observes and protects them (every other page).');
  lines.push('');

  // Primary source: the lifecycle menu, in menu order (Home, Build, Test,
  // Deploy, Monitor, then Products and setup). Each page says where it sits.
  const seen = new Set<string>();
  for (const page of allMenuPages()) {
    const href = normalizeHref(page.href);
    if (seen.has(href) || isHiddenRoute(href)) continue;
    const content = await readPageContent(href);
    if (!content) continue;
    seen.add(href);

    lines.push(`---`);
    lines.push('');
    lines.push(`## ${page.title === 'Overview' ? `${page.tab} overview` : page.title}`);
    lines.push(`URL: ${SITE}${href}`);
    lines.push(`Section: ${page.item} / ${page.tab}${page.group && page.group !== page.tab ? ` / ${page.group}` : ''}${page.source === 'omega' ? ' (Omega)' : ''}`);
    lines.push('');
    lines.push(content);
    lines.push('');
  }

  // Sweep src/pages/docs for any .mdx pages not already emitted. Cookbook
  // entries, release notes, FAQs, and pages added without a navigation
  // update get their full content included automatically.
  const navHidden = await loadNavHiddenRoutes();
  const onDisk = await walkDocsPages(DOCS_DIR);
  const additional = onDisk
    .filter(({ href }) => {
      const norm = normalizeHref(href);
      return !seen.has(norm) && !navHidden.has(norm);
    })
    .sort((a, b) => a.href.localeCompare(b.href));

  for (const { href, title } of additional) {
    const content = await readPageContent(href);
    if (!content) continue;
    lines.push(`---`);
    lines.push('');
    lines.push(`## ${title}`);
    lines.push(`URL: ${SITE}${href}`);
    lines.push('');
    lines.push(content);
    lines.push('');
  }

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
