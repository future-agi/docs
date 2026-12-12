/**
 * Presence in code-cited response shapes (backend-evidence.json `response.shape`), ruling 138 extended
 * to them (DOCS-API-SWEEP verify after ruling 138, finding 1, P2). An inline object (`{ "object": {...} }`)
 * or the keys a view adds to a named schema (`{ "schema": ..., "extra": {...} }`) states which of its keys
 * the code may leave out, and which function builds it:
 *
 *   { "object": { ... }, "maybe": ["total_pass_rate", ...], "builder": { "file": "...", "symbol": "..." } }
 *
 * parseCompactShape (contract-compare.mjs) turns `maybe` into the shape's `optional`, so the generator
 * flags those keys "May be absent or null." (and "`x` may be absent or null." in the parent's Holds),
 * as it does for a serializer's conditional fields. A key not in `maybe` is documented as always sent,
 * and that needs the proof builder-keys.mjs reads (the return rule): offline, the object must name a
 * builder that one of the response's proofs cites; under --git every such key must be in every success
 * return of the builder, every key a success return surely builds must be in the shape (a key the code
 * sends that the page does not document fails), and, when no return is open, every key of the shape
 * must be built by some return.
 *
 * A key a builder sets only inside a block (`if total_queries: response.data["total_queries"] = ...`) is
 * not required in the shape: it is sent only on that path, and the return rule cannot tell whether any
 * caller takes it (no page's handler passes total_queries to the paginator at ea12cc3f44).
 *
 * Not checked here: the envelope success_response adds (`status`, `result` at the top) and the keys
 * DRF's paginator sends (`count`, `next`, `previous`, `results`) when a proof cites the paginator; the
 * named schema's own keys (response-serializers.mjs reads its serializer). That the builder's return
 * value is the object at that place in the response is the proof chain's reading (its `why` and
 * needles), as the fill rule takes the page's handler from backend-views.json.
 */
import { builderKeys } from './builder-keys.mjs';

const ENVELOPE = new Set(['status', 'result']);
const DRF_PAGE = new Set(['count', 'next', 'previous', 'results']);
const isLink = (b) => b && typeof b.file === 'string' && typeof b.symbol === 'string' && Object.keys(b).every((k) => k === 'file' || k === 'symbol');

/** Every object of a compact shape whose keys the code builds: [{ at, depth, keys, all, node }]. */
export function evidenceObjects(shape) {
  const out = [];
  const walk = (c, at, depth) => {
    if (!c || typeof c !== 'object') return;
    if ('array' in c) return walk(c.array, `${at}[]`, depth);
    if ('map' in c) return walk(c.map, `${at}{}`, depth);
    if (typeof c.schema === 'string') {
      if (c.extra) out.push({ at: at || '(top)', depth, keys: Object.keys(c.extra), node: c });
      for (const [k, v] of Object.entries(c.extra || {})) walk(v, at ? `${at}.${k}` : k, depth + 1);
      return;
    }
    if (!c.object || typeof c.object !== 'object') return;
    out.push({ at: at || '(top)', depth, keys: Object.keys(c.object), node: c });
    for (const [k, v] of Object.entries(c.object)) walk(v, at ? `${at}.${k}` : k, depth + 1);
  };
  walk(shape, '', 0);
  return out;
}

/** The keys the named schema of a `{ schema, extra }` node declares (from `lookup`), or an empty Set. */
function schemaKeys(lookup, name) {
  if (!lookup || typeof name !== 'string') return new Set();
  try { return new Set(Object.keys(lookup(name)?.props || {})); } catch { return new Set(); }
}

/**
 * Problems of the presence marks of one page's evidence response. `readFile` (the backend at --git)
 * runs the return rule; without it only the marks' form is checked. `lookup` (the backend's named
 * schemas) tells which keys of a `{ schema, extra }` node the schema already declares: an extra key the
 * schema declares refines that key's shape (an array's entries, a map's values: entry-keys.mjs sends
 * those key lists to the generator), and its presence stays the schema's, which response-serializers.mjs
 * reads (DOCS-API-SWEEP fix round 2 after ruling 138); and a key the builder returns that the schema
 * declares is the schema's too.
 */
export function evidencePresenceProblems(rel, response, readFile = null, where = 'src/data/api/backend-evidence.json', lookup = null) {
  const out = [];
  if (!response?.shape) return out;
  const proofs = (response.proof || []).filter((p) => p && typeof p.file === 'string' && typeof p.symbol === 'string');
  const paginated = proofs.some((p) => /paginat/i.test(`${p.needle || ''} ${p.symbol}`));
  const cache = new Map();
  for (const o of evidenceObjects(response.shape)) {
    const at = `${where}: ${rel} response ${o.at}`;
    const maybe = o.node.maybe;
    if (maybe !== undefined && (!Array.isArray(maybe) || !maybe.every((k) => typeof k === 'string'))) { out.push(`${at}: maybe must be a list of its keys`); continue; }
    for (const k of maybe || []) if (!o.keys.includes(k)) out.push(`${at}: maybe names "${k}", which is not one of its keys (${o.keys.join(', ')})`);
    const declared = o.node.schema ? schemaKeys(lookup, o.node.schema) : new Set();
    const exempt = (k) => (o.depth === 0 && ENVELOPE.has(k)) || (paginated && DRF_PAGE.has(k)) || declared.has(k);
    const sure = o.keys.filter((k) => !exempt(k) && !(maybe || []).includes(k));
    const b = o.node.builder;
    if (b !== undefined && !isLink(b)) { out.push(`${at}: builder must be { file, symbol }`); continue; }
    if (b && !proofs.some((p) => p.file === b.file && p.symbol === b.symbol)) out.push(`${at}: the builder ${b.file} ${b.symbol} is cited by no proof of this response (cite the lines that build the object there)`);
    if (!b) {
      if (sure.length) out.push(`${at}: ${sure.map((k) => `"${k}"`).join(', ')} would be documented as always sent, and the object names no builder to prove it (ruling 138): name the function whose every success return holds them in "builder", or list them in "maybe" ("May be absent or null.")`);
      continue;
    }
    if (!readFile) continue;
    if (!cache.has(b.file)) { let t = null; try { t = readFile(b.file); } catch { t = null; } cache.set(b.file, t); }
    const text = cache.get(b.file);
    if (typeof text !== 'string') { out.push(`${at}: the builder's file ${b.file} is not in the backend`); continue; }
    const r = builderKeys(text, b.symbol);
    if (r.missing) { out.push(`${at}: ${b.symbol} is not a function of ${b.file}`); continue; }
    for (const k of sure) {
      if (!r.always.has(k)) out.push(`${at}: "${k}" is not in every object ${b.symbol} returns on success (the return rule, builder-keys.mjs${r.some.has(k) ? ': it is set only on some paths' : r.open ? ': a return it cannot read' : ''}), so it may be absent: list it in "maybe"`);
    }
    // A key a success return surely holds (in its literal, or set at the body's indentation) must be in
    // the shape; a key set only inside a block is not required (see the limitations in the module doc).
    for (const k of r.built) if (!o.keys.includes(k) && !exempt(k)) out.push(`${at}: ${b.symbol} returns "${k}" on a success path, and the shape leaves it out (add it${o.node.schema ? ` to the extra of ${o.node.schema}` : ''}, in "maybe" unless every success return holds it)`);
    if (!r.open) for (const k of o.keys) if (!exempt(k) && !r.built.has(k) && !r.some.has(k)) out.push(`${at}: no success return of ${b.symbol} builds "${k}"`);
  }
  return out;
}
