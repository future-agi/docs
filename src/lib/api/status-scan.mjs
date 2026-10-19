/**
 * Which HTTP status codes a view handler's own code can answer with, read from its source text
 * (python-source.mjs; no Python is run). Used by the API checks so that a page names only status
 * codes the backend really sends: a declared response set is the author's claim, and a shared one
 * (`responses={200: X, **MODEL_HUB_ERROR_RESPONSES}`) lists 404 for views that never send it.
 *
 * Launch-review finding (r4 verify2, P2): nine dataset pages claimed 404 for a missing dataset or
 * column; in DeleteColumnView, UpdateColumnNameView and the rest, get_object_or_404 runs inside
 * `try: ... except Exception: return internal_server_error_response(...)`, so the Http404 becomes
 * a 500, while the swagger still lists 404 from the shared set.
 *
 * Producers (futureagi/tfc/utils/general_methods.py GeneralMethods and DRF):
 *   returned  bad_request / param_missing_response -> 400, not_found -> 404, too_many_requests -> 429,
 *             usage_limit_response -> 402, forbidden_response -> 403, unauthorized_response -> 401,
 *             internal_server_error_response -> 500, create_response -> 201, any HTTP_<code>_ constant
 *             or status=<code> literal -> <code>, dataset_add_refusal -> 429 and 503
 *             (model_hub/views/utils/dataset_limit.py)
 *   raised    get_object_or_404 / Http404 / NotFound / self.get_object() -> 404;
 *             is_valid(raise_exception=True) / raise ValidationError -> 400.
 * A raised code is "swallowed" when the line sits in a `try:` whose first matching handler is
 * `except Exception` (or a bare `except`) with no earlier handler for that exception: the view then
 * answers with whatever that handler returns, which the scan reads separately. Methods of the same
 * class called as `self.name(` are read too (one level), so a helper's not_found counts.
 */
import { classMethods } from './python-source.mjs';

const RETURNED = [
  [/\b(?:bad_request|param_missing_response)\(/, [400]],
  [/\bnot_found\(/, [404]],
  [/\btoo_many_requests\(/, [429]],
  [/\busage_limit_response\(/, [402]],
  [/\bforbidden_response\(/, [403]],
  [/\bunauthorized_response\(/, [401]],
  [/\binternal_server_error_response\(/, [500]],
  [/\bdataset_add_refusal\(/, [429, 503]],
  [/\bdataset_limit_check_failed_response\(/, [503]],
];
const RAISED = [
  { code: 404, re: /\bget_object_or_404\(|\braise\s+(?:\w+\.)*(?:Http404|NotFound)\b|\bself\.get_object\(\)/, caught: /\b(?:Http404|NotFound|APIException)\b/ },
  { code: 400, re: /\.is_valid\(\s*raise_exception\s*=\s*True|\braise\s+(?:serializers\.)?ValidationError\b/, caught: /\b(?:ValidationError|APIException)\b/ },
];

const indent = (l) => /^\s*/.exec(l)[0].length;

/** A method's source from its `def` line on (its decorators dropped). */
export function bodyOf(methodSource) {
  const at = methodSource.search(/^\s*(?:async\s+)?def\s/m);
  return at < 0 ? methodSource : methodSource.slice(at);
}
const code = (l) => l.replace(/#.*$/, '');

/** Whether line `i` of `lines` is inside a try whose first handler for `caught` is a broad one. */
export function swallowed(lines, i, caught) {
  let level = indent(lines[i]);
  for (let j = i - 1; j >= 0; j--) {
    const l = lines[j];
    if (!l.trim() || indent(l) >= level) continue;
    level = indent(l);
    if (!/^\s*try\s*:/.test(l)) continue;
    // The handlers of this try: `except` lines at its indentation after line i.
    for (let k = i + 1; k < lines.length; k++) {
      const h = lines[k];
      if (!h.trim()) continue;
      if (indent(h) < level) break;
      if (indent(h) > level) continue;
      if (!/^\s*except\b/.test(h)) { if (/^\s*(?:else|finally)\b/.test(h)) continue; break; }
      if (caught.test(h)) return false;
      if (/^\s*except\s*(?::|(?:Exception|BaseException)\b)/.test(h)) {
        const body = lines.slice(k + 1).find((x) => x.trim());
        return !(body && /^\s*raise\s*$/.test(code(body)));
      }
    }
  }
  return false;
}

function scanText(text, out, inheritSwallow = false) {
  const lines = text.split('\n');
  lines.forEach((raw, i) => {
    const l = code(raw);
    if (!l.trim()) return;
    for (const [re, codes] of RETURNED) if (re.test(l)) codes.forEach((c) => out.sends.add(c));
    for (const m of l.matchAll(/\bHTTP_(\d{3})_[A-Z_]+/g)) out.sends.add(Number(m[1]));
    for (const m of l.matchAll(/\bstatus(?:_code)?\s*=\s*(\d{3})\b/g)) out.sends.add(Number(m[1]));
    for (const r of RAISED) {
      if (!r.re.test(l)) continue;
      if (inheritSwallow || swallowed(lines, i, r.caught)) out.swallowed.add(r.code);
      else out.sends.add(r.code);
    }
  });
}

// DRF mixin handlers a view may call as self.<name>(...) without defining them (rest_framework/mixins.py):
// get_object() raises Http404, serializer.is_valid(raise_exception=True) raises ValidationError.
const DRF_MIXIN_CODES = { create: [400], update: [400, 404], partial_update: [400, 404], retrieve: [404], destroy: [404], list: [] };

/**
 * { sends: [codes], swallowed: [codes], partial } for a handler, given its own source and its
 * class's source (for self.helper() calls). Only the code from the `def` line on is read: the
 * decorators above it declare responses (`HTTP_404_NOT_FOUND: X`), which is not sending them. A code in both lists is sent on some path. `partial`:
 * the handler validates with partial=True, so no body field is required.
 */
export function scanHandler(handlerSource, classSource = '') {
  handlerSource = bodyOf(handlerSource);
  const out = { sends: new Set(), swallowed: new Set() };
  scanText(handlerSource, out);
  const methods = new Map(classMethods(classSource || '').map((m) => [m.name, m.source]));
  const lines = handlerSource.split('\n');
  const seen = new Set();
  lines.forEach((raw, i) => {
    for (const m of code(raw).matchAll(/\bself\.(\w+)\(/g)) {
      const src = methods.get(m[1]);
      if (!src && DRF_MIXIN_CODES[m[1]] && !seen.has(m[1])) {
        seen.add(m[1]);
        const lost = swallowed(lines, i, /$^/);
        for (const c of DRF_MIXIN_CODES[m[1]]) (lost ? out.swallowed : out.sends).add(c);
        continue;
      }
      if (!src || seen.has(m[1])) continue;
      seen.add(m[1]);
      const inner = { sends: new Set(), swallowed: new Set() };
      scanText(bodyOf(src), inner, swallowed(lines, i, /$^/));
      inner.sends.forEach((c) => out.sends.add(c));
      inner.swallowed.forEach((c) => out.swallowed.add(c));
    }
  });
  for (const c of out.sends) out.swallowed.delete(c);
  return {
    sends: [...out.sends].sort((a, b) => a - b),
    swallowed: [...out.swallowed].sort((a, b) => a - b),
    partial: /\bpartial\s*=\s*True\b|\[["']partial["']\]\s*=\s*True\b/.test(handlerSource),
  };
}
