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
 *             is_valid(raise_exception=True) / raise ValidationError -> 400; any other
 *             `raise X(...)`: DRF's exception classes by their status (LIBRARY_EXCEPTIONS), and a
 *             backend class by its `status_code` attribute, read from the class or a base class
 *             (tfc/ee_gating.py FeatureUnavailable -> 402, which custom_exception_handler answers).
 * A raised code is "swallowed" when the line, or a call on the way to it, sits in a `try:` whose
 * first handler for that exception (by name, a base class name, or a broad `except Exception`) does
 * not re-raise it: the view then answers with whatever that handler returns, which the scan reads
 * separately. The functions the handler calls are read too (scanHandler), so a helper's not_found
 * counts.
 *
 * Launch-review finding (r4 docs r3 verify2, P3): check_ee_feature raises FeatureUnavailable (402)
 * through _raise_denied; the scan modelled only returned responses and 404/400 raises, so seven
 * pages whose handlers call it did not have to name 402. update-label's handler has
 * `except FeatureUnavailable: raise` before its `except Exception`, so the 402 is sent, not swallowed.
 */
import { classBases, classMethods } from './python-source.mjs';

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

// rest_framework/exceptions.py classes (and Django's PermissionDenied, which DRF answers with 403)
// by the status DRF's exception handler answers with. Http404, NotFound and ValidationError are RAISED.
export const LIBRARY_EXCEPTIONS = Object.freeze({
  APIException: 500, ParseError: 400, AuthenticationFailed: 401, NotAuthenticated: 401, PermissionDenied: 403,
  MethodNotAllowed: 405, NotAcceptable: 406, UnsupportedMediaType: 415, Throttled: 429,
});
const IN_RAISED = new Set(['Http404', 'NotFound', 'ValidationError']);

const indent = (l) => /^\s*/.exec(l)[0].length;

/** A method's source from its `def` line on (its decorators dropped). */
export function bodyOf(methodSource) {
  const at = methodSource.search(/^\s*(?:async\s+)?def\s/m);
  return at < 0 ? methodSource : methodSource.slice(at);
}
const code = (l) => l.replace(/#.*$/, '');

const reraises = (lines, k) => {
  const as = /\bas\s+(\w+)\s*:/.exec(lines[k])?.[1];
  const body = lines.slice(k + 1).find((x) => x.trim());
  return Boolean(body) && (/^\s*raise\s*$/.test(code(body)) || (as && new RegExp(`^\\s*raise\\s+${as}\\s*$`).test(code(body))));
};

/**
 * Whether line `i` of `lines` is inside a try whose first handler for `caught` (a handler naming it,
 * or a broad `except Exception` / bare `except`) answers instead of re-raising it.
 */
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
      if (caught.test(h) || /^\s*except\s*(?::|(?:Exception|BaseException)\b)/.test(h)) return !reraises(lines, k);
    }
  }
  return false;
}

/**
 * The lines of a `def` header (the signature, over one or more lines), which hold parameter defaults
 * such as build_error_envelope's `status_code: int = status.HTTP_400_BAD_REQUEST`: a default is not
 * a response the function sends.
 */
export function headerLines(lines) {
  const out = new Set();
  const start = lines.findIndex((l) => /^\s*(?:async\s+)?def\s/.test(l));
  if (start < 0) return out;
  let depth = 0;
  for (let i = start; i < lines.length; i++) {
    const l = code(lines[i]);
    out.add(i);
    depth += (l.match(/[([{]/g) || []).length - (l.match(/[)\]}]/g) || []).length;
    if (depth <= 0 && /:\s*$/.test(l)) break;
  }
  return out;
}

/**
 * The status a raised class answers with, and the names an `except` can catch it by: { code, names }
 * or null. A DRF class by LIBRARY_EXCEPTIONS; a backend class (resolveClass, python-calls.mjs) by its
 * class-level `status_code`, or its bases' (to `depth` levels).
 */
export function raisedStatus(name, at, callerSource, resolveClass, depth = 4) {
  if (name in LIBRARY_EXCEPTIONS) return { code: LIBRARY_EXCEPTIONS[name], names: [name] };
  const cls = resolveClass ? resolveClass(name, at, callerSource) : null;
  if (!cls) return null;
  const m = /^ {4}status_code\s*=\s*(?:(?:[\w.]*\.)?HTTP_(\d{3})_\w*|(\d{3})\b)/m.exec(cls.source);
  if (m) return { code: Number(m[1] ?? m[2]), names: [name] };
  if (depth <= 0) return null;
  for (const base of classBases(cls.source)) {
    const r = raisedStatus(base, cls.file, cls.source, resolveClass, depth - 1);
    if (r) return { code: r.code, names: [name, ...r.names] };
  }
  return null;
}

const caughtBy = (names) => new RegExp(String.raw`\b(?:${[...new Set([...names, 'APIException'])].join('|')})\b`);

