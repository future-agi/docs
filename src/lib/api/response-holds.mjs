/**
 * Wrapper and result fields (ruling 105, item 1): a Response field whose value is an object with
 * declared children is described by a generated sentence that lists every child, never by a gloss.
 *
 *   object with declared children           "Holds: `added`, `duplicates`, `errors`, `queue_status`."
 *   array (of arrays) of such objects        "Each item holds: `id`, `name`."
 *   object keyed by ids, each such an object "Each value holds: `id`, `name`."
 *
 * The children come from the same backend shape the contract check compares the page with
 * (contract-compare.mjs comparePage): the response serializer the swagger declares (its declared
 * fields less the write-only ones, and less the conditional ones, which the response holds only
 * sometimes: response-serializers.mjs reads both from the serializer source), or, where the handler
 * declares none, the code-cited shape in backend-evidence.json, whose objects list the keys the code
 * may leave out in "maybe" (proven by the return rule, evidence-presence.mjs and builder-keys.mjs). There
 * every key of an inline object (`{ "object": { ... } }` below the envelope) must be quoted in one of
 * the response's proof needles, which --git re-reads in the handler: the dict literal of the return
 * statement (`{"deleted": True, "archived": True, "queue_id": str(instance.pk)}`), so a child list
 * cannot be written from memory either.
 *
 * Launch review (DOCS-API-SWEEP verify3 round 2, 2026-10-23, finding 1, P2): delete-queue's result was
 * "The archived queue." over {deleted, archived, queue_id}; add-items' "The items added to the queue."
 * over counts; add-rows-from-existing "The rows imported." over {message, rows_added}; duplicate-rows
 * "The rows."; bulk-create-scores "The scores." over {scores, errors}, with `errors` documented
 * nowhere. Each gloss took its words from a serializer class name (QueueAddItemsResultSerializer).
 */
import { parseCompactShape, shapeAt } from './contract-compare.mjs';

/** The response shape the page is compared with (comparePage's rule): evidence first, then the swagger. */
export function pageResponseShape(page, op, ev = {}, lookup = null) {
  if (ev?.response) {
    try { return parseCompactShape(ev.response.shape, lookup); } catch { return null; }
  }
  return op?.responses?.get(page.status) || null;
}

/**
 * What a shape holds, when it is a wrapper: { mode: 'object' | 'item' | 'value', keys: [...], maybe:
 * [...] }, or null (a scalar, a free-form object, an array of scalars, anything the backend does not
 * declare). `keys` is every declared child; `maybe` the ones the code does not provably always send
 * (the shape's `optional`: from response-serializers.mjs, conditional or marked without the fill rule,
 * or from an evidence object's "maybe", which the return rule checks: evidence-presence.mjs), which the
 * generator flags "may be absent or null" (ruling 138). Every child is listed, so no decision can
 * drop one from the list (verify3 of r3, finding 2).
 */
export function wrapperOf(shape) {
  let cur = shape;
  let mode = 'object';
  if (cur?.kind === 'map') { mode = 'value'; cur = cur.values; }
  while (cur?.kind === 'array') { if (mode === 'object') mode = 'item'; else if (mode === 'value') return null; cur = cur.items; }
  if (cur?.kind !== 'object' || !cur.props) return null;
  const optional = new Set(cur.optional || []);
  const keys = Object.keys(cur.props);
  return keys.length ? { mode, keys, maybe: keys.filter((k) => optional.has(k)) } : null;
}

/**
 * Whether the code provably always sends the key a Response field documents: 'maybe' (its parent
 * object lists it in `optional`: "May be absent or null."), 'filled' (in `filled`, the fill rule:
 * "Always included; may be null."), null (always sent, or a key no declared object holds), or
 * 'unknown' (`lossy`: the parent is an object this source declares without children, so --git, which
 * reads the swagger, decides).
 */
export function presenceOf(top, path, lossy = false) {
  const segs = String(path).split('.');
  const key = segs.pop();
  if (/^\{.*\}$/.test(key)) return null;
  let parent = segs.length ? shapeAt(top, segs.join('.')) : top;
  if (parent?.kind === 'map') parent = parent.values;
  while (parent?.kind === 'array') parent = parent.items;
  if (parent?.kind !== 'object' || !parent.props) return lossy && (parent?.kind === 'any' || (parent?.kind === 'object' && !parent.props)) ? 'unknown' : null;
  if (!(key in parent.props)) return null;
  if ((parent.optional || []).includes(key)) return 'maybe';
  if ((parent.filled || []).includes(key)) return 'filled';
  return null;
}

/**
 * Map(`response.<path>` -> { holds }) for every Response field the page documents whose backend shape
 * is a wrapper. `sections`: readPageContract's sections; `root`: pageResponseShape; `lossy`: the shapes
 * come from the REST Reference data, not the swagger.
 */
