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

export const SITE = 'https://docs.futureagi.com';
export const DOCS_DIR = path.join(process.cwd(), 'src/pages/docs');
const NAV_HIDDEN_FILE = path.join(process.cwd(), 'scripts/tools/nav-hidden.json');

/** Every page that has a Markdown version: all pages except hidden, unlisted and navigation-hidden ones, as in llms-full.txt. */
export async function markdownPages(): Promise<{ href: string; title: string }[]> {
  const navHidden = await navHiddenRoutes();
  return (await walkDocsPages(DOCS_DIR)).filter(({ href }) => !navHidden.has(href));
}

/** Pages that are published but not listed anywhere (scripts/tools/nav-hidden.json). */
export async function navHiddenRoutes(): Promise<Set<string>> {
  try {
    const parsed = JSON.parse(await fs.readFile(NAV_HIDDEN_FILE, 'utf8')) as { hidden?: (string | { path?: string })[] };
    const routes = (parsed.hidden ?? []).map((entry) => (typeof entry === 'string' ? entry : entry?.path ?? ''));
    return new Set(routes.map((route) => route.replace(/\/+$/, '')).filter(Boolean));
  } catch {
    return new Set();
  }
}

/**
 * One page as a Markdown file of its own: title, address, content. Links become full addresses, because the text is read
 * outside the site. Code stays as it is.
 */
export async function pageMarkdown(href: string, title: string): Promise<string | null> {
  const content = await readPageContent(href);
  if (!content) return null;
  const linked = splitCode(content).map((part, i) => (i % 2 ? part : readable(part, href))).join('');
  return `# ${title}\n\nURL: ${SITE}${href}\nAll pages: ${SITE}/llms.txt\n\n${linked}\n`;
}

/** Prose, code block, prose, ... A block ends with the same mark it began with, at least as long: ```` may hold ```. */
export function splitCode(markdown: string): string[] {
  const parts = [''];
  let open: string | null = null;
  for (const line of markdown.split(/(?<=\n)/)) {
    const mark = /^[\s>]*(`{3,}|~{3,})(.*)$/.exec(line.trimEnd());
    if (!open && mark && !(mark[1][0] === '`' && mark[2].includes('`'))) {
      open = mark[1];
      parts.push(line);
      continue;
    }
    parts[parts.length - 1] += line;
    if (open && mark && mark[1][0] === open[0] && mark[1].length >= open.length && !mark[2].trim()) {
      open = null;
      parts.push('');
    }
  }
  return parts;
}

const PARTS = new RegExp([
  // Inline code, to be left alone. It ends within its paragraph.
  /(?<!`)(`+)(?!`)(?:(?!\n\s*\n)[\s\S])*?(?<!`)\1(?!`)/,
  // Tags that only lay out the page
  /(?<layout><\/?(?:div|span|section|figure)\b(?:[^<>{}]|\{[^<>]*?\}(?=[\s>/]))*>)/,
  // The target of a link, an image, a link definition (not a footnote, `[^1]:`) or an HTML attribute
  /(?<before>\]\(\s*<?|^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*<?|\s(?:href|src|poster)=")(?<target>[^)\s>"]+)/,
].map(({ source }) => source).join('|'), 'gm');

/** Prose without layout tags, and with full links. */
function readable(prose: string, href: string): string {
  return prose
    .replace(PARTS, (all, ...rest) => {
      const { layout, before, target } = rest.at(-1) as Record<string, string | undefined>;
      if (layout) return '';
      if (!target || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target) || !URL.canParse(target, SITE + href)) return all;
      return `${before}${new URL(target, SITE + href).href}`;
    })
    .replace(/^[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n');
}

export async function walkDocsPages(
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

/** Where the `}` of the `{` at `start` is. Braces in strings do not count. */
function closingBrace(code: string, start: number): number {
  let depth = 0;
  for (let i = start; i < code.length; i++) {
    if (code[i] === '"' || code[i] === "'" || code[i] === '`') {
      const quote = code[i];
      for (i++; i < code.length && code[i] !== quote; i++) if (code[i] === '\\') i++;
    } else if (code[i] === '{') depth++;
    else if (code[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/** Replaces `<Name ... />`, also when an attribute holds a `>` or `/>`. */
function replaceTag(content: string, name: string, text: (attributes: string) => string): string {
  let out = '';
  let rest = content;
  for (let at = rest.search(new RegExp(`<${name}\\b`)); at >= 0; at = rest.search(new RegExp(`<${name}\\b`))) {
    let end = at + name.length + 1;
    while (end < rest.length && !rest.startsWith('/>', end)) {
      if (rest[end] === '{') {
        const close = closingBrace(rest, end);
        if (close < 0) break;
        end = close;
      } else if (rest[end] === '"') {
        const close = rest.indexOf('"', end + 1);
        if (close < 0) break;
        end = close;
      }
      end++;
    }
    if (!rest.startsWith('/>', end)) break; // not a tag of this form: the rules below strip it
    out += rest.slice(0, at) + text(rest.slice(at + name.length + 1, end));
    rest = rest.slice(end + 2);
  }
  return out + rest;
}

/** The code in `name={...}`. */
function attributeCode(attributes: string, name: string): string | undefined {
  const start = attributes.search(new RegExp(`\\b${name}=\\{`));
  if (start < 0) return undefined;
  const open = attributes.indexOf('{', start);
  const close = closingBrace(attributes, open);
  return close < 0 ? undefined : attributes.slice(open + 1, close);
}

/** An example in the page's source is JavaScript, written by us and run by the build anyway. Readers want JSON. */
function jsonOf(code: string | undefined): string | undefined {
  if (!code) return undefined;
  try {
    return JSON.stringify(new Function(`return (${code});`)(), null, 2);
  } catch {
    return undefined;
  }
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
  const park = (block: string) => `%%FENCE${fences.push(block) - 1}%%`;
  result = splitCode(result)
    .map((part, i) => (i % 2 ? part.replace(/^(\s*)([\s\S]*?)(\n?)$/, (_m, indent: string, code: string, end: string) => indent + park(code) + end) : part))
    .join('');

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

  // Keep the method, the path and both examples before ApiPlayground is stripped as self-closing
  result = replaceTag(result, 'ApiPlayground', (attrs) => {
    const method = attrs.match(/method=["']([^"']+)["']/)?.[1];
    const endpoint = attrs.match(/endpoint=["']([^"']+)["']/)?.[1];
    if (!method || !endpoint) return '';
    const baseUrl = attrs.match(/baseUrl=["']([^"']+)["']/)?.[1] ?? '';
    const status = attrs.match(/responseStatus=\{(\d+)\}/)?.[1];
    const example = (name: string, title: string) => {
      const json = jsonOf(attributeCode(attrs, name));
      return json ? `\n${title}:\n\n${park('```json\n' + json + '\n```')}\n` : '';
    };
    return `\n\`${method.toUpperCase()} ${baseUrl}${endpoint}\`\n${example('requestBody', 'Example request body')}${example('responseExample', `Example response${status ? ` (${status})` : ''}`)}`;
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
