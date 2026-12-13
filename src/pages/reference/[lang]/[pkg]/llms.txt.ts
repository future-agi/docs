/** '<package>/llms.txt': every symbol's Markdown twin with a one-line summary, by topic. */
import type { APIRoute } from 'astro';
import { getModel } from '../../../../lib/reference/load.mjs';
import { packageLlmsTxt } from '../../../../lib/reference/markdown.mjs';
import { isExcludedRoute } from '../../../../lib/excluded-routes.mjs';

export function getStaticPaths() {
  return [...getModel().packages.values()].filter((e) => !isExcludedRoute(e.route)).map((e) => ({ params: { lang: e.pkg.language, pkg: e.route.split('/').pop() }, props: { id: e.pkg.id } }));
}
export const GET: APIRoute = ({ props }) => {
  const model = getModel();
  return new Response(packageLlmsTxt(model, model.packages.get(props.id)), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