/**
 * Read one function's text. `sites` are the call sites on the way here ({ lines, i }), each of
 * which may sit in a try whose handler catches what this text raises.
 */
function scanText(text, out, sites = [], at = '', resolveClass = null) {
  const lines = text.split('\n');
  const header = headerLines(lines);
  const raised = (i, codeNo, caught) => {
    const lost = swallowed(lines, i, caught) || sites.some((s) => swallowed(s.lines, s.i, caught));
    (lost ? out.swallowed : out.sends).add(codeNo);
  };
  lines.forEach((raw, i) => {
    const l = code(raw);
    if (!l.trim()) return;
    for (const [re, codes] of RETURNED) if (re.test(l)) codes.forEach((c) => out.sends.add(c));
    if (header.has(i)) return;
    for (const m of l.matchAll(/\bHTTP_(\d{3})_[A-Z_]+/g)) out.sends.add(Number(m[1]));
    for (const m of l.matchAll(/\bstatus(?:_code)?\s*=\s*(\d{3})\b/g)) out.sends.add(Number(m[1]));
    for (const r of RAISED) if (r.re.test(l)) raised(i, r.code, r.caught);
    const m = /\braise\s+(?:\w+\.)*(\w+)\b(?!\.)/.exec(l);
    if (m && !IN_RAISED.has(m[1])) {
      const r = raisedStatus(m[1], at, text, resolveClass);
      if (r) raised(i, r.code, caughtBy(r.names));
    }
  });
}

// DRF mixin handlers a view may call as self.<name>(...) without defining them (rest_framework/mixins.py):
// get_object() raises Http404, serializer.is_valid(raise_exception=True) raises ValidationError.
const DRF_MIXIN_CODES = { create: [400], update: [400, 404], partial_update: [400, 404], retrieve: [404], destroy: [404], list: [] };

/**
 * { sends: [codes], swallowed: [codes], partial } for a handler, given its own source and its
 * class's source (for self.helper() calls). Only the code from the `def` line on is read: the
 * decorators above it declare responses (`HTTP_404_NOT_FOUND: X`), which is not sending them. A code
 * in both lists is sent on some path. `partial`: the handler validates with partial=True, so no body
 * field is required.
 *
 * The calls the handler makes are read too, to `depth` levels (default 5): methods of its class
 * called as self.name(...), and, with `resolve` (python-calls.mjs functionResolver) and the
 * handler's `file`, module-level functions of the backend it calls by name, in the same module or
 * imported from another; with `resolveClass` (python-calls.mjs classResolver), the status of a
 * backend exception class a callee raises. A raised code inside a call made within a try whose
 * handler catches it (and does not re-raise) is swallowed; a returned response is the callee's
 * return value, which the handler passes on.
 */
export function scanHandler(handlerSource, classSource = '', opts = {}) {
  const { resolve = null, resolveClass = null, file = '', depth = 5 } = opts;
  handlerSource = bodyOf(handlerSource);
  const out = { sends: new Set(), swallowed: new Set() };
  const methods = new Map(classMethods(classSource || '').map((m) => [m.name, m.source]));
  const byCode = new Map(RAISED.map((r) => [r.code, r.caught]));
  const seen = new Set();
  const walk = (source, at, sites, level) => {
    scanText(source, out, sites, at, resolveClass);
    if (level >= depth) return;
    const lines = source.split('\n');
    lines.forEach((raw, i) => {
      const l = code(raw);
      const here = [...sites, { lines, i }];
      for (const m of l.matchAll(/\bself\.(\w+)\(/g)) {
        const src = methods.get(m[1]);
        if (!src && level === 0 && DRF_MIXIN_CODES[m[1]] && !seen.has(`self.${m[1]}`)) {
          seen.add(`self.${m[1]}`);
          for (const c of DRF_MIXIN_CODES[m[1]]) {
            const lost = here.some((s) => swallowed(s.lines, s.i, byCode.get(c)));
            (lost ? out.swallowed : out.sends).add(c);
          }
          continue;
        }
        if (!src || seen.has(`self.${m[1]}`)) continue;
        seen.add(`self.${m[1]}`);
        walk(bodyOf(src), at, here, level + 1);
      }
      if (!resolve) return;
      for (const m of l.matchAll(/(?<![\w.])([A-Za-z_]\w*)\(/g)) {
        const fn = resolve(m[1], at, source);
        if (!fn || seen.has(`${fn.file}:${m[1]}`)) continue;
        seen.add(`${fn.file}:${m[1]}`);
        walk(bodyOf(fn.source), fn.file, here, level + 1);
      }
    });
  };
  walk(handlerSource, file, [], 0);
  for (const c of out.sends) out.swallowed.delete(c);
  return {
    sends: [...out.sends].sort((a, b) => a - b),
    swallowed: [...out.swallowed].sort((a, b) => a - b),
    partial: /\bpartial\s*=\s*True\b|\[["']partial["']\]\s*=\s*True\b/.test(handlerSource),
  };
}
