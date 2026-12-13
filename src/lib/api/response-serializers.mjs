/**
 * What a response serializer never sends, or sends only sometimes, read from its source (ruling 105,
 * item 1, after the verify that followed it). drf-yasg lists every declared field of a serializer in
 * its response schema, write-only fields included and with no marker, so a "Holds:" list taken from
 * the swagger named keys the response never contains. DRF 3.16 (rest_framework/serializers.py
 * `_readable_fields`, fields.py `Field.get_attribute`):
 *
 *   - a write_only field (`write_only=True`, or Meta.extra_kwargs `{"x": {"write_only": True}}`) is
 *     never serialized: it is dropped from the response shape, so the generated Holds leaves it out,
 *     and a Response section field or an example key with that name fails as not sent;
 *   - a field whose attribute (or dict key) is missing is skipped (SkipField) when it is not required
 *     and has no default and no allow_null. Such a key is CONDITIONAL: Holds lists it with every
 *     other child and the generator adds "`x` may be absent or null." (ruling 138: no sentence may
 *     say when it is there without a test that drives both branches, presence-claims.mjs):
 *       * in a ModelSerializer, a declared read-only value field (not a nested serializer, not a
 *         SerializerMethodField) with an explicit `required=False`, no `source=`, no `default=` and
 *         no `allow_null=True`, whose name is no attribute of Meta.model (a field, property or method
 *         of the model or its backend bases): only an annotated queryset sets it. The explicit
 *         required=False is the backend's marker: a read-only field the model lacks without it is
 *         read as sent, because a documenting ModelSerializer (RunTestResponseSerializer, "a pure
 *         output contract" for a RunTestSerializer that nests `scenarios_detail`) declares computed
 *         keys that way.
 *   - in a plain Serializer, which mostly documents a dict the handler builds and never runs, a
 *     declared field with `required=False` is MARKED (`marked`): the marker sets only the schema's
 *     required list, so it decides nothing. Ruling 138: a marked key is conditional ("May be absent
 *     or null.") unless backend-evidence.json `responseKeys` records the fill rule for it
 *     (response-keys.mjs: the handler runs the serializer on every success return and the
 *     declaration fills a missing key), which makes it `filled` ("Always included; may be null.").
 * Fields DRF builds from Meta.fields (model fields) are always sent. A serializer (or a backend base)
 * with its own to_representation builds its keys itself, so no fact is read from it
 * (`ownRepresentation`). Read as text; no Python is run.
 *
 * The facts are resolved under --git (resolveResponseSerializers) for every swagger definition behind
 * a page's response, and committed in backend-views.json `responseSerializers` (with the pages
 * whose response holds each one), so the offline gate applies them too (applyResponseFacts, after
 * response-keys.mjs factsWithDecisions).
 *
 * Launch review (DOCS-API-SWEEP verify after ruling 105, 2026-10-23, finding 1, P2): createpersona,
 * updatepersona and duplicatepersona listed `profession`, `language` and `custom_properties`
 * (write_only in PersonaSerializer); update-status listed `label_ids`, `annotator_ids`,
 * `annotator_roles` (write_only) and the four annotated counts (AnnotationQueueSerializer); create-label
 * and restore-label listed `trace_annotations_count` and `annotation_count` (annotated only by
 * get_queryset under include_usage_count).
 * Its verify (2026-10-23, finding 1, P2): reading `required=False` on a plain Serializer as "may be
 * missing" dropped keys 14 pages' handlers always send (bulk-annotate-spans `errors` and `warnings`,
 * get-analytics `user_id`, `name` and `last_active`, get-annotate-detail `next_item_id`), and the
 * gate refused the true complete lists. The marker now asks for a proven decision instead.
 */
import { classBases, classMethods } from './python-source.mjs';
import { classResolver } from './python-calls.mjs';
import { opKey } from './backend-contract.mjs';
import { pageResponseShape } from './response-holds.mjs';
import { checkResponseKeys, factsWithDecisions } from './response-keys.mjs';

