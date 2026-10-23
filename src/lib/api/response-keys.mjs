/**
 * Whether a response key a documenting serializer marks `required=False` is always sent (DOCS-API-SWEEP
 * fix round 2 after ruling 105, item 1). On a plain Serializer that only documents the dict a handler
 * builds (drf-yasg reads it for the schema; the handler never runs it), `required=False` sets only the
 * schema's `required` list: it says nothing about the dict. So the marker decides nothing; it asks for
 * a decision. backend-evidence.json `responseKeys` records, for every marked key of every serializer
 * behind a page's response (response-serializers.mjs `marked`), whether the page's handler always
 * sends it, with the code that shows it:
 *
 *   "responseKeys": { "<definition>": { "<key>": { "sent": "always" | "sometimes", "why": "...",
 *     "proof": { "<page rel>": <path> | [<path>, ...] } } } }
 *   <path>: [ { "file", "symbol", "needle", "otherwise"?: [needle] }, ..., { ..., "builds"?: needle } ]
 *
 * A path is a chain of links from the page's handler (backend-views.json `symbol`): each later link's
 * class, function or method is named in the needle of the link before it (`return self._format_response(`,
 * then `BulkAnnotationView._format_response`). Every page whose response holds the definition has a
 * proof. With the backend's files (--git) each needle stands on exactly one line of its symbol, and
 * python-blocks.mjs says which paths reach it (a "block" holds it, or a "guard" returned earlier).
 *
 *   "always", one path: the last needle quotes the key ("errors" or 'errors') and no link is on a
 *     conditional path, unless the link says why that does not matter:
 *       - `otherwise`: the error exits (`return` or `raise` of an error) of the other paths out of each
 *         block around it (`if serializer.is_valid():` builds the body; `else:` returns bad_request);
 *       - `builds`, on the last link: the needle of the statement whose literal creates the object
 *         (`logs_result = {`, `payload: ErrorLocalizerTaskPayload = {`): the key is an entry of that
 *         literal, so every object it builds holds the key, and the blocks and guards on the way
 *         decide only whether such an object exists (the logs object only outside aggregation mode).
 *     Or the handler RUNS the serializer on the dict (`EvalConfigUpdateResponseSerializer({...}).data`)
 *     and the key's declaration fills a missing key (allow_null=True or default=: DRF 3.16
 *     Field.get_attribute returns None or the default instead of skipping): the last link is that
 *     declaration in the definition's serializer, and the link before it, which names the serializer,
 *     may stand on several lines (each runs it).
 *   "always", several paths: one per success path (preset and user eval structures; the four builders
 *     of eval-stats metrics); each ends at a needle that quotes the key, and at least two differ in
 *     the blocks or guards on their way.
 *   "sometimes", one path: some link is on a conditional path, and either the last needle quotes the
 *     key (set only there; when only the last link is conditional, no other line of its symbol may
 *     quote the key on an unconditional path, as get-progress's loop does with "name"), or the last
 *     needle does not quote it and is itself conditional: a body built there without the key (the
 *     early `return self._validate_conversion(...)` under `if preview:`, the `"skipped": True,` item).
 * A key decided "sometimes" is conditional: Holds leaves it out, and a reviewed sentence may say when it
 * is there. A key decided "always" is listed.
 *
 * Not seen by these checks (the review covers them): whether `otherwise` lists every other exit, whether
 * several paths are all the success paths, whether another literal builds the same object without an
 * "always" key, whether a body a "sometimes" path ends at lacks the key, and whether every success path
 * runs a filling serializer.
 *
 * Launch review (DOCS-API-SWEEP verify of fix round 1 after ruling 105, 2026-10-23, finding 1, P2): the
 * marker alone decided 41 serializers; 14 pages lost keys their handler always sends, such as `errors`
 * and `warnings` on bulk-annotate-spans (tracer/views/annotation.py _format_response, null when empty)
 * and `user_id`, `name`, `last_active` on get-analytics, and the gate refused the true complete lists.
 */
import { pythonSymbolSource } from './python-source.mjs';
import { ERROR, EXIT, needleBranch, statementRange } from './python-blocks.mjs';

export const EVIDENCE_FILE = 'src/data/api/backend-evidence.json';
export const SENT = Object.freeze(['always', 'sometimes']);

