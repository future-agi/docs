/**
 * Which keys a code-cited response object provably holds: the RETURN RULE, the proof of "always sent"
 * for an object a handler or helper builds as a dict (backend-evidence.json shapes), as the fill rule
 * (response-keys.mjs) is for a documenting serializer. Like the fill rule it reads return statements,
 * not branches: whatever a function returns on success comes out of one of its `return` statements, so
 * a key every success return holds is in every object the function returns.
 *
 * A success return holds a key when it returns
 *   - a dict literal with the key at its top level (`return {"id": str(x.id), ...}`), or that literal as
 *     the first argument of success_response, Response or JsonResponse;
 *   - a name assigned exactly once, by a statement at the function body's own indentation before the
 *     return, to a dict literal with the key (`result = {...}` ... `return result`); a subscript set
 *     `result["k"] = ...` (or `response.data["k"] = ...`) at that indentation before the return adds a
 *     key too. A set inside any block (if, for, try, with ...) only sometimes holds; a pop, del, clear
 *     or update with something other than a literal makes the keys unprovable;
 *   - a call of a function of the same file, or of a method of the same class (`return
 *     _calculate_score_stats(...)`), whose own success returns all hold it (read the same way, to depth 4).
 * Anything else (a serializer's data, a variable built elsewhere, a parameter) is `open`: it proves no
 * key. An error exit (a raise, `self._gm.<anything but success_response>(`, or python-blocks.mjs ERROR on
 * the code with its string literals blanked, so a message saying "refused" is no exit) is no success.
 *
 * Returns { always, built, some, open, returns } as Sets: `always` the keys every success return holds,
 * `built` the keys some success return surely holds (in its literal, or set at the body's indentation),
 * `some` the keys a return may hold (set in a block, popped), `open` whether a return's keys are not
 * all known (a splat, an open base).
 *
 * Launch review (DOCS-API-SWEEP verify after ruling 138, 2026-10-24, finding 1, P2): the eval summary
 * pages said every template summary holds `total_pass_rate`, `total_avg` and `total_choices_avg`, which
 * _calculate_template_summary sets one at a time inside if/elif blocks; the code-cited shapes had no
 * way to say a key may be absent. Finding 4 (P3): the per-evaluation shape left out `avg_score`, which
 * _calculate_score_stats returns; nothing compared a shape with the keys the code builds.
 */
import { pythonSymbolSource } from './python-source.mjs';
import { ERROR, blockRange, statementRange } from './python-blocks.mjs';

