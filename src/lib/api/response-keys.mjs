/**
 * Which response keys a documenting serializer marks `required=False` are always sent (ruling 138,
 * after DOCS-API-SWEEP fix round 2 of ruling 105). On a plain Serializer that only documents the
 * dict a handler builds (drf-yasg reads it for the schema), `required=False` sets only the schema's
 * `required` list, so the marker itself proves neither presence nor absence. Ruling 138 settles what
 * the docs say about such a key: unless the code provably always sends it, it is documented
 * conservatively, "May be absent or null." (in its parent's Holds, "`x` may be absent or null."),
 * which is true whatever the handler does. No decision is recorded for that: a marked key without
 * one is conditional (factsWithDecisions).
 *
 * One proof makes a marked key "always", and it reads no branches: the FILL RULE. The page's handler
 * RUNS the serializer on every success return (`return Response(EvalConfigUpdateResponseSerializer({...}).data)`),
 * and the key's declaration fills a missing key (allow_null=True or default=: DRF 3.16
 * Field.get_attribute returns None or the default for a missing key instead of skipping it), so the
 * key is in every success body, null when the dict lacks it: "Always included; may be null."
 *
 *   "responseKeys": { "<definition>": { "<key>": { "sent": "always", "why": "...",
 *     "proof": { "<page rel>": [ { "file", "symbol": <the page's handler>, "needle": "<Serializer>(" },
 *                                 { "file": <the serializer's file>, "symbol": <the serializer>, "needle": "<key> = ..." } ] } } } }
 *
 * With the backend's files (--git) the check reads the handler's routed method and finds every
 * return statement: each one sends the serializer's output as it is (`return Response(<Serializer>(...).data`,
 * nothing filtered, merged or popped: sendsSerializer) or is an error exit (python-blocks.mjs ERROR: an error response or a raise). A return of anything else (a
 * helper's body, a success dict) fails the decision, whatever branch it stands on, so no reading of
 * if/else/try/loop structure is needed. The declaration must stand in the serializer and carry
 * allow_null=True or default=.
 *
 * The decisions the earlier rounds recorded from chains of needles ("always" through `otherwise`,
 * `builds` or several paths; "sometimes" through a conditional link) are gone: they rested on
 * python-blocks.mjs's reading of guards, which the verify of r3 showed misses early returns in else,
 * except, for, with and nested blocks, conditional splats and pops (verify3, findings 2 and 3, P3).
 * Ruling 138: sometimesPath and needleBranch prove nothing. A decision other than the fill rule fails.
 *
 * Launch review (DOCS-API-SWEEP verify3 of r3, 2026-10-23, finding 1, P2): updateevalconfig said "Only
 * present when `run=true`" for three keys the fill rule proves always sent (null when the dict lacks
 * them), and plant vfy7-flip-sometimes-eval-structure-config dropped `config` from get-eval-structure's
 * Holds through a "sometimes" decision no check refused.
 */
import { pythonSymbolSource } from './python-source.mjs';
import { ERROR, statementRange } from './python-blocks.mjs';

export const EVIDENCE_FILE = 'src/data/api/backend-evidence.json';
export const SENT = Object.freeze(['always']);

/**
 * The facts with the decisions applied: a marked key with an "always" decision is `filled` (always
 * sent, null when missing); every other marked key joins `conditional` (documented "May be absent or
 * null.").
 */
export function factsWithDecisions(facts, decisions) {
  if (!facts) return facts;
  const out = {};
  for (const [ref, f] of Object.entries(facts)) {
    const d = decisions?.[ref] || {};
    const cond = f.conditional || [];
    const marked = f.marked || [];
    const filled = marked.filter((k) => d[k]?.sent === 'always');
    const maybe = marked.filter((k) => !filled.includes(k) && !cond.includes(k));
    out[ref] = marked.length ? { ...f, conditional: [...cond, ...maybe], filled } : f;
  }
  return out;
}

