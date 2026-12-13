/**
 * Which paths of a Python function reach a line, read from its block structure as text (no Python is
 * run; black formatting, 4-space indents). Used by response-keys.mjs to judge whether a response key
 * is set on every success path of a handler or only on some.
 *
 * A line is on a CONDITIONAL path when, inside its function:
 *   - an if, elif, else, except, match or case block holds it ("block"); or
 *   - an earlier `if` or `elif` block at the level of one of its enclosing statements ends its body with
 *     a `return` that is no error exit ("guard": `if preview: return self._validate_conversion(...)`
 *     makes everything after it the not-preview path). A guard that returns an error
 *     (`return self._gm.bad_request(...)`) only ends a failure path and is not counted.
 * Loops, try, finally and with blocks are no branch (a key set in a loop body is in every item the loop
 * builds), and neither is a conditional expression inside a statement
 * (`"warnings": warnings if warnings else None`). A nested def ends the walk: its body runs when it is
 * called.
 */
const BRANCH = /^(?:if|elif|else|except|case|match)\b/;
const GUARD = /^(?:if|elif)\b/;
const DEF = /^(?:async\s+)?def\b/;
export const EXIT = /^(?:return|raise)\b/;
// An error exit names an error response or raises (a backstop on code, not on prose; the review reads it).
export const ERROR = /\braise\b|bad_request|not_found|forbidden|unauthori[sz]ed|refus|denied|payment_required|conflict|error_response|server_error|HTTP_[45]\d\d|status\s*=\s*[45]\d\d/i;
const indent = (l) => /^ */.exec(l)[0].length;
const isCode = (l) => { const t = l.trim(); return Boolean(t) && !t.startsWith('#'); };

/** The lines of the block a header at line `h` opens: [h, end] (0-based, inclusive). */
export function blockRange(lines, h) {
  const base = indent(lines[h]);
  let end = h;
  for (let i = h + 1; i < lines.length; i++) {
    if (!isCode(lines[i])) continue;
    if (indent(lines[i]) <= base && !/^\s*[)\]}]/.test(lines[i])) break;
    end = i;
  }
  return [h, end];
}

/** Whether the block at header `h` ends its own body with a return that is no error exit. */
function returnsSuccess(lines, h) {
  const [, end] = blockRange(lines, h);
  const body = indent(lines[h]) + 4;
  let last = null;
  // The last statement that opens at the body's indent (a closing bracket only ends one).
  for (let i = h + 1; i <= end; i++) if (isCode(lines[i]) && indent(lines[i]) === body && !/^\s*[)\]}]/.test(lines[i])) last = i;
  if (last === null || !/^return\b/.test(lines[last].trim())) return false;
  // The returned expression may span lines: read the whole statement.
  const [s, e] = statementRange(lines, last);
  return !ERROR.test(lines.slice(s, e + 1).join('\n'));
}

/**
 * Where `needle` stands in a function's source: { count, line, lines, branches } with `line` 1-based,
 * and `branches` every block and guard (see above) on its path, innermost first, each { kind: 'block' |
 * 'guard', header, range: [start, end] } (0-based lines). `count` is how many lines hold the needle;
 * the paths are read only when exactly one does.
 */
export function needleBranch(source, needle) {
  const lines = String(source || '').split('\n');
  const hits = [];
  lines.forEach((l, i) => { if (needle && l.includes(needle)) hits.push(i); });
  if (hits.length !== 1) return { count: hits.length, line: null, lines, branches: [] };
  const at = hits[0];
  const branches = [];
  let min = indent(lines[at]);
  for (let i = at - 1; i >= 0; i--) {
    if (!isCode(lines[i])) continue;
    const n = indent(lines[i]);
    const t = lines[i].trim();
    if (n === min && GUARD.test(t) && t.endsWith(':') && returnsSuccess(lines, i)) branches.push({ kind: 'guard', header: t, range: blockRange(lines, i) });
    if (n >= min) continue;
    min = n;
    if (DEF.test(t)) break;
    if (BRANCH.test(t)) branches.push({ kind: 'block', header: t, range: blockRange(lines, i) });
  }
  return { count: 1, line: at + 1, lines, branches };
}

/** The [start, end] lines of the statement that opens at line `s` (bracket-matched; 0-based). */
export function statementRange(lines, s) {
  let depth = 0;
  for (let i = s; i < lines.length; i++) {
    for (const ch of lines[i].replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""')) {
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
    }
    if (depth <= 0) return [s, i];
  }
  return [s, lines.length - 1];
}
