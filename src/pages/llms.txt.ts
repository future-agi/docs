import type { APIRoute } from 'astro';
import { isHiddenRoute } from '../lib/hidden-routes.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getModel } from '../lib/reference/load.mjs';
import { LANG_LABEL } from '../lib/reference/model.mjs';
import { lifecycleMenu, normalizeHref, type NavItem } from '../lib/navigation';

const SITE = 'https://docs.futureagi.com';
const DOCS_DIR = path.join(process.cwd(), 'src/pages/docs');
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
 * Generate /llms.txt — a concise, LLM-friendly overview of the documentation.
 * Follows the llms.txt specification: https://llmstxt.org
 *
 * The primary source is the lifecycle menu (src/lib/navigation.ts), so the
 * file follows the site's own structure: Home, Build (Omega), Test, Deploy,
 * Monitor, then Products and setup. Each menu item is a section, each tab a
 * sub-section, and every link carries its page description when it has one.
 * After the menu, any page under src/pages/docs the menu does not list is
 * appended under "Additional Pages", so nothing is left out.
 */
export const GET: APIRoute = async () => {
  const lines: string[] = [];
  const seen = new Set<string>();

  lines.push('# Future AGI Documentation');
  lines.push('');
  lines.push(
    '> Documentation for building, testing, deploying and monitoring AI agents. Omega is the open-source TypeScript framework for agents that work together (build and deploy). Future AGI is the platform that evaluates, simulates, observes and protects them (test, deploy, monitor). This site covers both, plus platform setup, Falcon AI, integrations, SDKs, the REST API and cookbooks.',
  );
  lines.push('');
  lines.push(
    'Pages are grouped by the agent lifecycle, the same way as the site menu. Pages under /docs/omega/ document Omega; every other page documents the Future AGI platform.',
  );
  lines.push('');

  for (const section of lifecycleMenu) {
    for (const item of section.items) {
      const tabs = item.tabs.filter((t) => t.groups.length > 0);
      if (!tabs.length) continue;
      lines.push(`## ${item.item}: ${item.description}`);
      lines.push('');
      for (const tab of tabs) {
        const multi = tab.groups.length > 1;
        const label = tab.source === 'omega' ? `${tab.tab} (Omega)` : tab.tab;
        if (!multi) {
          lines.push(`### ${label}`);
          lines.push('');
        }
        for (const group of tab.groups) {
          if (multi) {
            lines.push(`### ${label} / ${group.group}`);
            lines.push('');
          }
          await collectLinks(group.items, lines, seen);
          lines.push('');
        }
      }
    }
  }

  // Walk src/pages/docs and emit anything not already linked under
  // "Additional Pages". Pages added without a nav update surface here.
  const navHidden = await loadNavHiddenRoutes();
  const onDisk = await walkDocsPages(DOCS_DIR);
  const additional = onDisk
    .filter(({ href }) => {
      const norm = normalizeHref(href);
      return !seen.has(norm) && !navHidden.has(norm);
    })
    .sort((a, b) => a.href.localeCompare(b.href));

  if (additional.length > 0) {
    lines.push('## Additional Pages');
    lines.push('');
    for (const { href, title } of additional) {
      lines.push(`- [${title}](${SITE}${href})`);
    }
    lines.push('');
  }

  // API reference: one line per package (21k pages are too many to list), each with a Markdown twin.
  const refModel = getModel();
  if (!refModel.fixtures && refModel.packages.size > 0) {
    lines.push('## API Reference');
    lines.push('');
    lines.push(`Generated from source. Index of all packages: [reference llms.txt](${SITE}/reference/llms.txt). Add .md to any /reference URL for Markdown.`);
    lines.push('');
    for (const e of [...refModel.packages.values()].sort((a, b) => a.route.localeCompare(b.route))) {
      lines.push(`- [${e.pkg.name}](${SITE}${e.route}.md) (${LANG_LABEL[e.pkg.language]}): ${e.pkg.summary || ''}`);
    }
    lines.push('');
  }

  lines.push('## Per-Section LLMs Files');
  lines.push('');
  const topDirs = (await fs.readdir(DOCS_DIR, { withFileTypes: true }))
    .filter((e) => e.isDirectory() && !e.name.startsWith('[') && !e.name.startsWith('_'))
    .map((e) => e.name)
    .sort();
  for (const sec of topDirs) {
    lines.push(`- ${sec}: [llms.txt](${SITE}/docs/${sec}/llms.txt) · [llms-full.txt](${SITE}/docs/${sec}/llms-full.txt)`);
  }
  lines.push('');

  lines.push('## Full Documentation');
  lines.push('');
  lines.push(
    `For one page as Markdown, add \`.md\` to its address. For the complete documentation with all page content, see [llms-full.txt](${SITE}/llms-full.txt).`,
  );
  lines.push('');

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};

async function collectLinks(items: NavItem[], lines: string[], seen: Set<string>) {
  for (const item of items) {
    if (item.href && !isHiddenRoute(item.href)) {
      const h = normalizeHref(item.href);
      if (!seen.has(h)) {
        seen.add(h);
        const description = await readDescription(h);
        lines.push(`- [${item.title}](${SITE}${h})${description ? `: ${description}` : ''}`);
      }
    }
    if (item.items) {
      await collectLinks(item.items, lines, seen);
    }
  }
}

/** Frontmatter `description` of /docs/x (x.mdx, x.md, x/index.mdx or x/index.md). */
async function readDescription(href: string): Promise<string | null> {
  const rel = href.replace(/^\/docs\/?/, '');
  const base = rel ? path.join(DOCS_DIR, rel) : path.join(DOCS_DIR, 'index');
  const candidates = rel
    ? [`${base}.mdx`, `${base}.md`, path.join(base, 'index.mdx'), path.join(base, 'index.md')]
    : [`${base}.mdx`, `${base}.md`];
  for (const file of candidates) {
    try {
      const raw = await fs.readFile(file, 'utf8');
      const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      const m = fm?.[1].match(/^description:\s*(.+?)\s*$/m);
      return m ? yamlScalar(m[1]) || null : null;
    } catch {
      continue;
    }
  }
  return null;
}

async function walkDocsPages(
  dir: string,
  prefix = '/docs',
): Promise<{ href: string; title: string }[]> {
  const out: { href: string; title: string }[] = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walkDocsPages(full, `${prefix}/${entry.name}`)));
      continue;
    }
    if (!entry.name.endsWith('.mdx') && !entry.name.endsWith('.md')) continue;
    if (entry.name.startsWith('_')) continue;
    // Unlisted pages (empty Omega stubs) are built so links resolve, but not listed.
    if (await isUnlisted(full)) continue;
    const stem = entry.name.replace(/\.(mdx|md)$/, '');
    const href = stem === 'index' ? prefix : `${prefix}/${stem}`;
    if (isHiddenRoute(href)) continue;
    const title = await readTitle(full).catch(() => null);
    out.push({
      href,
      title: title || titlecase(stem === 'index' ? path.basename(prefix) : stem),
    });
  }
  return out;
}

async function readTitle(file: string): Promise<string | null> {
  const raw = await fs.readFile(file, 'utf8');
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const match = fm?.[1].match(/^title:\s*(.+?)\s*$/m);
  return match ? yamlScalar(match[1]) || null : null;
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

/** Frontmatter `unlisted: true`: built, but left out of the navigation, search and llms files. */
async function isUnlisted(file: string): Promise<boolean> {
  const raw = await fs.readFile(file, 'utf8').catch(() => '');
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return !!fm && /^unlisted:\s*true\s*$/m.test(fm[1]);
}

function titlecase(slug: string): string {
  return slug
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}
