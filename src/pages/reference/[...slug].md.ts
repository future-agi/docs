/** Markdown twin of every reference page: '<route>.md'. */
import type { APIRoute } from 'astro';
import { getModel } from '../../lib/reference/load.mjs';
import { BASE } from '../../lib/reference/model.mjs';
import { markdownFor } from '../../lib/reference/markdown.mjs';

export function getStaticPaths() {
  const model = getModel();
  return [...model.routes.keys()].filter((r) => r !== BASE).map((route) => ({ params: { slug: route.slice(BASE.length + 1) }, props: { route } }));
}
export const GET: APIRoute = ({ props }) =>
  new Response(markdownFor(getModel(), props.route) ?? '', { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