const handlerSymbol = (v) => (String(v?.symbol || '').includes('.') ? v.symbol : v?.symbol && v?.handler ? `${v.symbol}.${v.handler}` : null);
const oneLine = (s) => typeof s === 'string' && Boolean(s) && !s.includes('\n');
const esc = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FILLS = /\ballow_null\s*=\s*True\b|\bdefault\s*=/;
const RETURN = /^return\b/;
const isLink = (l) => l && typeof l.file === 'string' && typeof l.symbol === 'string' && oneLine(l.needle) && Object.keys(l).every((k) => ['file', 'symbol', 'needle'].includes(k));

/** Text problems of a fill proof for `key` on a page (no backend files needed). */
function fillTextProblems(at, path, key, view, f) {
  if (!Array.isArray(path) || path.length !== 2 || !path.every(isLink)) return [`${at}: the proof is two links, [the handler's line that runs ${f?.serializer || 'the serializer'}, the key's declaration in it], each { file, symbol, needle } (ruling 138: the fill rule is the only proof of "always")`];
  const [run, decl] = path;
  const out = [];
  const hs = handlerSymbol(view);
  if (!view?.file || !hs) out.push(`${at}: the page has no handler in backend-views.json`);
  else if (run.file !== view.file || run.symbol !== hs) out.push(`${at}: link 1 is ${run.file} ${run.symbol}, not the page's handler ${view.file} ${hs}`);
  if (!f?.serializer || !run.needle.includes(`${f.serializer}(`)) out.push(`${at}: link 1's needle ${JSON.stringify(run.needle)} does not run ${f?.serializer || 'the serializer'} ("${f?.serializer || 'Serializer'}(")`);
  if (decl.file !== f?.file || decl.symbol !== f?.serializer || !new RegExp(String.raw`^${esc(key)}\s*=`).test(decl.needle.trim())) out.push(`${at}: link 2 must be the declaration of "${key}" in ${f?.file || 'the serializer file'} ${f?.serializer || ''}`.trimEnd());
  return out;
}

/** The index just past the bracket that closes the one opening at `open`, or -1. */
function closeOf(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return i + 1;
  }
  return -1;
}

/**
 * Whether a return statement sends the serializer's output as it is: `return Response(<S>(...).data`
 * or `return self._gm.success_response(<S>(...).data`, the `.data` the call's first argument and
 * nothing after it but other arguments. A comprehension that filters the output, a splat that merges
 * it, or a variable popped first is not this form (verify3 of r3, finding 3).
 */
export function sendsSerializer(statement, serializer) {
  const t = String(statement).replace(/\s+/g, ' ').trim();
  const m = new RegExp(String.raw`^return (?:Response|[\w.]*success_response)\( ?${serializer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\(`).exec(t);
  if (!m) return false;
  const end = closeOf(t, m.index + m[0].length - 1);
  return end > 0 && /^ ?\.data ?(?:[,)])/.test(t.slice(end));
}

/**
 * The return statements of a function's source that neither send `serializer`'s output as it is
 * (sendsSerializer) nor exit with an error: [{ line, text }] (1-based). `runs`: how many send it.
 */
export function strayReturns(source, serializer) {
  const lines = String(source || '').split('\n');
  const stray = [];
  let runs = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!RETURN.test(lines[i].trim())) continue;
    const [s, e] = statementRange(lines, i);
    const text = lines.slice(s, e + 1).join('\n');
    if (sendsSerializer(text, serializer)) runs++;
    else if (!ERROR.test(text)) stray.push({ line: i + 1, text: lines[i].trim() });
    i = e;
  }
  return { stray, runs };
}

