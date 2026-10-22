/**
 * The request body keys a custom validated handler reads after validation (backend-views.json
 * `bodyContract`). A serializer describes what DRF accepts; this second contract describes what the
 * handler consumes, so a field the serializer accepts and the handler drops is named on the page
 * (CreateEmptyDatasetView.row, the run-prompt sampling fields). Read as text; no Python is run.
 *
 * Conservative. Where the reader cannot prove which keys are consumed, it claims nothing:
 *   - the whole validated mapping, or the bare request, handed to another function or serializer
 *     (`helper(data)`, `**data`, `_load(request)` when _load can read the body), or read with a key
 *     that is not a string literal (`validated[field]`), or iterated (`data.items()`): no contract;
 *   - a part of it treated the same way (`Column(**column)`, `config.items()`): that part is
 *     `opaque`, so every field under it counts as read.
 *
 * Launch-review finding (r4 docs r3 verify2, P2): bulk-create-scores documented a top-level `notes`
 * "applied to all scores in the batch". BulkCreateScoresSerializer accepts it, but
 * ScoreViewSet.bulk_create reads only scores[].notes (score_data.get("notes")). Two reader bugs hid
 * it: `for score_data in data["scores"]` made score_data an alias of the root, so its .get("notes")
 * read as the top-level field; and `_resolve_queue_item(data.get("queue_item_id"), ...)` counted as
 * passing the whole mapping, so the handler had no contract at all.
 */
import { classMethods, pythonSymbolSource } from './python-source.mjs';
import { functionResolver } from './python-calls.mjs';

const ID = String.raw`[A-Za-z_]\w*`;
const KEY = String.raw`["']([^"']+)["']`;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const join = (parent, key) => (parent ? `${parent}.${key}` : key);

/** A line without its `# comment` (a `#` inside a string literal stays). */
export function stripComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '#') return line.slice(0, i);
  }
  return line;
}

/**
 * A handler's code from its `def` line on, on one line, without comments and docstrings (prose such
 * as "provided in config" is not code), with `request.validated_data` written `validated_data`.
 */
