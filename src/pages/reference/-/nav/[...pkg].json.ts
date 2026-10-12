/**
 * /reference/-/nav/<language>/<package>.json: the sidebar module list of a large
 * package ({ html: "<li>…</li>" }), fetched once per package by
 * src/scripts/reference-ui.js instead of being inlined into each of its pages.
 * See INLINE_MODULES in src/lib/reference/sidebar.mjs.
 */
import { getModel } from '../../../../lib/reference/load.mjs';
import { BASE } from '../../../../lib/reference/model.mjs';
import { INLINE_MODULES, moduleNavHtml } from '../../../../lib/reference/sidebar.mjs';

export function getStaticPaths() {
  const model = getModel();
  return [...model.packages.values()]
    .filter((e) => e.modules.length > INLINE_MODULES)
    .map((e) => ({ params: { pkg: e.route.slice(BASE.length + 1) }, props: { id: e.pkg.id } }));
}

export function GET({ props }: { props: { id: string } }) {
  return new Response(JSON.stringify({ html: moduleNavHtml(getModel(), props.id) }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
