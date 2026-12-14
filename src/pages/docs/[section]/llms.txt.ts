import type { APIRoute, GetStaticPaths } from 'astro';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isHiddenRoute } from '../../../lib/hidden-routes.mjs';

const SITE = 'https://docs.futureagi.com';
const DOCS_DIR = path.join(process.cwd(), 'src/pages/docs');

export const getStaticPaths: GetStaticPaths = async () => {
  const entries = await fs.readdir(DOCS_DIR, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('[') && !e.name.startsWith('_'))
    .map((e) => ({ params: { section: e.name } }));
};

export const GET: APIRoute = async ({ params }) => {
  const section = params.section!;
  const dir = path.join(DOCS_DIR, section);
  const pages = await walkSection(dir, `/docs/${section}`);
  pages.sort((a, b) => a.href.localeCompare(b.href));

  const lines: string[] = [
    `# Future AGI Documentation — ${section}`,
    '',
    `> Section index for /docs/${section} (${pages.length} pages). Full text for this section: [${section} llms-full.txt](${SITE}/docs/${section}/llms-full.txt). Site-wide index: [llms.txt](${SITE}/llms.txt).`,
    '',
  ];
  for (const p of pages) {
    lines.push(`- [${p.title}](${SITE}${p.href})${p.description ? `: ${p.description}` : ''}`);
  }
  lines.push('');
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};

async function walkSection(
  dir: string,
  prefix: string,
): Promise<{ href: string; title: string; description: string | null }[]> {
  const out: { href: string; title: string; description: string | null }[] = [];
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walkSection(full, `${prefix}/${entry.name}`)));
      continue;
    }
    if (!entry.name.endsWith('.mdx') && !entry.name.endsWith('.md')) continue;
    if (entry.name.startsWith('_')) continue;
    const raw = await fs.readFile(full, 'utf8').catch(() => '');
    const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    if (/^unlisted:\s*true\s*$/m.test(fm)) continue;
    const stem = entry.name.replace(/\.(mdx|md)$/, '');
    const href = stem === 'index' ? prefix : `${prefix}/${stem}`;
    if (isHiddenRoute(href)) continue;
    const title = fm.match(/^title:\s*['"]?([^'"\n]+)['"]?\s*$/m)?.[1]?.trim() || stem;
    const description = fm.match(/^description:\s*['"]?([^'"\n]+)['"]?\s*$/m)?.[1]?.trim() || null;
    out.push({ href, title, description });
  }
  return out;
}
