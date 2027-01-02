/**
 * The Markdown version of every docs page, at '<page>.md': for "Copy page", and for AI tools that read the docs. Hidden and
 * unlisted pages have none. '/docs' itself is in 'src/pages/docs.md.ts', and the reference pages have their own
 * ('src/pages/reference/[...slug].md.ts').
 */
import type { APIRoute } from 'astro';
import { markdownPages, pageMarkdown } from '../../lib/page-markdown';

export async function getStaticPaths() {
  return (await markdownPages())
    .filter(({ href }) => href !== '/docs')
    .map(({ href, title }) => ({ params: { page: href.slice('/docs/'.length) }, props: { href, title } }));
}

export const GET: APIRoute = async ({ props }) =>
  new Response((await pageMarkdown(props.href, props.title)) ?? `# ${props.title}\n`, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