export function normalise(source) {
  const text = String(source || '');
  const at = text.search(/^\s*(?:async\s+)?def\s/m);
  return text.slice(Math.max(at, 0)).replace(/("""|''')[\s\S]*?\1/g, '""').split('\n').map(stripComment).join(' ')
    .replace(/\s+/g, ' ')
    .replace(/(?<![\w.])(?:self\.)?request\.validated_data\b/g, 'validated_data');
}

/**
 * Aliases of the validated body in normalised source: name -> dotted path of the body it stands for
 * ('' for the body itself). An alias assigned an item of a list stands for that list's path.
 */
export function bodyAliases(source) {
  const aliases = new Map([['validated_data', '']]);
  let m;
  const root = new RegExp(String.raw`\b(${ID})\s*=\s*(?:request\.data|validated_data)\b(?!\s*[.[(])`, 'g');
  while ((m = root.exec(source))) aliases.set(m[1], '');
  if (/\brequest\.data\b/.test(source)) aliases.set('request.data', '');
  const single = [
    // x = y["k"], x = y.get("k", ...), for x in y["k"], for x in y.get("k", ...)
    new RegExp(String.raw`\b(${ID})\s*=\s*(${ID})\s*\[\s*${KEY}\s*\]`, 'g'),
    new RegExp(String.raw`\b(${ID})\s*=\s*(${ID})\s*\.\s*get\(\s*${KEY}`, 'g'),
    new RegExp(String.raw`\bfor\s+(${ID})\s+in\s+(${ID})\s*\[\s*${KEY}\s*\]`, 'g'),
    new RegExp(String.raw`\bfor\s+(${ID})\s+in\s+(${ID})\s*\.\s*get\(\s*${KEY}`, 'g'),
    // for x in y (not y[...] / y.attr / y(...)), and for i, x in enumerate(y)
    new RegExp(String.raw`\bfor\s+(${ID})\s+in\s+(${ID})\b(?!\s*[.[(])`, 'g'),
    new RegExp(String.raw`\bfor\s+${ID}\s*,\s*(${ID})\s+in\s+enumerate\(\s*(${ID})\s*[,)]`, 'g'),
  ];
  const set = (name, next) => {
    if (aliases.get(name) === next) return false;
    aliases.set(name, next);
    return true;
  };
  let changed = true;
  for (let round = 0; changed && round < 20; round++) {
    changed = false;
    for (const re of single) {
      re.lastIndex = 0;
      while ((m = re.exec(source))) {
        const parent = aliases.get(m[2]);
        if (parent === undefined || (m[1] === m[2] && aliases.get(m[1]) === '')) continue;
        changed = set(m[1], m[3] === undefined ? parent : join(parent, m[3])) || changed;
      }
    }
    // for a, b in zip(x, y): a is an item of x, b an item of y
    for (const z of source.matchAll(new RegExp(String.raw`\bfor\s+(${ID}(?:\s*,\s*${ID})+)\s+in\s+zip\(([^)]*)\)`, 'g'))) {
      const targets = z[1].split(',').map((s) => s.trim());
      const lists = z[2].split(',').map((s) => s.trim());
      targets.forEach((t, i) => {
        const parent = aliases.get(lists[i]);
        if (parent !== undefined && parent !== '') changed = set(t, parent) || changed;
      });
    }
  }
  return aliases;
}

// Builtins that inspect an object without consuming its keys (getattr(request, "workspace", None)).
const INSPECT = new Set(['getattr', 'hasattr', 'setattr', 'isinstance', 'len', 'bool', 'str', 'repr', 'type', 'id', 'print', 'enumerate', 'zip']);

/** Every call in `source`: [{ name, self, args }], its argument text with parentheses balanced. */
export function callArguments(source) {
  const out = [];
  // Not a `def name(` header: its parameters are not arguments.
  const open = new RegExp(String.raw`(?<![\w.])(?<!\bdef )(?:[\w.]*\.)?(${ID})\s*\(`, 'g');
  let m;
  while ((m = open.exec(source))) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    for (; i < source.length && depth; i++) {
      if (source[i] === '(') depth++;
      else if (source[i] === ')') depth--;
    }
    out.push({ name: m[1], self: /^self\.\w+\s*\($/.test(m[0]), args: source.slice(start, i - 1) });
  }
  return out;
}

/** The top-level arguments of an argument list, each without a `name=` keyword or `*`/`**` prefix. */
export function topLevelArguments(args) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of args) {
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out.map((a) => a.trim().replace(/^\w+\s*=(?!=)\s*/, '').replace(/^\*{1,2}/, '').trim()).filter(Boolean);
}

/**
 * The calls that hand one of `names` (body aliases, or the bare request) whole to another function:
 * [{ name, self, root }]. Nested calls are calls of their own (`f(g(data))` names g).
 */
export function wholeMappingCalls(source, names) {
  const wanted = new Set(names);
  const out = [];
  for (const c of callArguments(source)) {
    if (INSPECT.has(c.name)) continue;
    for (const a of topLevelArguments(c.args)) if (wanted.has(a)) out.push({ name: c.name, self: c.self, root: a });
  }
  for (const name of wanted) if (new RegExp(String.raw`\*\*${escape(name)}\b(?![.[])`).test(source)) out.push({ name: '**', root: name });
  return out;
}

/**
 * Aliases read in a way that names no key: `x[field]`, `x.get(name)`, `x.items()`, `field in x`, or
 * iterating the body itself (`for key in data`). Iterating a part (`for col in columns`) is not:
 * bodyAliases follows the items. `"name" in x` tests a named key.
 */
export function dynamicReads(source, aliases) {
  return [...aliases.keys()].filter((name) => {
    const e = escape(name);
    if (new RegExp(String.raw`(?<![\w.])${e}\s*\[(?!\s*["'\d])|(?<![\w.])${e}\s*\.\s*(?:get|pop|setdefault)\((?!\s*["'])|(?<![\w.])${e}\s*\.\s*(?:items|keys|values|copy|update)\(`).test(source)) return true;
    for (const m of source.matchAll(new RegExp(String.raw`\bin\s+${e}\b(?!\s*[.[(])`, 'g'))) {
      const before = source.slice(Math.max(0, m.index - 120), m.index);
      if (/["']\s*$/.test(before)) continue;
      if (new RegExp(String.raw`\bfor\s+${ID}(?:\s*,\s*${ID})*\s+$`).test(before) && aliases.get(name) !== '') continue;
      return true;
    }
    return false;
  });
}

/**
 * The body keys a handler's source reads: { complete: true, reads: [paths], opaque: [paths] }, or
 * null. `keepsBody(call)` says whether a function the handler hands the bare request to can read
 * the body (default: yes, so there is no contract); bodyReadContract resolves the callee.
 */
export function bodyReadsFromSource(handlerSource, keepsBody = () => true) {
  const source = normalise(handlerSource);
  const aliases = bodyAliases(source);
  const reads = new Set();
  let m;
  for (const [name, prefix] of aliases) {
    if (name === 'request.data') continue;
    const e = escape(name);
    for (const re of [new RegExp(String.raw`(?<![\w.])${e}\s*\[\s*${KEY}\s*\]`, 'g'), new RegExp(String.raw`(?<![\w.])${e}\s*\.\s*get\(\s*${KEY}`, 'g')]) {
      while ((m = re.exec(source))) reads.add(join(prefix, m[1]));
    }
  }
  if (!reads.size) return null;
  const names = [...aliases.keys()];
  const opaque = new Set();
  const whole = wholeMappingCalls(source, [...names, 'request']).filter((c) => c.root !== 'request' || keepsBody(c));
  for (const name of [...whole.map((c) => c.root).filter((r) => r !== 'request'), ...dynamicReads(source, aliases)]) {
    const path = aliases.get(name);
    if (path === '') return null;
    opaque.add(path);
  }
  if (whole.some((c) => c.root === 'request')) return null;
  for (const p of opaque) reads.add(p);
  return { complete: true, reads: [...reads].sort(), ...(opaque.size ? { opaque: [...opaque].sort() } : {}) };
}

const TOUCHES_BODY = /\brequest\.(?:data|validated_data|FILES|POST)\b|\bvalidated_data\b/;

/**
 * The contract for a resolved view (backend-views.mjs resolveView result), or null. A function the
 * handler hands the bare request to (`_request_organization(request)`) is read: it keeps the
 * contract only when it is a method of the view's class or a backend function whose code, and the
 * code it hands the request on to (to `depth` levels), never reads the body.
 */
export function bodyReadContract(readFile, view, depth = 5) {
  if (!view?.validates?.request || view.handlerFrom === 'rest_framework') return null;
  const [file, cls] = String(view.handlerFrom).split(':');
  if (!file || !cls) return null;
  let text;
  try { text = readFile(file); } catch { return null; }
  const classSource = pythonSymbolSource(text, cls);
  const handlerSource = pythonSymbolSource(text, `${cls}.${view.handler}`);
  if (!classSource || !handlerSource) return null;
  const methods = new Map(classMethods(classSource).map((m) => [m.name, m.source]));
  const resolve = functionResolver(readFile);
  const keepsBody = (call, at, caller, level) => {
    const own = call.self ? methods.get(call.name) : null;
    const fn = own ? { file, source: own } : call.self ? null : resolve(call.name, at, caller);
    if (!fn) return true;
    const body = normalise(fn.source);
    if (TOUCHES_BODY.test(body) || level >= depth) return true;
    return wholeMappingCalls(body, ['request']).some((c) => keepsBody(c, fn.file, fn.source, level + 1));
  };
  return bodyReadsFromSource(handlerSource, (c) => keepsBody(c, file, text, 1));
}
