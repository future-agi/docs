import type { APIRoute } from 'astro';
import { isHiddenRoute } from '../lib/hidden-routes.mjs';
import { allMenuPages } from '../lib/navigation';
import fs from 'fs';
import path from 'path';

/**
 * /search-data.json: every page the lifecycle menu lists (Future AGI platform
 * and Omega), with where it sits (menu item, tab, sidebar group), its
 * description and its h2/h3 headings. The search modal uses it when Pagefind
 * is not available (dev mode) and to label results.
 */
interface SearchEntry {
  title: string;
  href: string;
  /** Sidebar group. */
  group: string;
  /** Tab within the menu item. */
  tab: string;
  /** Menu item, e.g. "Test" or "Build". */
  item: string;
  lifecycle: string;
  source: 'platform' | 'omega';
  description: string;
  headings: string[];
}

function extractFrontmatter(content: string): { title?: string; description?: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const fm: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const [key, ...rest] = line.split(':');
    if (key && rest.length) {
      fm[key.trim()] = yamlScalar(rest.join(':'));
    }
  }
  return fm;
}

/**
 * A frontmatter scalar as YAML reads it: a double-quoted value is unescaped
 * (\" becomes "), a single-quoted one turns '' into ', a plain one is trimmed.
 * (Same rule as llms-full.txt's withLead; the pages' frontmatter is one line per key.)
 */
function yamlScalar(raw: string): string {
  const v = raw.trim();
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
    try {
      return JSON.parse(v);
    } catch {
      return v.slice(1, -1);
    }
  }
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

function extractHeadings(content: string): string[] {
  const headings: string[] = [];
  // Skip fenced code so `# comment` lines in samples are not read as headings.
  const prose = content.replace(/```[\s\S]*?```/g, '');
  const regex = /^#{2,3}\s+(.+)$/gm;
  let match;
  while ((match = regex.exec(prose)) !== null) {
    headings.push(match[1].trim());
  }
  return headings;
}

/** The source file of a page: /docs/x -> src/pages/docs/x.mdx, .md, x/index.mdx or x/index.md. */
function readSource(href: string): string | null {
  const rel = href.replace(/^\//, '').replace(/\/$/, '');
  const candidates = [`${rel}.mdx`, `${rel}.md`, `${rel}/index.mdx`, `${rel}/index.md`];
  for (const c of candidates) {
    const full = path.resolve('src/pages', c);
    try {
      if (fs.existsSync(full)) return fs.readFileSync(full, 'utf-8');
    } catch {}
  }
  return null;
}

export const GET: APIRoute = () => {
  const entries: SearchEntry[] = allMenuPages().filter((page) => !isHiddenRoute(page.href)).map((page) => {
    const content = readSource(page.href);
    const fm = content ? extractFrontmatter(content) : {};
    return {
      title: page.title,
      href: page.href,
      group: page.group,
      tab: page.tab,
      item: page.item,
      lifecycle: page.lifecycle,
      source: page.source,
      description: fm.description || '',
      headings: content ? extractHeadings(content) : [],
    };
  });
  return new Response(JSON.stringify(entries), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