const strip = (src) => String(src || '').replace(/("""|''')[\s\S]*?\1/g, '""').split('\n').map((l) => l.replace(/(^|\s)#.*$/, '')).join('\n');

function callAt(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return text.slice(start, i + 1);
  }
  return text.slice(start);
}

const kw = (call, name) => new RegExp(String.raw`\b${name}\s*=\s*`).test(call);
const kwTrue = (call, name) => new RegExp(String.raw`\b${name}\s*=\s*True\b`).test(call);
const kwFalse = (call, name) => new RegExp(String.raw`\b${name}\s*=\s*False\b`).test(call);
const FRAMEWORK = /^(?:Serializer|ModelSerializer|HyperlinkedModelSerializer|ListSerializer|BaseSerializer)$/;

/** The class body's Meta: { fields, readOnly, writeOnly, model }. */
function metaOf(src) {
  const meta = /^ {4}class Meta\b[^\n]*\n((?: {8}[^\n]*\n|\s*\n)*)/m.exec(src)?.[1] || '';
  const list = (name) => { const m = new RegExp(String.raw`^\s*${name}\s*=\s*([[(][\s\S]*?[\])])`, 'm').exec(meta); return m ? [...m[1].matchAll(/["']([\w-]+)["']/g)].map((x) => x[1]) : null; };
  const writeOnly = new Set();
  const readOnly = new Set(list('read_only_fields') || []);
  for (const m of meta.matchAll(/["'](\w+)["']\s*:\s*\{([^}]*)\}/g)) {
    if (/["']write_only["']\s*:\s*True/.test(m[2])) writeOnly.add(m[1]);
    if (/["']read_only["']\s*:\s*True/.test(m[2])) readOnly.add(m[1]);
  }
  return { fields: list('fields'), readOnly, writeOnly, model: /^\s*model\s*=\s*([\w.]+)/m.exec(meta)?.[1]?.split('.').pop() || null };
}

/** The fields a serializer class body declares: Map(name -> call text, the type name first). */
function declaredFields(src) {
  const out = new Map();
  for (const m of src.matchAll(/^ {4}(\w+)\s*=\s*([\w.]*(?:Field|Serializer|Method\w*))\s*\(/gm)) {
    out.set(m[1], `${m[2]}${callAt(src, m.index + m[0].length - 1)}`);
  }
  return out;
}

/**
 * The serializer's class chain, nearest first, each { source, file, decl, meta }: the class and its
 * backend bases (DRF's own classes end it). A field declared nearer wins.
 */
function chainOf(found, resolveClass, depth = 0) {
  const src = strip(found.source);
  const own = { source: src, file: found.file, decl: declaredFields(src), meta: metaOf(src), bases: classBases(found.source) };
  const out = [own];
  if (depth > 3) return out;
  for (const b of own.bases) {
    if (FRAMEWORK.test(b)) continue;
    const base = resolveClass(b, found.file, found.source);
    if (base) out.push(...chainOf(base, resolveClass, depth + 1));
  }
  return out;
}

const isModelSerializer = (chain) => chain.some((c) => c.bases.some((b) => /^(?:ModelSerializer|HyperlinkedModelSerializer)$/.test(b)));

/** The attribute names a Django model class and its backend bases define (fields, properties, methods). */
export function modelAttributes(found, resolveClass, depth = 0) {
  const out = new Set(['id', 'pk']);
  if (!found) return out;
  const src = strip(found.source);
  for (const m of src.matchAll(/^ {4}(\w+)\s*(?::[^=\n]*)?=/gm)) { out.add(m[1]); out.add(`${m[1]}_id`); }
  for (const m of classMethods(found.source)) out.add(m.name);
  if (depth < 4) {
    for (const b of classBases(found.source)) {
      if (/^(?:Model|models)$/.test(b)) continue;
      const base = resolveClass(b, found.file, found.source);
      if (base) for (const a of modelAttributes(base, resolveClass, depth + 1)) out.add(a);
    }
  }
  return out;
}

/**
 * { writeOnly: [names], conditional: [names], marked?: [names] } for a resolved serializer class
 * ({ file, source }).
 * `resolveClass`: python-calls.mjs classResolver over the backend files.
 */
export function serializerResponseFacts(found, resolveClass) {
  const chain = chainOf(found, resolveClass);
  // A to_representation of its own builds the keys itself: nothing here can be read from the fields.
  if (chain.some((c) => /^ {4}def to_representation\(/m.test(c.source))) return { writeOnly: [], conditional: [], ownRepresentation: true };
  const decl = new Map();
  for (const c of [...chain].reverse()) for (const [k, v] of c.decl) decl.set(k, v);
  const meta = chain.find((c) => c.meta.fields)?.meta || chain[0].meta;
  const extraWrite = new Set(chain.flatMap((c) => [...c.meta.writeOnly]));
  const extraRead = new Set(chain.flatMap((c) => [...c.meta.readOnly]));
  const model = isModelSerializer(chain);
  const names = meta.fields || [...decl.keys()];
  let attrs = null;
  if (model) {
    const modelName = chain.map((c) => c.meta.model).find(Boolean);
    const holder = chain.find((c) => c.meta.model === modelName) || chain[0];
    const m = modelName ? resolveClass(modelName, holder.file, holder.source) : null;
    attrs = m ? modelAttributes(m, resolveClass) : null;
  }
  const writeOnly = [];
  const conditional = [];
  const marked = [];
  for (const n of names) {
    const call = decl.get(n);
    if (extraWrite.has(n) || (call && kwTrue(call, 'write_only'))) { writeOnly.push(n); continue; }
    if (!call) continue;
    const type = /^[\w.]+/.exec(call)[0].split('.').pop();
    // A plain Serializer mostly documents a dict the view builds: its required=False (and its own
    // default= or allow_null=) says nothing about the dict, so a marked key waits for a decision.
    if (!model) { if (kwFalse(call, 'required')) marked.push(n); continue; }
    if (/SerializerMethodField$/.test(type) || kw(call, 'default') || kwTrue(call, 'allow_null')) continue;
    // A ModelSerializer: a read-only value field the model does not hold.
    const readOnly = kwTrue(call, 'read_only') || extraRead.has(n) || /^(?:ReadOnlyField)$/.test(type);
    if (!readOnly || /Serializer$/.test(type) || kw(call, 'source')) continue;
    if (kwFalse(call, 'required') && !attrs?.has(n)) conditional.push(n);
  }
  return marked.length ? { writeOnly, conditional, marked } : { writeOnly, conditional };
}

/** The serializer class behind swagger definition `ref`, resolved from `file`'s imports: { file, source, name } or null. */
export function serializerClassFor(ref, file, readFile, resolveClass) {
  let text = null;
  try { text = readFile(file); } catch { text = null; }
  for (const name of [`${ref}Serializer`, ref]) {
    const found = resolveClass(name, file, text || '');
    if (found) return { ...found, name };
  }
  // Not imported by name there (a Meta.ref_name, or a serializer the view names through a module):
  // the one backend file that defines it.
  if (typeof readFile.grep !== 'function') return null;
  for (const name of [`${ref}Serializer`, ref]) {
    const hits = readFile.grep(name).filter((f) => { try { return new RegExp(`^class ${name}\\b`, 'm').test(readFile(f)); } catch { return false; } });
    if (hits.length === 1) { const found = resolveClass(name, hits[0], ''); if (found) return { ...found, name }; }
  }
  const named = readFile.grep(ref).filter((f) => { try { return new RegExp(`ref_name\\s*=\\s*["']${ref}["']`).test(readFile(f)); } catch { return false; } });
  if (named.length === 1) {
    const text2 = readFile(named[0]);
    const cls = [...text2.matchAll(/^class (\w+)[\s\S]*?ref_name\s*=\s*["'](\w+)["']/gm)].find((m) => m[2] === ref)?.[1];
    const found = cls ? resolveClass(cls, named[0], '') : null;
    if (found) return { ...found, name: cls };
  }
  return null;
}

/** Every object shape with a definition name below `shape`, with its parent's name: [{ ref, parent }]. */
export function shapeRefs(shape, parent = null, out = [], seen = new Set()) {
  if (!shape || typeof shape !== 'object' || seen.has(shape)) return out;
  seen.add(shape);
  if (shape.kind === 'array') return shapeRefs(shape.items, parent, out, seen);
  if (shape.kind === 'map') return shapeRefs(shape.values, parent, out, seen);
  if (shape.kind !== 'object' || !shape.props) return out;
  if (shape.ref) out.push({ ref: shape.ref, parent });
  for (const v of Object.values(shape.props)) shapeRefs(v, shape.ref || parent, out, seen);
  return out;
}

/**
 * Resolve the serializers behind every page's response definitions. `roots`: [{ rel, shape, viewFile }].
 * Returns { entries: { ref: { serializer, file, writeOnly, conditional, marked?, pages } }, problems }.
 */
export function resolveResponseSerializers(roots, readFile) {
  const resolveClass = classResolver(readFile);
  const entries = {};
  const problems = [];
  const fileOf = new Map();
  const pagesOf = new Map();
  for (const { rel, shape, viewFile } of roots) {
    for (const { ref, parent } of shapeRefs(shape)) {
      if (!pagesOf.has(ref)) pagesOf.set(ref, new Set());
      pagesOf.get(ref).add(rel);
      if (entries[ref]) continue;
      const from = (parent && fileOf.get(parent)) || viewFile;
      const found = serializerClassFor(ref, from, readFile, resolveClass) || (from !== viewFile ? serializerClassFor(ref, viewFile, readFile, resolveClass) : null);
      if (!found) { problems.push(`${rel}: the response definition ${ref} names no serializer class the backend defines (looked for ${ref}Serializer from ${from})`); continue; }
      fileOf.set(ref, found.file);
      entries[ref] = { serializer: found.name, file: found.file, ...serializerResponseFacts(found, resolveClass) };
    }
  }
  for (const [ref, e] of Object.entries(entries)) e.pages = [...pagesOf.get(ref)].sort();
  return { entries: Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b))), problems };
}

/**
 * The shape with the facts applied: write-only props removed, conditional ones listed in `optional`
 * (documented "May be absent or null."), and the ones the fill rule proves in `filled` ("Always
 * included; may be null."). `facts`: { ref: { writeOnly, conditional, filled? } }. A new shape;
 * shared sub-shapes are rewritten once.
 */
export function applyResponseFacts(shape, facts, memo = new Map()) {
  if (!shape || typeof shape !== 'object' || !facts) return shape;
  if (memo.has(shape)) return memo.get(shape);
  let out = shape;
  if (shape.kind === 'array') out = { ...shape, items: null };
  else if (shape.kind === 'map') out = { ...shape, values: null };
  else if (shape.kind === 'object' && shape.props) out = { ...shape, props: {} };
  memo.set(shape, out);
  if (shape.kind === 'array') out.items = applyResponseFacts(shape.items, facts, memo);
  else if (shape.kind === 'map') out.values = applyResponseFacts(shape.values, facts, memo);
  else if (shape.kind === 'object' && shape.props) {
    const f = shape.ref ? facts[shape.ref] : null;
    const drop = new Set(f?.writeOnly || []);
    for (const [k, v] of Object.entries(shape.props)) if (!drop.has(k)) out.props[k] = applyResponseFacts(v, facts, memo);
    if (f?.conditional?.length) out.optional = f.conditional.filter((k) => k in out.props);
    if (f?.filled?.length) out.filled = f.filled.filter((k) => k in out.props);
    if (drop.size) out.required = (shape.required || []).filter((k) => !drop.has(k));
  }
  return out;
}

/** The contracts Map and schema lookup with the facts applied to every response shape. */
export function contractsWithResponseFacts(contracts, lookup, facts) {
  if (!facts) return { contracts, lookup };
  const memo = new Map();
  const next = new Map();
  for (const [k, op] of contracts) {
    const responses = new Map([...op.responses].map(([code, sh]) => [code, applyResponseFacts(sh, facts, memo)]));
    next.set(k, { ...op, responses });
  }
  return { contracts: next, lookup: lookup ? (name) => applyResponseFacts(lookup(name), facts) : lookup };
}

/** Differences between the committed facts and a fresh resolution, as problems. */
export function diffResponseSerializers(committed, fresh, file = 'src/data/api/backend-views.json') {
  const out = [];
  for (const [ref, f] of Object.entries(fresh || {})) {
    if (JSON.stringify(committed?.[ref] ?? null) !== JSON.stringify(f)) out.push(`${file}: responseSerializers ${ref} is ${JSON.stringify(committed?.[ref] ?? null)}, the backend now resolves ${JSON.stringify(f)} (run with --write-views)`);
  }
  for (const ref of Object.keys(committed || {})) if (!fresh?.[ref]) out.push(`${file}: responseSerializers ${ref} is behind no page's response now`);
  return out;
}

/** The response shape of every page with a view, before the facts: [{ rel, shape, viewFile }]. */
export function responseRoots(pages, contracts, evidence, lookup, views) {
  const out = [];
  for (const pg of pages) {
    const v = views?.[pg.rel];
    if (!v?.file) continue;
    let shape = null;
    try { shape = pageResponseShape(pg, contracts.get(opKey(pg.method, pg.endpoint)), evidence.pages?.[pg.rel] || {}, lookup); } catch { shape = null; }
    if (shape) out.push({ rel: pg.rel, shape, viewFile: v.file });
  }
  return out;
}

/**
 * The facts the checks apply, and the problems and notes of getting them. With the backend's files
 * (`readFile`) they are resolved fresh and compared with the committed ones (`committed`, from
 * backend-views.json): a difference is a problem at the views commit (`sameCommit`), a note at any
 * other. Offline the committed facts apply. The decisions of backend-evidence.json `responseKeys` are
 * checked against them (response-keys.mjs; their chains re-read with `readFile`). Returns { facts (to
 * commit), applied (with the decisions: what the checks apply), problems, notes }.
 */
export function responseSerializerFacts({ pages, contracts, evidence, lookup, views, readFile = null, committed = null, sameCommit = true }) {
  const keys = (facts) => checkResponseKeys(evidence?.responseKeys, facts, views, readFile);
  if (!readFile) {
    const facts = committed || {};
    return { facts, applied: factsWithDecisions(facts, evidence?.responseKeys), problems: committed ? keys(facts) : ['src/data/api/backend-views.json: no responseSerializers (run with --git <repo> --ref <the Reference commit> --write-views)'], notes: [] };
  }
  const fresh = resolveResponseSerializers(responseRoots(pages, contracts, evidence, lookup, views), readFile);
  const drift = diffResponseSerializers(committed, fresh.entries);
  return { facts: fresh.entries, applied: factsWithDecisions(fresh.entries, evidence?.responseKeys), problems: [...fresh.problems, ...(sameCommit ? drift : []), ...keys(fresh.entries)], notes: sameCommit ? [] : drift };
}

/** The facts every reader of the committed files applies: backend-views.json's with the evidence's decisions. */
export const committedResponseFacts = (views, evidence) => factsWithDecisions(views?.responseSerializers || {}, evidence?.responseKeys);
