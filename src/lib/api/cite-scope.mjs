/**
 * Whether a ledger citation is on the code path of the page it proves (read under --git, with the
 * backend files at the ledger's commit). Citation scope is the routed handler METHOD (ruling 105,
 * item 4), not its class. A citation into the page's own view file (backend-views.json `file`) must
 * stand in code the handler reaches:
 *
 *   - the handler method (`symbol` "Class.method", or `handler` for a method DRF defines), and every
 *     method of its class (or of a base class in the same file) it names as `self.x` or `super().x`,
 *     transitively;
 *   - the DRF hooks the action runs (DRF_CHAIN: list, retrieve, create, update, partial_update and
 *     destroy, and get_object or get_serializer when reached) and the hooks every request runs
 *     (ALWAYS: initial, permissions, authentication, throttles, dispatch);
 *   - the class's own statements outside its methods (queryset, serializer_class, lookup_field,
 *     permission_classes, a nested Meta);
 *   - a top-level function or class of that file that reached code names (transitively), or a line at
 *     module level.
 * A line inside another action of the same class (a sibling method), or in a top-level block nothing
 * reached names, proves nothing about this page, unless the sentence links that action's own API page
 * (`[Restore Label](/docs/api/annotations/labels/restore-label)`): then it is a claim about that endpoint.
 * A citation into another file (a serializer, a model, a helper module) stands when the handler
 * reaches its block by name (cite-reach.mjs). A location with ANY citation outside the reach fails:
 * a citation riding along with an in-reach one proves nothing about this page either. A Response
 * field is the one exception: what a stored value means may be cited where it is written (a writer's
 * unit), so it needs one citation in reach, on the read path, and may carry writer citations beside.
 *
 * Launch review (DOCS-API-SWEEP verify3 round 2, 2026-10-23, finding 3): six item_id glosses cited
 * annotation_queues.py:7326 inside bulk_review, create-score body.source_id a line of bulk_create, and
 * release-item's description the annotations_list docstring; the class-level reach passed them all.
 * Before it (fix-round verify, finding 3): getcallexecutiondetails cited RunTestKPIsView lines from
 * CallExecutionDetailView's page, which the class-level reach caught.
 */

import { crossFileReach, sharedReader } from './cite-reach.mjs';

/** The top-level `class` and `def` blocks of a Python file: [{ name, start, end }] (1-based lines). */
export function topLevelBlocks(text) {
  const lines = String(text).split('\n');
  const out = [];
  lines.forEach((l, i) => {
    const m = /^(?:class|def|async\s+def)\s+(\w+)/.exec(l);
    if (m) {
      if (out.length) out[out.length - 1].end = i;
      out.push({ name: m[1], start: i + 1, end: lines.length });
    } else if (out.length && /^[A-Za-z_@]/.test(l) && out[out.length - 1].end === lines.length) {
      // A module-level statement ends the block before it (decorators open the next one).
      if (!/^@/.test(l)) out[out.length - 1].end = i;
    }
  });
  return out;
}

/**
 * The members of a class block: { methods: Map(name -> { start, end }), bases: [name] } (1-based lines,
 * a method's decorators included). Every other line of the class is a class-level statement.
 */
export function classMembers(text, block) {
  const lines = String(text).split('\n');
  const methods = new Map();
  let open = null;
  let decoStart = null;
  for (let n = block.start + 1; n <= block.end; n++) {
    const l = lines[n - 1] ?? '';
    if (!l.trim() || /^\s*#/.test(l)) continue;
    const indent = /^ */.exec(l)[0].length;
    // Deeper lines, and a bracket closing a multi-line decorator or statement, continue what is open.
    if (indent > 4 || (indent === 4 && /^ {4}[)\]}]/.test(l))) continue;
    if (open) { open.end = n - 1; open = null; }
    if (indent < 4) continue;
    if (/^ {4}@/.test(l)) { if (decoStart === null) decoStart = n; continue; }
    const d = /^ {4}(?:async\s+)?def\s+(\w+)\s*\(/.exec(l);
    if (d) { open = { start: decoStart ?? n, end: block.end }; methods.set(d[1], open); }
    decoStart = null;
  }
  const head = /^class\s+\w+\s*\(([^)]*)\)/.exec(lines.slice(block.start - 1, block.start + 4).join(' '));
  const bases = head ? head[1].split(',').map((b) => b.trim().split('.').pop()).filter(Boolean) : [];
  return { methods, bases };
}

