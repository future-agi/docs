/** Identifier index for the search modal: loaded on the first search, ranked in the browser. */
import type { APIRoute } from 'astro';
import { getModel } from '../../lib/reference/load.mjs';
import { symbolRows } from '../../lib/reference/search.mjs';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(symbolRows(getModel())), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
