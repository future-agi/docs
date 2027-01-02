/** The Markdown version of the docs home page. All other pages: 'src/pages/docs/[...page].md.ts'. */
import type { APIRoute } from 'astro';
import { markdownPages, pageMarkdown } from '../lib/page-markdown';

export const GET: APIRoute = async () => {
  const home = (await markdownPages()).find(({ href }) => href === '/docs');
  return new Response((home && (await pageMarkdown(home.href, home.title))) || '', {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
};