export function responseHoldsFacts(sections, root, lossy = false) {
  const out = new Map();
  if (!root || root.kind === 'none' || root.kind === 'any') return out;
  const top = root.kind === 'array' ? root.items : root;
  for (const s of sections || []) {
    for (const f of s.fields || []) {
      const slot = `response.${f.path}`;
      if (out.has(slot)) continue;
      const sh = shapeAt(top, f.path);
      const w = wrapperOf(sh);
      const presence = presenceOf(top, f.path, lossy);
      const p = presence === 'unknown' ? { presenceUnknown: true } : presence ? { presence } : {};
      if (w) out.set(slot, { holds: w, ...p });
      else if (presence) out.set(slot, p);
      // From the Reference data (`lossy`), which drops some nested serializers the swagger has: an
      // object it declares without children, or a value it does not type, cannot be checked here, so a
      // Holds sentence there is reported unverified, and --git (the swagger) checks it. From the
      // swagger such a field holds no declared children, and a Holds sentence there fails.
      if (!w && lossy && freeForm(sh)) out.set(slot, { ...(out.get(slot) || {}), freeform: true });
    }
  }
  return out;
}

const freeForm = (shape) => {
  let cur = shape;
  if (cur?.kind === 'map') cur = cur.values;
  while (cur?.kind === 'array') cur = cur.items;
  return (cur?.kind === 'object' && !cur.props) || cur?.kind === 'any';
};

/** The generated sentence for a wrapper (normalised: no trailing full stop). */
export function holdsSentence({ mode, keys }) {
  const lead = mode === 'item' ? 'Each item holds' : mode === 'value' ? 'Each value holds' : 'Holds';
  return `${lead}: ${keys.map((k) => `\`${k}\``).join(', ')}`;
}

const andList = (keys) => {
  const names = keys.map((k) => `\`${k}\``);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

/**
 * The generated sentence after a Holds for its children the code may leave out, or null: "`b` and
 * `c` may be absent or null", "Each of them may be absent or null" (every child), or, when at least
 * four and more than half are, "Every key but `a` may be absent or null" (the shorter list).
 */
export function maybeSentence({ keys = [], maybe = [] } = {}) {
  if (!maybe.length) return null;
  // One key: "`total_rows` may be absent or null", not "Each of them ..." (fix round 2 after ruling 138).
  if (maybe.length === keys.length && keys.length > 1) return 'Each of them may be absent or null';
  const sure = keys.filter((k) => !maybe.includes(k));
  if (maybe.length >= 4 && maybe.length > sure.length) return `Every key but ${andList(sure)} may be absent or null`;
  return `${andList(maybe)} may be absent or null`;
}

export const MAYBE_ABSENT = 'May be absent or null';
export const ALWAYS_NULLABLE = 'Always included; may be null';

// The keys success_response adds, which its own proof carries, and the keys DRF's PageNumberPagination
// sends (framework code, not the backend's), when a proof cites the paginator.
const ENVELOPE = new Set(['status', 'result']);
const DRF_PAGE = new Set(['count', 'next', 'previous', 'results']);

/**
 * Problems: an inline object of an evidence response shape (below the top level, which is the
 * envelope or the paginator's) with a key no proof needle of that response quotes.
 */
export function evidenceChildProblems(rel, response, where = 'src/data/api/backend-evidence.json', lookup = null) {
  const out = [];
  if (!response?.shape) return out;
  // An extra key the named schema already declares (`lookup`) refines that key's shape (an array's
  // entries): the swagger proves the key; its new children are inline objects, quoted as below.
  const declared = (schema) => { try { return new Set(Object.keys((lookup && lookup(schema))?.props || {})); } catch { return new Set(); } };
  const needles = (response.proof || []).map((p) => String(p?.needle || ''));
  const paginated = (response.proof || []).some((p) => /paginat/i.test(`${p?.needle || ''} ${p?.symbol || ''}`));
  const quoted = (k) => needles.some((n) => n.includes(`"${k}"`) || n.includes(`'${k}'`)) || (paginated && DRF_PAGE.has(k));
  const walk = (c, at, depth) => {
    if (!c || typeof c !== 'object') return;
    if ('array' in c) return walk(c.array, `${at}[]`, depth);
    if ('map' in c) return walk(c.map, `${at}{}`, depth);
    const known = c.extra ? declared(c.schema) : null;
    if (c.extra) for (const [k, v] of Object.entries(c.extra)) { if (!quoted(k) && !known.has(k)) out.push(`${where}: ${rel} response: ${at ? `${at}.` : ''}${k} is added to ${c.schema} by the view, and no proof needle of the response quotes "${k}" (cite the line of the handler that sets it)`); walk(v, `${at ? `${at}.` : ''}${k}`, depth + 1); }
    if (!c.object || typeof c.object !== 'object') return;
    for (const [k, v] of Object.entries(c.object)) {
      if (depth > 0 && !quoted(k)) out.push(`${where}: ${rel} response: ${at}.${k} is a child of an inline object, and no proof needle of the response quotes "${k}" (cite the dict literal the handler returns)`);
      else if (depth === 0 && !ENVELOPE.has(k) && !quoted(k)) out.push(`${where}: ${rel} response: ${k} is a top-level key no proof needle quotes (cite the line that sends it)`);
      walk(v, at ? `${at}.${k}` : k, depth + 1);
    }
  };
  walk(response.shape, '', 0);
  return out;
}
