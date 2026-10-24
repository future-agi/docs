/**
 * The code examples of an API endpoint page (fenced blocks other than JSON) use only the parameters and
 * keys the page documents (DOCS-API-SWEEP fix round 2 after ruling 138; the f1-g plants of fix round 1
 * of the r77 verify, carried as KNOWN GAP until now: no check read code examples).
 *
 *   - a query parameter in a URL to the page's own endpoint (`...?run_test_name=x&order=oldest`), or a key
 *     of a `params={...}` / `params: {...}` literal, must be a query parameter the page documents (Try it's
 *     parameters or a <ParamField query="x">);
 *   - a response key an example reads (`data["eval_outputs"]`, `call.get("reason")`, `const { eval_results }
 *     = data.result`) must be a name the page documents outside its code examples: a field's name, a key of
 *     its response example or a JSON block, or a code span in its prose. The envelope keys `status` and
 *     `result` are always documented.
 *
 * Which keys the backend really sends is the contract check's (the response example and the Response
 * section are compared with the backend); this check only ties the examples to the page, so an example
 * cannot name a parameter or a key the page never documents.
 */

const JSON_LANG = /^(?:json|jsonc)$/i;
const FENCE = /```(\w*)[^\n]*\n([\s\S]*?)```/g;

/** The fenced blocks of a page source: [{ lang, code, line }]. */
export function fencedBlocks(source) {
  return [...String(source).matchAll(FENCE)].map((m) => ({ lang: m[1] || '', code: m[2], line: String(source).slice(0, m.index).split('\n').length }));
}

/** The keys of a JSON-like value, at every depth. */
function valueKeys(v, out = new Set()) {
  if (Array.isArray(v)) for (const x of v) valueKeys(x, out);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.add(k); valueKeys(x, out); }
  return out;
}

/**
 * Every name the page documents outside its code examples: field names (each part), prose code spans,
 * the keys of its JSON blocks and of its response example (`example`: readPageContract's evaluated
 * responseExample value), and the envelope. (A bare `word:` in the page, a frontmatter key or a JSX
 * attribute, is no documented key.)
 */
export function documentedNames(source, example = undefined) {
  const names = new Set(['status', 'result']);
  const outside = String(source).replace(FENCE, ' ');
  for (const m of outside.matchAll(/<(?:ParamField|ResponseField)\b[^>]*?\b(?:name|body|query|path)="([^"]+)"/g)) for (const part of m[1].split('.')) names.add(part);
  for (const m of outside.matchAll(/`([A-Za-z_]\w*)`/g)) names.add(m[1]);
  for (const b of fencedBlocks(source)) {
    if (!JSON_LANG.test(b.lang)) continue;
    for (const m of b.code.matchAll(/"([A-Za-z_][\w-]*)"\s*:/g)) names.add(m[1]);
  }
  for (const k of valueKeys(example)) names.add(k);
  return names;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A matcher for URLs to `endpoint` ("/sdk/api/v1/simulation/runs/", "{id}" any segment), with a query. */
const endpointUrl = (endpoint) => new RegExp(String.raw`https?://[^\s"'\x60/]+${String(endpoint).split(/\{[^}]+\}/).map(esc).join(String.raw`[^/?\s"'\x60]+`)}\?([^\s"'\x60\\]+)`, 'g');

/**
 * Problems of one endpoint page: `page` is { rel, source, endpoint, query: [names], example } (readContractPages'
 * query and proseQuery joined, and its evaluated response example).
 */
export function codeExampleProblems({ rel, source, endpoint, query = [], example = undefined }) {
  const out = [];
  const q = new Set(query);
  const names = documentedNames(source, example);
  for (const b of fencedBlocks(source)) {
    if (JSON_LANG.test(b.lang)) continue;
    const at = `${rel}:${b.line}: the ${b.lang || 'code'} example`;
    const said = new Set();
    const say = (msg) => { if (!said.has(msg)) { said.add(msg); out.push(`${at} ${msg}`); } };
    if (endpoint) {
      for (const u of b.code.matchAll(endpointUrl(endpoint))) {
        for (const kv of u[1].split('&')) {
          let k = kv.split('=')[0];
          try { k = decodeURIComponent(k); } catch { /* keep it as written */ }
          if (k && !/[{}$]/.test(k) && !q.has(k)) say(`sends the query parameter ${k}, which the page does not document`);
        }
      }
    }
    for (const p of b.code.matchAll(/\bparams\s*[=:]\s*\{([^{}]*)\}/g)) {
      for (const k of p[1].matchAll(/["']([\w-]+)["']\s*:/g)) if (!q.has(k[1])) say(`sends the query parameter ${k[1]}, which the page does not document`);
    }
    const key = (k) => { if (!names.has(k)) say(`reads the key ${k}, which the page does not document`); };
    // A subscript of a value (`data["x"]`, `call["x"]`, `rows[0]["x"]`), not a list literal (`["x"]`).
    for (const k of b.code.matchAll(/(?<=[\w\])])\[\s*["']([A-Za-z_]\w*)["']\s*\]/g)) key(k[1]);
    for (const k of b.code.matchAll(/\.get\(\s*["']([A-Za-z_]\w*)["']/g)) key(k[1]);
    for (const d of b.code.matchAll(/\b(?:const|let|var)\s*\{([^}]*)\}\s*=/g)) {
      for (const k of d[1].split(',').map((x) => x.trim().split(/[:\s=]/)[0]).filter((x) => /^[A-Za-z_]\w*$/.test(x))) key(k);
    }
  }
  return out;
}
