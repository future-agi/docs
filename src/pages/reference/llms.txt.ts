/** llms.txt for the reference: packages with .md links (LangChain style). */
import type { APIRoute } from 'astro';
import { getModel } from '../../lib/reference/load.mjs';
import { llmsTxt } from '../../lib/reference/markdown.mjs';

export const GET: APIRoute = () => new Response(llmsTxt(getModel()), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
