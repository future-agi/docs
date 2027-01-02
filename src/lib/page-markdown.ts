/**
 * The docs pages as plain Markdown, read from their MDX source: for /llms-full.txt (all pages in one file) and for the
 * Markdown version of each page ('<page>.md').
 */
import { isHiddenRoute } from './hidden-routes.mjs';
import { unlinkHiddenMarkdown } from './hidden-markdown.mjs';
import { omegaPublicationMarkdown } from './omega-publication.mjs';
import fs from 'fs/promises';
import path from 'path';
import { integrationDirectoryMarkdown } from './integrations.mjs';
import { simulateDeprecationMarkdown } from './simulate-deprecation.mjs';
import { mcpIdeTabsMarkdown } from './mcp-ide-tabs.mjs';
import { mapProse, mdxToMarkdown } from './mdx-markdown.ts';

export const SITE = 'https://docs.futureagi.com';
export const DOCS_DIR = path.join(process.cwd(), 'src/pages/docs');
const NAV_HIDDEN_FILE = path.join(process.cwd(), 'scripts/tools/nav-hidden.json');

/** Every page that has a Markdown version: all pages except hidden, unlisted and navigation-hidden ones, as in llms-full.txt. */
export async function markdownPages(): Promise<{ href: string; title: string }[]> {
  const navHidden = await navHiddenRoutes();
  return (await walkDocsPages(DOCS_DIR)).filter(({ href }) => !navHidden.has(href));
}

/** Pages that are published but not listed anywhere (scripts/tools/nav-hidden.json). */
async function navHiddenRoutes(): Promise<Set<string>> {
  try {
    const parsed = JSON.parse(await fs.readFile(NAV_HIDDEN_FILE, 'utf8')) as { hidden?: (string | { path?: string })[] };
    const routes = (parsed.hidden ?? []).map((entry) => (typeof entry === 'string' ? entry : entry?.path ?? ''));
    return new Set(routes.map((route) => route.replace(/\/+$/, '')).filter(Boolean));
  } catch {
    return new Set();
  }
}

/** One page as a Markdown file of its own: title, address, content. */
export async function pageMarkdown(href: string, title: string): Promise<string | null> {
  const content = await readPageContent(href);
  return content && `# ${title}\n\nURL: ${SITE}${href}\nAll pages: ${SITE}/llms.txt\n\n${withFullLinks(content, href)}\n`;
}

/** The text is read outside the site, so every link, image and link definition (not a footnote, `[^1]:`) names its host. */
function withFullLinks(markdown: string, href: string): string {
  return mapProse(markdown, (prose) =>
    prose.replace(/(\]\(\s*<?|^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*<?)([^)\s>]+)/gm, (all, before: string, target: string) =>
      /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target) || !URL.canParse(target, SITE + href) ? all : before + new URL(target, SITE + href).href,
    ),
  );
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
  const raw = await fs.readFile(file, 'utf-8');
  // In quotes, a title may hold the other kind of quote: "Analysis doesn't finish"
  const match = raw.match(/^title:[ \t]*(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\n]|'')*)'|([^'"\n].*?))[ \t]*$/m);
  if (!match) return null;
  return (match[1]?.replace(/\\(["\\])/g, '$1') ?? match[2]?.replace(/''/g, "'") ?? match[3]).trim() || null;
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

export async function readPageContent(href: string): Promise<string | null> {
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
      return unlinkHiddenMarkdown(withLead(raw, bodyMarkdown(raw)), href);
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

/** The page without its frontmatter. Components whose text is not in the page's source bring it from where it is kept. */
function bodyMarkdown(raw: string): string {
  const kept: string[] = [];
  const keep = (markdown: string) => `%%KEEP${kept.push(markdown) - 1}%%`;
  const body = raw
    .replace(/^---[\s\S]*?---\s*/, '')
    .replace(/<OmegaPublication\s+section="(prerequisite|gateway)"\s*\/>/g, (_m, section: string) => keep(omegaPublicationMarkdown(section)))
    .replace(/<IntegrationDirectory\s*\/>/g, () => keep(integrationDirectoryMarkdown()))
    .replace(/<MCPIDETabs\s*\/>/g, () => keep(mcpIdeTabsMarkdown()))
    .replace(/<PricingCalculator\s*\/>/g, () => keep(`[Open the calculator](${SITE}/docs/billing/reference/pricing)`))
    .replace(/<SimulateDeprecation\s*\/>/g, () => `\n\n${keep(simulateDeprecationMarkdown(SITE))}\n\n`)
    // The paired form keeps its extra sentence after the shared text
    .replace(/<SimulateDeprecation\s*>([\s\S]*?)<\/SimulateDeprecation>/g,
      (_m, extra: string) => `\n\n${keep(`${simulateDeprecationMarkdown(SITE)}> ${extra.trim()}`)}\n\n`);
  return mdxToMarkdown(body).replace(/%%KEEP(\d+)%%/g, (_m, i: string) => kept[Number(i)]).trim();
}