const indent = (l) => /^ */.exec(l)[0].length;
const isCode = (l) => { const t = l.trim(); return Boolean(t) && !t.startsWith('#'); };
const DEF = /^\s*(?:async\s+def|def|class)\s/;
const WRAPPER = /^(?:Response|JsonResponse|(?:self\.)?_gm\.success_response|[\w.]*\.success_response)\(\s*/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_DEPTH = 4;

/** `text` with the inside of every string literal and comment blanked (same length, newlines kept). */
export function blankStrings(text) {
  const t = String(text);
  let out = '';
  for (let i = 0; i < t.length;) {
    const c = t[i];
    if (c === '#') {
      const j = t.indexOf('\n', i);
      const end = j < 0 ? t.length : j;
      out += ' '.repeat(end - i);
      i = end;
    } else if (c === '"' || c === "'") {
      const q = t.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
      let j = i + q.length;
      while (j < t.length && !t.startsWith(q, j) && (q.length === 3 || t[j] !== '\n')) j += t[j] === '\\' ? 2 : 1;
      j = Math.min(j, t.length);
      out += q + t.slice(i + q.length, j).replace(/[^\n]/g, ' ') + (t.startsWith(q, j) ? q : '');
      i = t.startsWith(q, j) ? j + q.length : j;
    } else { out += c; i++; }
  }
  return out;
}

/** Whether a return statement's text is an error exit. */
export function isErrorExit(text) {
  const b = blankStrings(text);
  return /^\s*raise\b/.test(b) || /^\s*return\s+self\._gm\.(?!success_response\b)\w+\(/.test(b) || ERROR.test(b);
}

/** The top-level keys of the dict literal whose `{` is at `start` in `text`: { keys, open }. */
export function dictKeys(text, start) {
  const b = blankStrings(text);
  const keys = [];
  let open = false;
  let depth = 0;
  let expectKey = false;
  for (let i = start; i < b.length; i++) {
    const c = b[i];
    if ('([{'.includes(c)) { depth++; if (depth === 1) expectKey = true; continue; }
    if (')]}'.includes(c)) { depth--; if (depth === 0) return { keys, open }; continue; }
    if (depth !== 1) continue;
    if (c === ',') { expectKey = true; continue; }
    if (/\s/.test(c) || !expectKey) continue;
    expectKey = false;
    if (c === '"' || c === "'") {
      const j = b.indexOf(c, i + 1);
      let k = j + 1;
      while (/\s/.test(b[k] || '')) k++;
      if (j > i && b[k] === ':') { keys.push(text.slice(i + 1, j)); i = k; continue; }
    }
    open = true; // a splat (**x), a computed key, a comprehension or a set
  }
  return { keys, open: true };
}

const set = (xs = []) => new Set(xs);
const OPEN = () => ({ always: set(), built: set(), some: set(), open: true });

/** The function at `symbol` as lines: { lines, bodyIndent, skip, cls } or null. */
function functionOf(fileText, symbol) {
  const src = pythonSymbolSource(fileText, symbol);
  if (!src) return null;
  const lines = src.split('\n');
  const h = lines.findIndex((l) => /^\s*(?:async\s+)?def\s/.test(l));
  if (h < 0) return null;
  const [, headEnd] = statementRange(lines, h);
  let first = headEnd + 1;
  while (first < lines.length && !isCode(lines[first])) first++;
  if (first >= lines.length) return null;
  const bodyIndent = indent(lines[first]);
  // Nested defs and classes run when called, not as part of this body.
  const skip = new Set();
  for (let i = first; i < lines.length; i++) {
    if (isCode(lines[i]) && DEF.test(lines[i])) { const [, end] = blockRange(lines, i); for (let j = i; j <= end; j++) skip.add(j); i = end; }
  }
  const statements = [];
  for (let i = first; i < lines.length; i++) {
    if (skip.has(i) || !isCode(lines[i]) || /^\s*[)\]}]/.test(lines[i])) continue;
    const [s, e] = statementRange(lines, i);
    statements.push({ line: s, end: e, text: lines.slice(s, e + 1).join('\n'), top: indent(lines[s]) === bodyIndent });
    // A compound header's body lines follow as statements of their own.
    i = e;
  }
  return { lines, bodyIndent, statements, cls: symbol.includes('.') ? symbol.split('.')[0] : null };
}

