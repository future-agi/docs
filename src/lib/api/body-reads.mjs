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
 * A mapping handed whole to a function the reader can resolve (a method of the view's class, or a
 * backend function) is followed (to 3 levels): the callee's parameter it binds to stands for the same
 * path, and the callee's reads count. A callee that lets the mapping escape (returns it, stores it on
 * self, uses it in a way the reader does not know) claims nothing, as above. Fix round 2 of r4 docs
 * r3 verify2 (verdict P3: only 18 of 145 pages had a body contract; createscenario, updateevalconfig,
 * update-eval-task hand validated_data to helpers).
 *
 * Launch-review finding (r4 docs r3 verify2, P2): bulk-create-scores documented a top-level `notes`
 * "applied to all scores in the batch". BulkCreateScoresSerializer accepts it, but
 * ScoreViewSet.bulk_create reads only scores[].notes (score_data.get("notes")). Two reader bugs hid
 * it: `for score_data in data["scores"]` made score_data an alias of the root, so its .get("notes")
 * read as the top-level field; and `_resolve_queue_item(data.get("queue_item_id"), ...)` counted as
 * passing the whole mapping, so the handler had no contract at all.
 */
import { classMethods, pythonSymbolSource } from './python-source.mjs';
import { boundParameter, classResolver, defParameters, functionResolver } from './python-calls.mjs';
import { carrierFollower } from './body-carriers.mjs';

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
    .replace(/(?<![\w.])(?:self\.)?request\.validated_data\b/g, 'validated_data')
    .replace(/(?<![\w.])self\.request\.data\b/g, 'request.data');
}

/**
 * Aliases of the validated body in normalised source: name -> dotted path of the body it stands for
 * ('' for the body itself). An alias assigned an item of a list stands for that list's path.
 */
