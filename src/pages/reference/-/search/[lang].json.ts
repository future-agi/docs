/** The symbol search index of one interface: loaded by the search modal the first time it searches that interface. */
import type { APIRoute } from 'astro';
import { getModel } from '../../../../lib/reference/load.mjs';
import { SEARCH_LANGS, symbolRows } from '../../../../lib/reference/search.mjs';
import { packIndex } from '../../../../lib/reference/rank.mjs';

export function getStaticPaths() {
  const langs = new Set([...getModel().packages.values()].map((e) => e.pkg.language));
  return SEARCH_LANGS.filter((l) => langs.has(l)).map((lang) => ({ params: { lang } }));
}
export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(packIndex(symbolRows(getModel(), params.lang))), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
