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
 * (`[Restore Label](/docs/api/annotations/labels/restore-label)`): then it is a claim about that endpoint. A location whose every citation is such a line
 * fails; a citation into another file (a serializer, a model, a helper module) is not judged here.
 *
 * Launch review (DOCS-API-SWEEP verify3 round 2, 2026-10-23, finding 3): six item_id glosses cited
 * annotation_queues.py:7326 inside bulk_review, create-score body.source_id a line of bulk_create, and
 * release-item's description the annotations_list docstring; the class-level reach passed them all.
 * Before it (fix-round verify, finding 3): getcallexecutiondetails cited RunTestKPIsView lines from
 * CallExecutionDetailView's page, which the class-level reach caught.
 */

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
  while (pending.length) {
    const s = pending.shift();
    for (const other of byName.keys()) {
      if (reachedBlocks.has(other) || !new RegExp(`\\b${other}\\b`).test(s)) continue;
      reachedBlocks.add(other);
      const b = byName.get(other);
      pending.push(lines.slice(b.start - 1, b.end).join('\n'));
    }
  }
  return { blocks, chain, methods, reachedMethods, reachedBlocks };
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
export function checkCiteScope(ledger, views, read, file = 'docs-truth/sentences.json') {
  const out = [];
  const reach = new Map();
  const reachOf = (v) => {
    const [cls, meth] = String(v.symbol).split('.');
    const handler = meth || v.handler;
    const k = `${v.file}:${cls}.${handler}`;
    if (!reach.has(k)) {
      let text = null;
      try { text = read(v.file); } catch { text = null; }
      reach.set(k, text && handler ? handlerReach(text, cls, handler) : null);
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
      const linked = [...String(e.text).matchAll(/\(\/docs\/api\/([\w/-]+)\)/g)].map((m) => views?.[`src/pages/docs/api/${m[1]}.mdx`]).filter((x) => x?.file && x.symbol);
      const inScope = (c) => c.file !== v.file || lineInReach(r, c.lines[0]) || linked.some((lv) => { const lr = lv.file === c.file ? reachOf(lv) : null; return Boolean(lr) && lineInReach(lr, c.lines[0]); });
      if (cites.length && !cites.some(inScope)) {
        const lines = cites.map((c) => `${c.lines[0]} (${where(r, c.lines[0])})`).join(', ');
        out.push(`${file}: ${key.slice(0, 12)} "${e.text.slice(0, 60)}" at ${loc}: cites ${v.file} line ${lines}, which ${String(v.symbol).split('.')[0]}.${String(v.symbol).split('.')[1] || v.handler} (the page's handler) does not reach; cite the code this page runs`);
      }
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