/** The facts with the decisions applied: a marked key decided "sometimes" joins `conditional`. */
export function factsWithDecisions(facts, decisions) {
  if (!facts) return facts;
  const out = {};
  for (const [ref, f] of Object.entries(facts)) {
    const d = decisions?.[ref] || {};
    const cond = f.conditional || [];
    const sometimes = (f.marked || []).filter((k) => d[k]?.sent === 'sometimes' && !cond.includes(k));
    out[ref] = sometimes.length ? { ...f, conditional: [...cond, ...sometimes] } : f;
  }
  return out;
}

const handlerSymbol = (v) => (String(v?.symbol || '').includes('.') ? v.symbol : v?.symbol && v?.handler ? `${v.symbol}.${v.handler}` : null);
const quotes = (needle, key) => needle.includes(`"${key}"`) || needle.includes(`'${key}'`);
const esc = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A line that puts the key in a dict: a literal entry, a subscript assignment, or a keyword argument
// (black writes `stats={` with no spaces, an assignment `stats = ...` with them).
const sets = (line, key) => new RegExp(String.raw`["']${esc(key)}["']\s*:|\[["']${esc(key)}["']\]\s*=(?!=)|(?:^|[(,\s])${esc(key)}=(?!=)`).test(line);
const names = (needle, symbol) => String(symbol).split('.').some((part) => part && new RegExp(String.raw`\b${part}\b`).test(needle));
const oneLine = (s) => typeof s === 'string' && Boolean(s) && !s.includes('\n');
const isLink = (l, last) => l && typeof l.file === 'string' && typeof l.symbol === 'string' && oneLine(l.needle)
  && (l.otherwise === undefined || (Array.isArray(l.otherwise) && l.otherwise.length && l.otherwise.every(oneLine)))
  && (l.builds === undefined || (last && oneLine(l.builds)));
const isDeclaration = (link, key, f) => Boolean(f?.serializer) && link.file === f.file && link.symbol === f.serializer && new RegExp(String.raw`^${key}\s*=`).test(link.needle.trim());
const FILLS = /\ballow_null\s*=\s*True\b|\bdefault\s*=/;

/** The paths of a page's proof: one path, or several. */
const pathsOf = (p) => (Array.isArray(p) && p.length && p.every(Array.isArray) ? p : [p]);

/** Text problems of one path (no backend files needed). */
function pathTextProblems(at, path, key, view, sent, f) {
  if (!Array.isArray(path) || !path.length) return [`${at}: the proof is no chain of links`];
  const bad = path.findIndex((l, i) => !isLink(l, i === path.length - 1));
  if (bad >= 0) return [`${at}: link ${bad + 1} needs file, symbol and a one-line needle (otherwise, when given, one-line needles; builds only on the last link)`];
  const out = [];
  const hs = handlerSymbol(view);
  if (!view?.file || !hs) out.push(`${at}: the page has no handler in backend-views.json`);
  else if (path[0].file !== view.file || path[0].symbol !== hs) out.push(`${at}: the chain starts at ${path[0].file} ${path[0].symbol}, not at the page's handler ${view.file} ${hs}`);
  for (let i = 1; i < path.length; i++) {
    if (!names(path[i - 1].needle, path[i].symbol)) out.push(`${at}: link ${i + 1} (${path[i].symbol}) is not named in link ${i}'s needle ${JSON.stringify(path[i - 1].needle)}`);
  }
  const last = path[path.length - 1];
  if (sent === 'always' && !quotes(last.needle, key) && !(path.length > 1 && isDeclaration(last, key, f))) out.push(`${at}: the last needle ${JSON.stringify(last.needle)} does not quote "${key}" (or declare it in ${f?.serializer || 'the serializer'}, which the link before runs)`);
  return out;
}

/** The error exits of `otherwise` cover each block around the link: problems. */
function otherwiseProblems(at, i, l, branches, src) {
  const out = [];
  const exits = [];
  for (const o of l.otherwise) {
    const e = needleBranch(src, o);
    if (e.count !== 1) { out.push(`${at}: link ${i + 1}'s otherwise ${JSON.stringify(o)} stands ${e.count} times in ${l.symbol} (cite one line)`); continue; }
    const [s, end] = statementRange(e.lines, e.line - 1);
    if (!EXIT.test(e.lines[e.line - 1].trim()) || !ERROR.test(e.lines.slice(s, end + 1).join('\n'))) { out.push(`${at}: link ${i + 1}'s otherwise ${JSON.stringify(o)} is no return or raise of an error`); continue; }
    exits.push(e.line - 1);
  }
  for (const br of branches) {
    if (br.kind === 'guard') out.push(`${at}: link ${i + 1} follows "${br.header}", which returns a success body first: list that path too (several paths)`);
    else if (!exits.some((x) => x < br.range[0] || x > br.range[1])) out.push(`${at}: link ${i + 1} stands under "${br.header}", and no otherwise exit is outside that block`);
  }
  return out;
}

