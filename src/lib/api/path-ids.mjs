/**
 * Path parameters the handler looks up by (ruling 105, item 4): their description is generated from
 * the lookup, "The ID of the annotation queue.", in the ParamField and in its Try it twin. The lookup
 * is a code-cited fact in src/data/api/backend-evidence.json:
 *
 *   "pathIds": { "<param>": { "model": "AnnotationQueue", "why": "...", "kwarg"?: "dataset_id",
 *     "proof": [{ "file", "symbol", "needle" }, ...] } }
 *
 * One proof needle names the model (`queryset = AnnotationQueue.objects`, `get_object_or_404(Dataset,
 * id=dataset_id)`), and one carries the lookup: the parameter by name, `get_object(`, `lookup_field`
 * or a `pk=` filter. --git re-reads every needle in its symbol (api-contract-check checkEvidence), so
 * the sentence holds only while the handler still looks the parameter up as that model.
 *
 * Launch review (DOCS-API-SWEEP verify3 round 2, 2026-10-23, finding 4): datasets/add-empty-rows
 * path.id was cited to `id=uuid.uuid4(), dataset=dataset, order=max_order + 1 + i` (a new row's id);
 * six more pages cited `id=uuid.uuid4(),`, update-cell-value a column lookup, and the custom eval
 * config pages a body value. The sentences were true; the citations proved nothing about them.
 */

const MODEL = /^[A-Z][A-Za-z0-9]*$/;
const LOOKUP = (param) => new RegExp(String.raw`\b${param}\b|get_object\(|lookup_field|lookup_url_kwarg|\bpk\s*=`);

/** The path parameter names of an endpoint ("/x/{queue_id}/items/{item_id}/" -> [queue_id, item_id]). */
export const pathParams = (endpoint) => [...String(endpoint || '').matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);

/**
 * Problems with one page's pathIds entries (shape only; checkEvidence re-reads the proofs). `view`: the
 * page's backend-views.json entry. When DRF defines the handler (handlerFrom rest_framework: retrieve,
 * update, destroy) the lookup is DRF's get_object on the router's kwarg, the last path parameter, and
 * no needle of the backend's own code carries it; the model's needle is still required.
 */
export function checkPathIdEntries(rel, entries, endpoint, where = 'src/data/api/backend-evidence.json', view = null) {
  const out = [];
  const all = pathParams(endpoint);
  const params = new Set(all);
  for (const [param, e] of Object.entries(entries || {})) {
    const at = `${where}: ${rel} pathIds ${param}`;
    if (!params.has(param)) out.push(`${at}: the endpoint ${endpoint} has no path parameter ${param}`);
    if (!e || typeof e !== 'object') { out.push(`${at}: must be an object`); continue; }
    if (!MODEL.test(String(e.model || ''))) out.push(`${at}: model must be the class the handler looks the parameter up as (a CamelCase name)`);
    if (!e.why) out.push(`${at}: no why`);
    const needles = (Array.isArray(e.proof) ? e.proof : []).map((p) => String(p?.needle || ''));
    if (!needles.length) { out.push(`${at}: no proof`); continue; }
    if (MODEL.test(String(e.model || '')) && !needles.some((n) => new RegExp(String.raw`\b${e.model}\b`).test(n))) out.push(`${at}: no proof needle names ${e.model} (cite the queryset or the lookup that names the model)`);
    const drfLookup = view?.handlerFrom === 'rest_framework' && param === all[all.length - 1];
    // `kwarg`: the name the handler gives the parameter (`def post(self, request, dataset_id)` for the
    // page's {id}); a needle must show the handler taking it.
    const kwarg = e.kwarg || param;
    if (e.kwarg && !needles.some((n) => new RegExp(String.raw`\bdef\s+\w+\([^)]*\b${e.kwarg}\b`).test(n))) out.push(`${at}: kwarg ${e.kwarg} needs a needle with the handler's def line that takes it`);
    if (!drfLookup && !needles.some((n) => LOOKUP(kwarg).test(n))) out.push(`${at}: no proof needle carries the lookup (the parameter by name, get_object(, lookup_field or a pk= filter)`);
  }
  return out;
}

/** Map(slot -> { pathId: model }) for a page: the ParamField slot and its Try it twin. */
export function pathIdFacts(entries) {
  const out = new Map();
  for (const [param, e] of Object.entries(entries || {})) {
    if (!MODEL.test(String(e?.model || ''))) continue;
    out.set(`path.${param}`, { pathId: e.model });
    out.set(`tryit.path.${param}`, { pathId: e.model });
  }
  return out;
}