const GET_OBJECT = ['get_object', 'get_queryset', 'filter_queryset', 'check_object_permissions'];
const GET_SERIALIZER = ['get_serializer', 'get_serializer_class', 'get_serializer_context'];
export const DRF_CHAIN = Object.freeze({
  list: ['get_queryset', 'filter_queryset', 'paginate_queryset', 'get_paginated_response', ...GET_SERIALIZER],
  retrieve: [...GET_OBJECT, ...GET_SERIALIZER],
  create: [...GET_SERIALIZER, 'perform_create', 'get_success_headers'],
  update: [...GET_OBJECT, ...GET_SERIALIZER, 'perform_update'],
  partial_update: ['update', ...GET_OBJECT, ...GET_SERIALIZER, 'perform_update'],
  destroy: [...GET_OBJECT, 'perform_destroy'],
  get_object: GET_OBJECT,
  get_serializer: GET_SERIALIZER,
});
export const ALWAYS = Object.freeze(['__init__', 'initial', 'dispatch', 'initialize_request', 'finalize_response', 'handle_exception', 'get_permissions', 'check_permissions', 'permission_denied', 'get_authenticators', 'perform_authentication', 'get_throttles', 'check_throttles', 'get_parsers', 'get_renderers', 'get_exception_handler']);

/**
 * What a handler reaches in its view file: { blocks, cls, methods (Map name -> { start, end, owner }),
 * reachedMethods: Set, reachedBlocks: Set }. `cls`: the handler's class; `handler`: its method name.
 */
export function handlerReach(text, cls, handler) {
  const lines = String(text).split('\n');
  const blocks = topLevelBlocks(text);
  const byName = new Map(blocks.map((b) => [b.name, b]));
  // The class and its bases in the same file, nearest first: a method resolves to the first that has it.
  const chain = [];
  const queueCls = byName.has(cls) ? [cls] : [];
  while (queueCls.length) {
    const c = queueCls.shift();
    if (chain.includes(c)) continue;
    chain.push(c);
    for (const b of classMembers(text, byName.get(c)).bases) if (byName.has(b)) queueCls.push(b);
  }
  const methods = new Map();
  for (const c of chain) for (const [name, r] of classMembers(text, byName.get(c)).methods) if (!methods.has(name)) methods.set(name, { ...r, owner: c });
  const src = (r) => lines.slice(r.start - 1, r.end).join('\n');
  const reachedMethods = new Set();
  const todo = [handler, ...ALWAYS];
  const reachName = (name) => {
    if (DRF_CHAIN[name]) todo.push(...DRF_CHAIN[name]);
    if (methods.has(name)) todo.push(name);
  };
  if (!methods.has(handler) && DRF_CHAIN[handler]) todo.push(...DRF_CHAIN[handler]);
  while (todo.length) {
    const name = todo.shift();
    if (reachedMethods.has(name)) continue;
    reachedMethods.add(name);
    const r = methods.get(name);
    if (!r) { if (DRF_CHAIN[name]) todo.push(...DRF_CHAIN[name]); continue; }
    const body = src(r);
    for (const m of body.matchAll(/\bself\s*\.\s*(\w+)/g)) reachName(m[1]);
    for (const m of body.matchAll(/\bsuper\(\s*(?:\w+\s*,\s*self\s*)?\)\s*\.\s*(\w+)/g)) reachName(m[1]);
  }
  // Code that reached code names: the reached methods, and the class statements outside methods.
  const reachedSource = [];
  for (const c of chain) {
    const b = byName.get(c);
    const inMethod = new Set();
    for (const r of classMembers(text, b).methods.values()) for (let n = r.start; n <= r.end; n++) inMethod.add(n);
    for (let n = b.start; n <= b.end; n++) if (!inMethod.has(n)) reachedSource.push(lines[n - 1] ?? '');
  }
  for (const name of reachedMethods) if (methods.has(name)) reachedSource.push(src(methods.get(name)));
  const reachedBlocks = new Set(chain);
  const pending = [reachedSource.join('\n')];
  const reachedText = [...pending];
  while (pending.length) {
    const s = pending.shift();
    for (const other of byName.keys()) {
      if (reachedBlocks.has(other) || !new RegExp(`\\b${other}\\b`).test(s)) continue;
      reachedBlocks.add(other);
      const b = byName.get(other);
      const block = lines.slice(b.start - 1, b.end).join('\n');
      pending.push(block);
      reachedText.push(block);
    }
  }
  const classSource = byName.has(cls) ? lines.slice(byName.get(cls).start - 1, byName.get(cls).end).join('\n') : '';
  return { blocks, chain, methods, reachedMethods, reachedBlocks, reachedSource: reachedText.join('\n'), classSource };
}

/** Whether line `n` of the view file is in the handler's reach (`r` from handlerReach). */
export function lineInReach(r, n) {
  const b = r.blocks.find((x) => n >= x.start && n <= x.end);
  if (!b) return true;
  if (!r.reachedBlocks.has(b.name)) return false;
  if (!r.chain.includes(b.name)) return true;
  for (const [name, m] of r.methods) if (m.owner === b.name && n >= m.start && n <= m.end) return r.reachedMethods.has(name);
  return true;
}

const where = (r, n) => {
  const b = r.blocks.find((x) => n >= x.start && n <= x.end);
  if (!b) return 'module level';
  for (const [name, m] of r.methods) if (m.owner === b.name && n >= m.start && n <= m.end) return `${b.name}.${name}`;
  return b.name;
};

/**
 * Problems: each ledger location (page#slot) whose every applicable citation is a line of the page's
 * view file outside the handler's reach. `views`: backend-views.json pages (keyed by the page file);
 * `read(file)`: the file at the ledger's commit (throws or returns null when absent).
 */
