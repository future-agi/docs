/**
 * Compatibility copy for one release: the TypeScript symbol index at its v1
 * address. The search modal reads /reference/-/search/<lang>.json instead.
 */
import type { APIRoute } from 'astro';
import { getModel } from '../../lib/reference/load.mjs';
import { symbolRows } from '../../lib/reference/search.mjs';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(symbolRows(getModel(), 'typescript')), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