/** How a link stands at --git: { problems, b, src } (b from needleBranch, null when unread). */
function readLink(at, i, l, readSymbol, several = false) {
  const src = readSymbol(l.file, l.symbol);
  if (src === undefined) return { problems: [`${at}: ${l.file} is not in the backend`], b: null };
  if (src === null) return { problems: [`${at}: ${l.symbol} is not in ${l.file}`], b: null };
  const b = needleBranch(src, l.needle);
  if (several ? !b.count : b.count !== 1) return { problems: [`${at}: link ${i + 1}'s needle ${JSON.stringify(l.needle)} stands ${b.count} times in ${l.file} ${l.symbol} (cite one line)`], b: null };
  return { problems: [], b, src };
}

/** Problems of an "always" path at --git; `several`: other paths stand beside it. Returns { problems, mark }. */
function alwaysPath(at, path, key, readSymbol, f, several) {
  const out = [];
  const fill = path.length > 1 && isDeclaration(path[path.length - 1], key, f);
  const mark = [];
  const builds = path[path.length - 1].builds;
  const read = [];
  for (const [i, l] of path.entries()) {
    if (fill && i === path.length - 1) {
      const src = readSymbol(l.file, l.symbol);
      if (typeof src !== 'string') { out.push(`${at}: ${l.symbol} is not in ${l.file}`); continue; }
      const lines = src.split('\n');
      const n = lines.findIndex((x) => x.includes(l.needle));
      const [s, e] = n < 0 ? [0, -1] : statementRange(lines, n);
      if (n < 0 || !FILLS.test(lines.slice(s, e + 1).join('\n'))) out.push(`${at}: ${l.symbol} declares "${key}" without allow_null=True or a default, so DRF skips a missing key (decide "sometimes")`);
      continue;
    }
    const runs = fill && i === path.length - 2;
    const r = readLink(at, i, l, readSymbol, runs);
    out.push(...r.problems);
    if (r.b && !runs) read.push([i, l, r]);
  }
  if (builds && read.length && read[read.length - 1][0] === path.length - 1) {
    // The key is an entry of the literal that builds the object: the paths decide only whether one exists.
    const [, l, r] = read[read.length - 1];
    const s = needleBranch(r.src, builds);
    const range = s.count === 1 ? statementRange(s.lines, s.line - 1) : null;
    if (!range || r.b.line - 1 < range[0] || r.b.line - 1 > range[1]) out.push(`${at}: the last link's builds ${JSON.stringify(builds)} is no single statement of ${l.symbol} that holds the needle`);
    return { problems: out, mark: `builds ${l.symbol}:${s.line}` };
  }
  for (const [i, l, r] of read) {
    const branches = r.b.branches;
    if (!branches.length) continue;
    mark.push(...branches.map((br) => `${l.symbol}:${br.kind}:${br.range[0]}`));
    if (several) continue;
    if (!l.otherwise) out.push(`${at}: decided "always", but link ${i + 1} ${branches[0].kind === 'guard' ? `follows "${branches[0].header}", which returns a success body first` : `stands under "${branches[0].header}"`}: a key set on one path is sent only sometimes (decide "sometimes", name the error exits of the other paths in "otherwise", or list every path)`);
    else out.push(...otherwiseProblems(at, i, l, branches, r.src));
  }
  return { problems: out, mark: mark.join(' ') };
}

/** Problems of a "sometimes" path at --git. */
function sometimesPath(at, path, key, readSymbol) {
  const out = [];
  let before = false;
  let lastRead = null;
  for (const [i, l] of path.entries()) {
    const r = readLink(at, i, l, readSymbol);
    out.push(...r.problems);
    if (!r.b) continue;
    if (i < path.length - 1) { if (r.b.branches.length) before = true; } else lastRead = r;
  }
  if (out.length || !lastRead) return out;
  const last = path[path.length - 1];
  const quoted = quotes(last.needle, key);
  const lastConditional = lastRead.b.branches.length > 0;
  if (!before && !lastConditional) return [`${at}: decided "sometimes", but no link of the chain is on a conditional path: the cited code always ${quoted ? `sends "${key}"` : 'takes this path'} (decide "always", or cite the branch)`];
  if (!quoted && !lastConditional) return [`${at}: the last needle ${JSON.stringify(last.needle)} does not quote "${key}", so it must stand on the path that builds a body without it`];
  if (quoted && !before) {
    const { lines, line } = lastRead.b;
    const other = lines.some((text, n) => { if (n === line - 1 || !sets(text, key)) return false; const o = needleBranch(lastRead.src, text); return o.count === 1 && !o.branches.length; });
    if (other) return [`${at}: decided "sometimes", but ${last.symbol} also sets "${key}" on an unconditional path`];
  }
  return out;
}