export function bodyAliases(source, seeds = null) {
  const aliases = new Map(seeds || [['validated_data', '']]);
  let m;
  if (!seeds) {
    const root = new RegExp(String.raw`\b(${ID})\s*=\s*(?:request\.data|validated_data)\b(?!\s*[.[(])`, 'g');
    while ((m = root.exec(source))) aliases.set(m[1], '');
    if (/\brequest\.data\b/.test(source)) aliases.set('request.data', '');
  }
  const single = [
    // x = y (a plain copy; not x == y, not x = y.attr / y[...] / y(...))
    new RegExp(String.raw`(?<![\w.=!<>])(${ID})\s*=(?!=)\s*(${ID})\b(?!\s*[.[(=]|\s+(?:if|or|and)\b)`, 'g'),
    // x = y["k"], x = y.get("k", ...), for x in y["k"], for x in y.get("k", ...)
    new RegExp(String.raw`\b(${ID})\s*=\s*(${ID})\s*\[\s*${KEY}\s*\]`, 'g'),
    new RegExp(String.raw`\b(${ID})\s*=\s*(${ID})\s*\.\s*get\(\s*${KEY}`, 'g'),
    new RegExp(String.raw`\bfor\s+(${ID})\s+in\s+(${ID})\s*\[\s*${KEY}\s*\]`, 'g'),
    new RegExp(String.raw`\bfor\s+(${ID})\s+in\s+(${ID})\s*\.\s*get\(\s*${KEY}`, 'g'),
    // for x in y (not y[...] / y.attr / y(...)), and for i, x in enumerate(y)
    new RegExp(String.raw`\bfor\s+(${ID})\s+in\s+(${ID})\b(?!\s*[.[(])`, 'g'),
    new RegExp(String.raw`\bfor\s+${ID}\s*,\s*(${ID})\s+in\s+enumerate\(\s*(${ID})\s*[,)]`, 'g'),
    // x = y.copy() (a shallow copy has the same keys: prepare_user_eval_config, EvalTaskView.create)
    new RegExp(String.raw`(?<![\w.])(${ID})\s*=\s*((?:request\.)?${ID})\s*\.\s*copy\(\s*\)`, 'g'),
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
  const close = (from) => {
    let depth = 1;
    let i = from;
    for (; i < source.length && depth; i++) {
      if (source[i] === '(') depth++;
      else if (source[i] === ')') depth--;
    }
    return i;
  };
  while ((m = open.exec(source))) {
    const start = m.index + m[0].length;
    const end = close(start);
    const args = source.slice(start, end - 1);
    out.push({ name: m[1], self: /^self\.\w+\s*\($/.test(m[0]), args });
    // A wrapper called with the function it wraps, then called itself:
    // `otel_sync_to_async(_create_sync, thread_sensitive=False)(user_id, data)` calls _create_sync
    // with the second argument list. A first argument that is not a name is a call nobody can follow.
    const chained = /^\s*\(/.exec(source.slice(end));
    if (chained) {
      const s2 = end + chained[0].length;
      const fn = /^\s*(self\.)?([A-Za-z_]\w*)\s*$/.exec(args.split(',')[0] || '');
      out.push({ name: fn ? fn[2] : '?', self: Boolean(fn?.[1]), args: source.slice(s2, close(s2) - 1), chained: true });
    }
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

/** The raw text of the argument of a call's argument list that is `root` (with its `name=`), or ''. */
function argumentFor(args, root) {
  let depth = 0;
  let cur = '';
  const parts = [];
  for (const ch of String(args || '')) {
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts.find((a) => a.trim().replace(/^\w+\s*=(?!=)\s*/, '').replace(/^\*{1,2}/, '').trim() === root) || '';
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
    for (const a of topLevelArguments(c.args)) if (wanted.has(a)) out.push({ name: c.name, self: c.self, root: a, args: c.args });
  }
  for (const name of wanted) if (new RegExp(String.raw`\*\*${escape(name)}\b(?![.[])`).test(source)) out.push({ name: '**', root: name });
  return out;
}

/**
 * Aliases read in a way that names no key: `x[field]`, `x.get(name)`, `x.items()`, `field in x`, or
 * iterating the body itself (`for key in data`). Iterating a part (`for col in columns`) is not:
 * bodyAliases follows the items. `"name" in x` tests a named key.
 */
export function dynamicReads(source, aliases, keyed = new Map()) {
  // A key that is the variable of a loop over a list of string literals names those keys (keyed).
  const known = [...keyed.keys()].map(escape).join('|');
  const notKnown = known ? String.raw`(?!\s*(?:${known})\s*[\],)])` : '';
  return [...aliases.keys()].filter((name) => {
    const e = escape(name);
    if (new RegExp(String.raw`(?<![\w.])${e}\s*\[(?!\s*["'\d])${notKnown}|(?<![\w.])${e}\s*\.\s*(?:get|pop|setdefault)\((?!\s*["'])${notKnown}|(?<![\w.])${e}\s*\.\s*(?:items|keys|values|update)\(|(?<!(?<![\w.])${ID}\s*=\s*)(?<![\w.])${e}\s*\.\s*copy\(`).test(source)) return true;
    for (const m of source.matchAll(new RegExp(String.raw`\bin\s+${e}\b(?!\s*[.[(])`, 'g'))) {
      const before = source.slice(Math.max(0, m.index - 120), m.index);
      if (/["']\s*(?:not\s+)?$/.test(before)) continue;
      if (known && new RegExp(String.raw`(?<![\w.])(?:${known})\s+(?:not\s+)?$`).test(before)) continue; // `field in data`, field a literal loop key
      if (new RegExp(String.raw`\bfor\s+${ID}(?:\s*,\s*${ID})*\s+$`).test(before) && aliases.get(name) !== '') continue;
      return true;
    }
    return false;
  });
}

// A view hands the body to a starter, the starter to a carrier class, the activity to a helper and
// that helper to another (createscenario's graph kind: five levels).
const MAX_FOLLOW = 6;
const STRINGS = String.raw`(?:"[^"]*"|'[^']*')(?:\s*,\s*(?:"[^"]*"|'[^']*'))*\s*,?`;

/**
 * Loop variables over a list or tuple of string literals (`for f in ["a", "b"]`): name -> [{ keys,
 * start, end }], one per loop, each from its `for` to the next loop over the same name. A name
 * reused for two lists (createagentversion: `field` over update_fields, then over
 * ["configuration_snapshot"]) reads each list only in its own stretch of code.
 */
export function literalLoopKeys(source) {
  // Assignments, not keyword arguments (`save(update_fields=["configuration_snapshot"])`); a loop
  // over a name takes its latest assignment before the loop.
  const lists = [...source.matchAll(new RegExp(String.raw`(?<![(,]\s*)\b(${ID})\s*=\s*[[(]\s*(${STRINGS})\s*[\])]`, 'g'))];
  const listBefore = (name, at) => lists.filter((l) => l[1] === name && l.index < at).pop()?.[2];
  const out = new Map();
  const strings = (s) => [...s.matchAll(/"([^"]*)"|'([^']*)'/g)].map((x) => x[1] ?? x[2]);
  const loops = [...source.matchAll(new RegExp(String.raw`\bfor\s+(${ID})\s+in\s+(?:(${ID})\b(?!\s*[.[(])|[[(]\s*(${STRINGS})\s*[\])])`, 'g'))];
  loops.forEach((m, i) => {
    const list = m[3] ?? listBefore(m[2], m.index);
    if (list === undefined) return;
    const next = loops.slice(i + 1).find((n) => n[1] === m[1]);
    if (!out.has(m[1])) out.set(m[1], []);
    out.get(m[1]).push({ keys: strings(list), start: m.index, end: next ? next.index : source.length });
  });
  return out;
}

/** Source with the parameter list of its leading `def` emptied (a long typed list is not a use). */
function withoutParameters(source) {
  const at = /^\s*(?:async\s+)?def\s+\w+\s*\(/.exec(source);
  if (!at) return source;
  let depth = 1;
  let i = at[0].length;
  for (; i < source.length && depth; i++) {
    if (source[i] === '(') depth++;
    else if (source[i] === ')') depth--;
  }
  return `${source.slice(0, at[0].length)}${' '.repeat(Math.max(0, i - 1 - at[0].length))}${source.slice(i - 1)}`;
}

/**
 * The aliases a scope uses in a way the reader does not explain (callee scopes only): returned,
 * yielded, stored on self, or written into another expression (`x = data or {}`, `{"k": data}`).
 * Each lets its part of the body escape, so what is read under it is unknown. Text inside string
 * literals is not a use.
 */
export function escapes(rawSource, aliases) {
  const source = withoutParameters(rawSource.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""'));
  const out = [];
  for (const name of aliases.keys()) {
    const e = escape(name);
    const uses = [...source.matchAll(new RegExp(String.raw`(?<![\w.])${e}\b(?!\s*\()`, 'g'))];
    for (const u of uses) {
      const after = source.slice(u.index + name.length, u.index + name.length + 40);
      const before = source.slice(Math.max(0, u.index - 60), u.index);
      if (/^\s*(?:\[|\.\s*\w+\s*\()/.test(after)) continue; // x[...], x.get(...)
      if (/^\s*=(?!=)/.test(after)) continue; // rebinding the name
      if (new RegExp(String.raw`\bfor\s+${ID}(?:\s*,\s*${ID})*\s+in\s+$|\bin\s+$|\bnot\s+$|\bif\s+$|\bis\s+$|\b(?:isinstance|len|bool)\(\s*$`).test(before)) continue;
      if (/^\s*(?:is\b|:|\)|$)/.test(after) && /\b(?:if|elif|while|not|and|or)\s+$|\(\s*$/.test(before)) continue;
      if (/[(,]\s*(?:\w+\s*=\s*)?\*{0,2}$/.test(before) && /^\s*[,)]/.test(after)) continue; // a call argument (wholeMappingCalls)
      if (/\bdef\s+\w+\s*\([^)]*$/.test(before)) continue; // the parameter itself
      if (new RegExp(String.raw`(?<![\w.=!<>])${ID}\s*=(?!=)\s*$`).test(before) && /^\s*(?:$|[A-Za-z_])/.test(after)) continue; // y = x (a copy, followed)
      out.push(name);
      break;
    }
  }
  return out;
}

/** { reads: Set, opaque: Set } a scope's source (normalised) reads through `aliases`, or null. */
function scopeReads(source, seeds, opts, depth) {
  const aliases = bodyAliases(source, seeds);
  const keyed = literalLoopKeys(source);
  const reads = new Set();
  let m;
  for (const [name, prefix] of aliases) {
    const e = escape(name);
    for (const re of [new RegExp(String.raw`(?<![\w.])${e}\s*\[\s*${KEY}\s*\]`, 'g'), new RegExp(String.raw`(?<![\w.])${e}\s*\.\s*(?:get|pop|setdefault)\(\s*${KEY}`, 'g')]) {
      while ((m = re.exec(source))) reads.add(join(prefix, m[1]));
    }
    for (const [v, loops] of keyed) {
      const re = new RegExp(String.raw`(?<![\w.])${e}\s*(?:\[\s*${escape(v)}\s*\]|\.\s*get\(\s*${escape(v)}\s*[,)])`);
      for (const loop of loops) if (re.test(source.slice(loop.start, loop.end))) for (const k of loop.keys) reads.add(join(prefix, k));
    }
  }
  // Every key read by name is a real read, even where the scope then claims nothing (bodySeen).
  for (const r of reads) opts.seen?.add(r);
  const opaque = new Set();
  const names = [...aliases.keys()];
  // A second serializer given the body (`EditSerializer(data=request.data)`) only validates it; the
  // handler then reads its validated_data, which counts. Unless something is saved: save() hands
  // every field to the serializer's create or update.
  const saves = /\.\s*save\(/.test(source);
  const whole = wholeMappingCalls(source, [...names, ...(seeds ? [] : ['request'])])
    .filter((c) => c.root !== 'request' || opts.keepsBody(c))
    .filter((c) => saves || !/Serializer$/.test(c.name) || !/^\s*data\s*=/.test(argumentFor(c.args, c.root)));
  // The scope claims nothing (null) when the body is lost: the bare request handed to code that can
  // read it, the whole body handed somewhere the reader cannot follow, or read by a key that is not
  // a literal. It still follows everything else first, so bodySeen has every named read.
  let lost = whole.some((c) => c.root === 'request');
  for (const c of whole.filter((x) => x.root !== 'request')) {
    const path = aliases.get(c.root);
    const sub = c.name !== '**' && depth < MAX_FOLLOW ? opts.follow(c, path, depth) : null;
    if (sub) { for (const r of sub.reads) reads.add(r); for (const o of sub.opaque) opaque.add(o); continue; }
    if (path === '') lost = true;
    else opaque.add(path);
  }
  for (const name of [...dynamicReads(source, aliases, keyed), ...(seeds ? escapes(source, aliases) : [])]) {
    const path = aliases.get(name);
    if (path === '') lost = true;
    else opaque.add(path);
  }
  return lost ? null : { reads, opaque };
}

/**
 * The body keys a handler's source reads: { complete: true, reads: [paths], opaque: [paths] }, or
 * null. `keepsBody(call)` says whether a function the handler hands the bare request to can read
 * the body (default: yes, so there is no contract); `follow(call, path, depth)` returns the reads
 * of the function a mapping is handed to whole ({ reads, opaque }), or null when it cannot be read
 * (default). bodyReadContract resolves both.
 */
export function bodyReadsFromSource(handlerSource, keepsBody = () => true, follow = () => null, seen = null) {
  const r = scopeReads(normalise(handlerSource), null, { keepsBody, follow, seen }, 0);
  if (!r || !r.reads.size) return null;
  for (const p of r.opaque) r.reads.add(p);
  return { complete: true, reads: [...r.reads].sort(), ...(r.opaque.size ? { opaque: [...r.opaque].sort() } : {}) };
}

/**
 * Whether code that was handed the request as `name` can read the body: `name.data`, `name.FILES`,
 * `getattr(name, "data")`, `self.request.data`. A parameter of its own called validated_data (a
 * value the handler passes separately, as in _create_temp_scenario(request, validated_data)) is not
 * the request's. Text in comments and docstrings is not code (normalise).
 */
const touchesBody = (source, name) => new RegExp(String.raw`(?<![\w.])(?:self\.request|${escape(name)})\.(?:data|validated_data|FILES|POST)\b|getattr\(\s*${escape(name)}\s*,\s*["'](?:data|validated_data|FILES|POST)["']`).test(source);

/**
 * The contract for a resolved view (backend-views.mjs resolveView result), or null. A function the
 * handler hands the bare request to (`_request_organization(request)`) is read: it keeps the
 * contract only when it is a method of the view's class or a backend function whose code, and the
 * code it hands the request on to (to `depth` levels), never reads the body.
 */
export function bodyReadContract(readFile, view, depth = 5, seen = null) {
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
  const keepsBody = (call, at, caller, level, root = 'request') => {
    const own = call.self ? methods.get(call.name) : null;
    const fn = own ? { file, source: own } : call.self ? null : resolve(call.name, at, caller);
    if (!fn || level >= depth) return true;
    const params = defParameters(fn.source);
    const bound = params ? boundParameter(call.args || '', root, own ? params.slice(1) : params) : null;
    if (!bound) return true;
    // The callee's code as written: normalise() would make its request.validated_data and its own
    // validated_data parameter the same name.
    const body = fn.source.replace(/("""|''')[\s\S]*?\1/g, '""').split('\n').map(stripComment).join(' ').replace(/\s+/g, ' ');
    if (touchesBody(body, bound)) return true;
    return wholeMappingCalls(body, [bound]).some((c) => keepsBody(c, fn.file, fn.source, level + 1, bound));
  };
  // A mapping handed whole to a method of the class or a backend function: read the callee with the
  // parameter it binds to standing for the same path. A mapping handed to a carrier class
  // (body-carriers.mjs) is read in every function annotated with that class.
  const follow = (call, path, depth, at = file, caller = text) => {
    const own = call.self ? methods.get(call.name) : null;
    const fn = own ? { file, source: own } : call.self ? null : resolve(call.name, at, caller);
    if (!fn) return call.self || call.name === '?' ? null : followCarrier(call, path, depth, at, caller);
    const params = defParameters(fn.source);
    if (!params) return null;
    const bound = boundParameter(call.args || '', call.root, own ? params.slice(1) : params);
    if (!bound) return null;
    return scopeReads(normalise(fn.source), [[bound, path]], { keepsBody: () => true, follow: (c, p, d) => follow(c, p, d, fn.file, fn.source), seen }, depth + 1);
  };
  const followCarrier = carrierFollower({
    readFile, resolve, resolveClass: classResolver(readFile), maxFollow: MAX_FOLLOW,
    // The body inside one carrier reader, as any followed scope.
    read: (source, alias, path, depth, reader) => scopeReads(source, [[alias, path]], { keepsBody: () => true, follow: (c, p, d) => follow(c, p, d, reader.file, reader.source), seen }, depth + 1),
    calls: (source) => callArguments(source),
    normalise,
  });
  return bodyReadsFromSource(handlerSource, (c) => keepsBody(c, file, text, 1), follow, seen);
}
