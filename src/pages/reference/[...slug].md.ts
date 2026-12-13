/**
 * Markdown twin of every reference page ('<route>.md'), and a stub at every v1
 * '.md' address that moved (first line: 'Moved: <new twin URL>'). The site is
 * static, so there is no server-side 301 for these.
 */
import type { APIRoute } from 'astro';
import { getModel } from '../../lib/reference/load.mjs';
import { BASE } from '../../lib/reference/model.mjs';
import { legacyRoutes } from '../../lib/reference/routes.mjs';
import { legacyMarkdown, markdownFor } from '../../lib/reference/markdown.mjs';
import { isExcludedRoute } from '../../lib/excluded-routes.mjs';

export function getStaticPaths() {
  const model = getModel();
  const paths = [...model.routes.keys()].filter((r) => r !== BASE && !isExcludedRoute(r)).map((route) => ({ params: { slug: route.slice(BASE.length + 1) }, props: { route } }));
  for (const [from, to] of legacyRoutes(model)) {
    if (isExcludedRoute(from) || isExcludedRoute(to)) continue;
    paths.push({ params: { slug: from.slice(BASE.length + 1) }, props: { route: null, moved: to } });
  }
  return paths;
}
export const GET: APIRoute = ({ props }) =>
  new Response(props.moved ? legacyMarkdown(props.moved) : markdownFor(getModel(), props.route) ?? '', { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