/** Problems of one page's proof for `key`. */
function proofProblems(at, proof, key, view, sent, readSymbol, f) {
  const paths = pathsOf(proof);
  if (sent === 'sometimes' && paths.length > 1) return [`${at}: a "sometimes" decision needs one path`];
  const out = paths.flatMap((p, n) => pathTextProblems(paths.length > 1 ? `${at} path ${n + 1}` : at, p, key, view, sent, f));
  if (!readSymbol || out.length) return out;
  if (sent === 'sometimes') return sometimesPath(at, paths[0], key, readSymbol);
  const marks = [];
  for (const [n, p] of paths.entries()) {
    const r = alwaysPath(paths.length > 1 ? `${at} path ${n + 1}` : at, p, key, readSymbol, f, paths.length > 1);
    out.push(...r.problems);
    marks.push(r.mark);
  }
  if (!out.length && paths.length > 1 && new Set(marks).size < 2) out.push(`${at}: the ${paths.length} paths take the same blocks and guards: one path says it, or the paths are not the handler's different success paths`);
  return out;
}

/**
 * Problems: every marked key of `facts` (response-serializers.mjs, committed or fresh) without a
 * decision, every decision that is malformed or names no marked key, and every page whose proof does
 * not stand. `views`: backend-views.json pages; `readFile`: the backend's files (--git), or null
 * (offline: the text checks only).
 */
export function checkResponseKeys(decisions, facts, views, readFile = null, where = EVIDENCE_FILE) {
  const out = [];
  const cache = new Map();
  const readSymbol = readFile ? (file, symbol) => {
    if (!cache.has(file)) { let t; try { t = readFile(file); } catch { t = undefined; } cache.set(file, t ?? undefined); }
    const text = cache.get(file);
    return text === undefined ? undefined : pythonSymbolSource(text, symbol);
  } : null;
  for (const [ref, f] of Object.entries(facts || {})) {
    for (const key of f.marked || []) {
      if (!decisions?.[ref]?.[key]) out.push(`${where}: responseKeys ${ref}.${key}: ${f.serializer || ref} declares "${key}" with required=False, which on a documenting serializer sets only the schema; record whether the handler of ${(f.pages || []).join(', ') || 'its page'} always sends it ("always") or not ("sometimes"), with the code that shows it`);
    }
  }
  for (const [ref, keys] of Object.entries(decisions || {})) {
    const f = facts?.[ref];
    if (!f) { out.push(`${where}: responseKeys ${ref}: no page's response holds this definition`); continue; }
    for (const [key, d] of Object.entries(keys || {})) {
      const at = `${where}: responseKeys ${ref}.${key}`;
      if (!(f.marked || []).includes(key)) { out.push(`${at}: ${f.serializer || ref} does not mark "${key}" required=False (only a marked key takes a decision)`); continue; }
      if (!SENT.includes(d?.sent)) out.push(`${at}: sent must be "always" or "sometimes"`);
      if (!d?.why || typeof d.why !== 'string') out.push(`${at}: no why`);
      const proof = d?.proof && typeof d.proof === 'object' && !Array.isArray(d.proof) ? d.proof : null;
      if (!proof) { out.push(`${at}: proof must map each page of the definition to its chain`); continue; }
      const pages = f.pages || [];
      for (const rel of pages) if (!proof[rel]) out.push(`${at}: no chain for ${rel}, whose response holds ${ref}`);
      for (const rel of Object.keys(proof)) {
        if (!pages.includes(rel)) { out.push(`${at}: ${rel} is not a page whose response holds ${ref}`); continue; }
        if (SENT.includes(d?.sent)) out.push(...proofProblems(`${at} on ${rel}`, proof[rel], key, views?.[rel], d.sent, readSymbol, f));
      }
    }
  }
  return out;
}
