import type { APIRoute } from 'astro';
import { isHiddenRoute } from '../lib/hidden-routes.mjs';
import { unlinkHiddenMarkdown } from '../lib/hidden-markdown.mjs';
import { omegaPublicationMarkdown } from '../lib/omega-publication.mjs';
import fs from 'fs/promises';
import path from 'path';
import { allMenuPages, normalizeHref } from '../lib/navigation';
import { integrationDirectoryMarkdown } from '../lib/integrations.mjs';
import { simulateDeprecationMarkdown } from '../lib/simulate-deprecation.mjs';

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
  const raw = await fs.readFile(file, 'utf-8');
  const match = raw.match(/^title:\s*['"]?([^'"\n]+)['"]?\s*$/m);
  return match ? match[1].trim() : null;
}

/** Frontmatter `unlisted: true`: built, but left out of the navigation, search and llms files. */
async function isUnlisted(file: string): Promise<boolean> {
  const raw = await fs.readFile(file, 'utf-8').catch(() => '');
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return !!fm && /^unlisted:\s*true\s*$/m.test(fm[1]);
}

function titlecase(slug: string): string {
  return slug
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

async function readPageContent(href: string): Promise<string | null> {
  // /docs/foo/bar → src/pages/docs/foo/bar.mdx or .../bar/index.mdx
  const relativePath = href.replace(/^\/docs\/?/, '');

  const candidates = relativePath
    ? [
        path.join(DOCS_DIR, `${relativePath}.mdx`),
        path.join(DOCS_DIR, `${relativePath}/index.mdx`),
        path.join(DOCS_DIR, `${relativePath}.md`),
        path.join(DOCS_DIR, `${relativePath}/index.md`),
      ]
    : [path.join(DOCS_DIR, 'index.mdx')];

  for (const filePath of candidates) {
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      return unlinkHiddenMarkdown(withLead(raw, stripFrontmatterAndImports(raw)), href);
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * The page's lead (frontmatter `description`, which the layout shows under the title) as the
 * first line of its content, unless the body already opens with it (`descriptionInBody`) or
 * it only restates the title (`hideDescription`).
 */
function withLead(raw: string, content: string): string {
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  if (/^(descriptionInBody|hideDescription):\s*true\s*$/m.test(fm)) return content;
  const quoted = fm.match(/^description:\s*"((?:[^"\\]|\\.)*)"\s*$/m);
  let lead: string | undefined;
  if (quoted) {
    try {
      lead = JSON.parse(`"${quoted[1]}"`);
    } catch {
      lead = quoted[1];
    }
  } else {
    lead = fm.match(/^description:\s*'?(.+?)'?\s*$/m)?.[1];
  }
  return lead ? `> ${lead.trim()}\n\n${content}` : content;
}

function stripFrontmatterAndImports(content: string): string {
  // Remove frontmatter
  let result = content.replace(/^---[\s\S]*?---\s*/, '');

  // Turn Mermaid components into fenced blocks so the diagram source survives
  // the JSX stripping below
  result = result.replace(/<Mermaid\s+chart=\{`([\s\S]*?)`\}\s*\/>/g, (_m, chart: string) => {
    return '\n```mermaid\n' + chart.trim() + '\n```\n';
  });

  // Preserve the same receipted text as the HTML page before stripping JSX/imports.
  result = result.replace(/<OmegaPublication\s+section="(prerequisite|gateway)"\s*\/>/g,
    (_m, section: string) => omegaPublicationMarkdown(section));

  // Park fenced code so the prose rules below can't edit sample code
  const fences: string[] = [];
  result = result.replace(/```[\s\S]*?```/g, (block) => {
    fences.push(block);
    return `%%FENCE${fences.length - 1}%%`;
  });

  // Remove MDX import statements
  result = result.replace(/^import\s+.*$/gm, '');

  // The integrations overview is rendered from shared data rather than MDX prose.
  result = result.replace(/<IntegrationDirectory\s*\/>/g, () => integrationDirectoryMarkdown());

  // Keep the Simulate deprecation notice: the component's text is not in the MDX, so the generic strip
  // below would drop it. The paired form keeps its extra sentence after the shared text.
  result = result.replace(/<SimulateDeprecation\s*\/>/g, () => simulateDeprecationMarkdown(SITE));
  result = result.replace(
    /<SimulateDeprecation\s*>([\s\S]*?)<\/SimulateDeprecation>/g,
    (_m, extra: string) => `${simulateDeprecationMarkdown(SITE)}> ${extra.trim()}\n`,
  );

  // Keep the method and path before ApiPlayground is stripped as self-closing
  result = result.replace(/<ApiPlayground\b([^>]*?)\/>/g, (_m, attrs: string) => {
    const method = attrs.match(/method=["']([^"']+)["']/)?.[1];
    const endpoint = attrs.match(/endpoint=["']([^"']+)["']/)?.[1];
    if (!method || !endpoint) return '';
    const baseUrl = attrs.match(/baseUrl=["']([^"']+)["']/)?.[1] ?? '';
    return `\n\`${method.toUpperCase()} ${baseUrl}${endpoint}\`\n`;
  });

  // Render ParamField / ResponseField as named rows; the strip below drops attributes
  result = result.replace(
    /<(ParamField|ResponseField)\b([^>]*?)>/g,
    (_m, _tag: string, attrs: string) => {
      const name = attrs.match(/(?:name|path|query|header|body)=["']([^"']+)["']/)?.[1];
      if (!name) return '';
      const type = attrs.match(/type=["']([^"']+)["']/)?.[1];
      const meta = [type, /\brequired\b/.test(attrs) ? 'required' : null]
        .filter(Boolean)
        .join(', ');
      return `\n- \`${name}\`${meta ? ` (${meta})` : ''} — `;
    },
  );
  result = result.replace(/<\/(?:ParamField|ResponseField)>/g, '');

  // Iteratively strip JSX tags (handles nesting)
  let prev = '';
  while (prev !== result) {
    prev = result;
    // Self-closing tags: <Component ... />
    result = result.replace(/<[A-Z]\w*[^>]*\/>/g, '');
    // Opening/closing paired tags — keep children
    result = result.replace(/<([A-Z]\w*)[^>]*>([\s\S]*?)<\/\1>/g, '$2');
    // Opening/closing lowercase tags like <hr />, <br />
    result = result.replace(/<(?:hr|br)\s*\/?>/gi, '');
  }

  // Remove leftover standalone closing tags
  result = result.replace(/<\/[A-Z]\w*>/g, '');
  // Remove leftover standalone opening tags (unclosed)
  result = result.replace(/<[A-Z]\w*[^>]*>/g, '');

  // Pull each parameter's description up onto its own row
  result = result.replace(/ — \s*\n\s+/g, ' — ');

  // Clean up excessive blank lines
  result = result.replace(/\n{3,}/g, '\n\n');

  result = result.replace(/%%FENCE(\d+)%%/g, (_m, i: string) => fences[Number(i)]);

  return result.trim();
}