/** What a `return <name>` holds, from the statements of `fn` that build `name`. */
function nameKeys(fn, name, r) {
  const n = esc(name);
  const assign = new RegExp(String.raw`^\s*${n}\s*(?::[^=\n]+)?=(?!=)`);
  const sub = new RegExp(String.raw`^\s*${n}(?:\.data)?\[\s*(["'])(\w+)\1\s*\]\s*=(?!=)`);
  const anySub = new RegExp(String.raw`^\s*${n}(?:\.data)?\[`);
  const pop = new RegExp(String.raw`\b${n}(?:\.data)?\.pop\(\s*(["'])(\w+)\1|\bdel\s+${n}(?:\.data)?\[\s*(["'])(\w+)\3\s*\]`);
  // Keys added by something other than a literal: the object may hold more (open); keys removed
  // without a literal name: none is provable.
  const adds = new RegExp(String.raw`\b${n}(?:\.data)?\.(?:update|setdefault)\(|^\s*${n}(?:\.data)?\s*(?:\|=|\+=)`);
  const removes = new RegExp(String.raw`\b${n}(?:\.data)?\.(?:pop|popitem|clear)\(|\bdel\s+${n}\b`);
  const literalUpdate = new RegExp(String.raw`^\s*${n}(?:\.data)?\.update\(\s*\{`);
  const out = { always: set(), built: set(), some: set(), open: false };
  const dominates = (st) => st.top && st.line < r.line;
  const assigns = fn.statements.filter((st) => assign.test(blankStrings(st.text)));
  if (assigns.length !== 1) return OPEN();
  const a = assigns[0];
  const b = blankStrings(a.text);
  const brace = b.indexOf('{', b.search(/=(?!=)/));
  const rhs = b.slice(b.search(/=(?!=)/) + 1).trim();
  if (rhs.startsWith('{')) {
    const d = dictKeys(a.text, brace);
    out.open ||= d.open;
    for (const k of d.keys) (dominates(a) ? out.always : out.some).add(k);
  } else out.open = true;
  for (const st of fn.statements) {
    const bt = blankStrings(st.text);
    const m = sub.exec(st.text);
    if (m && anySub.test(bt)) { (dominates(st) ? out.always : out.some).add(m[2]); continue; }
    if (anySub.test(bt) && /\]\s*=(?!=)/.test(bt)) { out.open = true; continue; }
    if (literalUpdate.test(bt)) {
      const d = dictKeys(st.text, bt.indexOf('{'));
      out.open ||= d.open;
      for (const k of d.keys) (dominates(st) ? out.always : out.some).add(k);
      continue;
    }
    const p = pop.exec(st.text);
    if (p) { const k = p[2] || p[4]; out.always.delete(k); out.some.add(k); continue; }
    if (removes.test(bt)) { out.open = true; for (const k of out.always) out.some.add(k); out.always.clear(); } else if (adds.test(bt)) out.open = true;
  }
  for (const k of out.always) out.built.add(k);
  return out;
}

/** What one success return holds. */
function returnKeys(ctx, fn, r, depth, seen) {
  const expr = r.text.replace(/^\s*return\b\s*/, '');
  const b = blankStrings(expr);
  const literal = (at) => { const d = dictKeys(expr, at); return { always: set(d.keys), built: set(d.keys), some: set(), open: d.open }; };
  if (b.startsWith('{')) return literal(0);
  const w = WRAPPER.exec(b);
  if (w) {
    if (b[w[0].length] === '{') return literal(w[0].length);
    const n = /^(\w+)\s*[,)]/.exec(b.slice(w[0].length));
    return n ? nameKeys(fn, n[1], r) : OPEN();
  }
  const bare = /^(\w+)\s*$/.exec(b.trim());
  if (bare && bare[1] !== 'None') return nameKeys(fn, bare[1], r);
  const call = /^(?:(self)\.)?(\w+)\(/.exec(b);
  if (call && depth < MAX_DEPTH) {
    const target = call[1] ? (fn.cls ? `${fn.cls}.${call[2]}` : null) : new RegExp(String.raw`^(?:async\s+)?def ${esc(call[2])}\(`, 'm').test(ctx.fileText) ? call[2] : null;
    if (target) return analyze(ctx, target, depth + 1, seen);
  }
  return OPEN();
}

function analyze(ctx, symbol, depth, seen) {
  if (seen.has(symbol)) return OPEN();
  const fn = functionOf(ctx.fileText, symbol);
  if (!fn) return { ...OPEN(), missing: true };
  const inner = new Set([...seen, symbol]);
  const results = fn.statements
    .filter((st) => /^\s*return\b/.test(st.text) && !isErrorExit(st.text))
    .map((st) => returnKeys(ctx, fn, st, depth, inner));
  if (fn.statements.some((st) => /^\s*yield\b/.test(blankStrings(st.text))) || !results.length) return OPEN();
  const always = set([...results[0].always].filter((k) => results.every((x) => x.always.has(k))));
  const built = set(results.flatMap((x) => [...x.built]));
  const some = set(results.flatMap((x) => [...x.some, ...x.built].filter((k) => !always.has(k))));
  return { always, built, some, open: results.some((x) => x.open), returns: results.length };
}

/**
 * What the objects `symbol` (a function or Class.method of `fileText`) returns on success hold:
 * { always, built, some, open, returns, missing? }.
 */
export function builderKeys(fileText, symbol) {
  return analyze({ fileText: String(fileText || '') }, symbol, 0, new Set());
}