/** Problems of a fill proof at --git. */
function fillGitProblems(at, path, key, readSymbol, f) {
  const [run, decl] = path;
  const out = [];
  const src = readSymbol(run.file, run.symbol);
  if (src === undefined) return [`${at}: ${run.file} is not in the backend`];
  if (src === null) return [`${at}: ${run.symbol} is not in ${run.file}`];
  if (!src.includes(run.needle)) out.push(`${at}: ${run.symbol} no longer contains ${JSON.stringify(run.needle)}`);
  const r = strayReturns(src, f.serializer);
  if (!r.runs) out.push(`${at}: no return statement of ${run.symbol} runs ${f.serializer}(...).data`);
  for (const s of r.stray) out.push(`${at}: ${run.symbol} line ${s.line} "${s.text.slice(0, 80)}" returns without running ${f.serializer}(...).data and is no error exit, so "${key}" is not provably in every success body (drop the decision: the key is documented "May be absent or null.")`);
  const ser = readSymbol(decl.file, decl.symbol);
  if (typeof ser !== 'string') return [...out, `${at}: ${decl.symbol} is not in ${decl.file}`];
  const lines = ser.split('\n');
  const n = lines.findIndex((x) => x.includes(decl.needle));
  const [s, e] = n < 0 ? [0, -1] : statementRange(lines, n);
  if (n < 0) out.push(`${at}: ${decl.symbol} no longer contains ${JSON.stringify(decl.needle)}`);
  else if (!FILLS.test(lines.slice(s, e + 1).join('\n'))) out.push(`${at}: ${decl.symbol} declares "${key}" without allow_null=True or a default, so DRF skips a missing key (drop the decision)`);
  return out;
}

/**
 * Problems: every decision that is malformed, names no marked key, is not the fill rule, or (with the
 * backend's files) does not stand. `facts`: response-serializers.mjs facts (committed or fresh);
 * `views`: backend-views.json pages; `readFile`: the backend's files (--git), or null (offline: the
 * text checks only).
 */
export function checkResponseKeys(decisions, facts, views, readFile = null, where = EVIDENCE_FILE) {
  const out = [];
  const cache = new Map();
  const readSymbol = readFile ? (file, symbol) => {
    if (!cache.has(file)) { let t; try { t = readFile(file); } catch { t = undefined; } cache.set(file, t ?? undefined); }
    const text = cache.get(file);
    return text === undefined ? undefined : pythonSymbolSource(text, symbol);
  } : null;
  for (const [ref, keys] of Object.entries(decisions || {})) {
    const f = facts?.[ref];
    if (!f) { out.push(`${where}: responseKeys ${ref}: no page's response holds this definition`); continue; }
    for (const [key, d] of Object.entries(keys || {})) {
      const at = `${where}: responseKeys ${ref}.${key}`;
      if (!(f.marked || []).includes(key)) { out.push(`${at}: ${f.serializer || ref} does not mark "${key}" required=False (only a marked key takes a decision)`); continue; }
      if (!SENT.includes(d?.sent)) { out.push(`${at}: sent is ${JSON.stringify(d?.sent)}; ruling 138 records only "always" proven by the fill rule (a key with no decision is documented "May be absent or null.", so a "sometimes" decision says nothing: remove it)`); continue; }
      if (!d?.why || typeof d.why !== 'string') out.push(`${at}: no why`);
      const proof = d?.proof && typeof d.proof === 'object' && !Array.isArray(d.proof) ? d.proof : null;
      if (!proof) { out.push(`${at}: proof must map each page of the definition to its fill proof`); continue; }
      const pages = f.pages || [];
      for (const rel of pages) if (!proof[rel]) out.push(`${at}: no proof for ${rel}, whose response holds ${ref}`);
      for (const [rel, path] of Object.entries(proof)) {
        if (!pages.includes(rel)) { out.push(`${at}: ${rel} is not a page whose response holds ${ref}`); continue; }
        const text = fillTextProblems(`${at} on ${rel}`, path, key, views?.[rel], f);
        out.push(...text);
        if (!text.length && readSymbol) out.push(...fillGitProblems(`${at} on ${rel}`, path, key, readSymbol, f));
      }
    }
  }
  return out;
}