export function checkCiteScope(ledger, views, read, file = 'docs-truth/sentences.json', refs = {}) {
  return citeScopeDetails(ledger, views, read, refs).map(({ key, e, loc, outside, v, r }) => {
    const lines = outside.map((c) => (c.file === v.file ? `${v.file} line ${c.lines[0]} (${where(r, c.lines[0])})` : `${c.file} line ${c.lines[0]}`)).join(', ');
    return `${file}: ${key.slice(0, 12)} "${e.text.slice(0, 60)}" at ${loc}: cites ${lines}, which ${String(v.symbol).split('.')[0]}.${String(v.symbol).split('.')[1] || v.handler} (the page's handler) does not reach; cite the code this page runs, or drop the citation`;
  });
}

/**
 * Every (entry, location) with a citation outside the handler's reach: [{ key, e, loc, outside:
 * [cite], inside: [cite], v, r }]. Every citation must stand in code the page runs: one out-of-reach
 * citation riding along with an in-reach one is refused too (verify after ruling 105, P3:
 * bulk-create-scores span_notes also cited scores.py:783, a line of another action).
 */
const RESPONSE_SLOT = /#response\./;

export function citeScopeDetails(ledger, views, read, refs = {}) {
  const out = [];
  const reach = new Map();
  const shared = sharedReader(read);
  const reachOf = (v) => {
    const [cls, meth] = String(v.symbol).split('.');
    const handler = meth || v.handler;
    const k = `${v.file}:${cls}.${handler}`;
    if (!reach.has(k)) {
      const text = shared.readText(v.file);
      const r = text && handler ? handlerReach(text, cls, handler) : null;
      // And what it reaches in other files, by name (cite-reach.mjs).
      if (r) r.cross = crossFileReach(read, { file: v.file, text, reachedSource: r.reachedSource, classSource: r.classSource, action: handler, paginates: r.reachedMethods.has('paginate_queryset') }, shared);
      reach.set(k, r);
    }
    return reach.get(k);
  };
  for (const [key, e] of Object.entries(ledger?.sentences || {})) {
    for (const loc of e.at || []) {
      const v = views?.[`src/pages/docs/api/${loc.split('#')[0]}`];
      if (!v?.file || !v.symbol) continue;
      const r = reachOf(v);
      if (!r || !r.chain.length) continue;
      const cites = (e.cite || []).filter((c) => !c?.at || c.at.includes(loc));
      // A sentence that links another API page ("use [Get Scores for Source](/docs/api/...)") may cite
      // that page's handler too: the claim it makes is about that endpoint.
      // So may one that names an endpoint the evidence cites (endpoint-refs.mjs: "`GET /simulate/api/
      // personas/field-options/` returns these values in `accent_choices`"): its proof's handler.
      const named = [...String(e.text).matchAll(/`((?:GET|POST|PUT|PATCH|DELETE) \/[^`]*)`/g)].flatMap((m) => refs?.[m[1]]?.proof || []).filter((p) => /\./.test(String(p.symbol))).map((p) => ({ file: p.file, symbol: p.symbol }));
      const linked = [...[...String(e.text).matchAll(/\(\/docs\/api\/([\w/-]+)\)/g)].map((m) => views?.[`src/pages/docs/api/${m[1]}.mdx`]), ...named].filter((x) => x?.file && x.symbol);
      const within = (rr, vv, c) => (c.file === vv.file ? lineInReach(rr, c.lines[0]) || rr.cross.reachedBlock(c.file, c.lines[0]) : !/\.py$/.test(c.file) || rr.cross.inScope(c.file, c.lines[0]));
      const inScope = (c) => within(r, v, c) || linked.some((lv) => { const lr = reachOf(lv); return Boolean(lr?.chain.length) && within(lr, lv, c); });
      const outside = cites.filter((c) => !inScope(c));
      const inside = cites.filter(inScope);
      // A response field's meaning may also be proven where the stored value is written (the unit a
      // writer measures in): beside at least one citation on the read path, such a citation stands.
      // Every other slot says what this endpoint does, and every citation must be on its path.
      if (RESPONSE_SLOT.test(loc) ? !inside.length && outside.length : outside.length) out.push({ key, e, loc, outside, inside, v, r });
    }
  }
  return out;
}

/** The names of the top-level blocks reachable from class `name` by naming (kept for callers that judge a whole class). */
export function reachableBlocks(text, name) {
  const blocks = topLevelBlocks(text);
  const lines = String(text).split('\n');
  const source = (b) => lines.slice(b.start - 1, b.end).join('\n');
  const byName = new Map(blocks.map((b) => [b.name, b]));
  const seen = new Set();
  const queue = byName.has(name) ? [name] : [];
  while (queue.length) {
    const n = queue.shift();
    if (seen.has(n)) continue;
    seen.add(n);
    const src = source(byName.get(n));
    for (const other of byName.keys()) if (!seen.has(other) && new RegExp(`\\b${other}\\b`).test(src)) queue.push(other);
  }
  return { blocks, seen };
}
