/**
 * Small, line-based readers for the backend's Python source, used by the API checks to cite and to
 * resolve views (src/lib/api/django-urls.mjs). They read the code as text: no Python is run. They
 * rely on the backend's formatting (black: 4-space indents, one statement per line, classes and
 * module-level names at column 0), which its CI enforces.
 */

/**
 * The source of `symbol` in Python `text`, or null: "Class", "Class.method" (with its decorators),
 * or "name" (a module-level function or assignment, such as a settings dict). A class or assignment ends at the
 * next top-level statement; a method at the next decorator or def at its own indentation.
 */
export function pythonSymbolSource(text, symbol) {
  const [cls, meth] = String(symbol).split('.');
  const lines = text.split('\n');
  let start = lines.findIndex((l) => new RegExp(`^class ${cls}\\b`).test(l));
  if (start < 0 && !meth) start = lines.findIndex((l) => new RegExp(`^(?:${cls}\\s*=|(?:async )?def ${cls}\\()`).test(l));
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length && !/^[^\s)\]}]/.test(lines[end])) end++;
  const body = lines.slice(start, end);
  if (!meth) return body.join('\n');
  const b = classMethods(body.join('\n')).find((x) => x.name === meth);
  return b ? b.source : null;
}

/** The methods of a class source: [{ name, decorators: [text], source }] in source order. */
export function classMethods(classSource) {
  const blocks = [];
  let cur = null;
  for (const l of classSource.split('\n').slice(1)) {
    const m = /^(\s+)(@|def |async def )/.exec(l);
    // A decorator or def at method indentation starts a block unless it continues one whose def has
    // not come yet (the decorators above a def belong to it).
    const opens = m && m[1].length === 4 && (!cur || cur.hasDef);
    if (opens) { cur = { lines: [], hasDef: false, name: null }; blocks.push(cur); }
    if (!cur) continue;
    cur.lines.push(l);
    const d = /^ {4}(?:async )?def (\w+)\(/.exec(l);
    if (d && !cur.hasDef) { cur.hasDef = true; cur.name = d[1]; }
  }
  return blocks.filter((b) => b.name).map((b) => {
    const source = b.lines.join('\n');
    const defAt = source.search(/^ {4}(?:async )?def /m);
    return { name: b.name, decorators: splitDecorators(source.slice(0, defAt)), source };
  });
}

function splitDecorators(text) {
  const out = [];
  for (const l of text.split('\n')) {
    if (/^ {4}@/.test(l)) out.push(l.trim());
    else if (out.length && l.trim()) out[out.length - 1] += ' ' + l.trim();
  }
  return out;
}

/** "class Name(A, b.B, Mixin):" (over one or more lines) -> ['A', 'B', 'Mixin'] (last dotted part). */
export function classBases(classSource) {
  const m = /^class \w+\s*(?:\(([\s\S]*?)\))?\s*:/.exec(classSource);
  if (!m || !m[1]) return [];
  return m[1].split(',').map((s) => s.trim()).filter((s) => s && !s.includes('=')).map((s) => s.split('.').pop());
}

/** A class attribute assigned at class level: `name = [A, B]` -> the raw right-hand side, or null. */
export function classAttribute(classSource, name) {
  const lines = classSource.split('\n');
  const i = lines.findIndex((l) => new RegExp(`^ {4}${name}\\s*=`).test(l));
  if (i < 0) return null;
  let text = lines[i].replace(new RegExp(`^ {4}${name}\\s*=\\s*`), '');
  let depth = (text.match(/[[(]/g) || []).length - (text.match(/[\])]/g) || []).length;
  for (let j = i + 1; depth > 0 && j < lines.length; j++) {
    text += ' ' + lines[j].trim();
    depth += (lines[j].match(/[[(]/g) || []).length - (lines[j].match(/[\])]/g) || []).length;
  }
  return text.trim();
}

/** The names in a Python list or tuple literal of names: "[IsAuthenticated, x.Y]" -> ['IsAuthenticated', 'Y']. */
export function nameList(raw) {
  if (raw === null || raw === undefined) return null;
  const inner = raw.replace(/^[[(]\s*/, '').replace(/\s*[\])]\s*(#.*)?$/, '');
  return inner.split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.split('.').pop().replace(/\(\)$/, ''));
}

/** Keyword arguments of a call written as text, "action(detail=True, methods=['post'])" -> { detail: 'True', ... }. */
export function callKeywords(callText) {
  const open = callText.indexOf('(');
  if (open < 0) return {};
  const out = {};
  for (const arg of splitArgs(callText.slice(open + 1, callText.lastIndexOf(')')))) {
    const m = /^(\w+)\s*=\s*([\s\S]+)$/.exec(arg);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

/** Top-level comma-separated arguments of a call's inside, string- and bracket-aware. */
export function splitArgs(text) {
  const out = [];
  let depth = 0;
  let quote = '';
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      cur += c;
      if (c === '\\') { cur += text[++i] ?? ''; continue; }
      if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") { quote = c; cur += c; continue; }
    if (c === '#') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) depth--;
    if (c === ',' && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** The value of a Python string literal (or adjacent literals, "a" "b"), or null. r-prefixes kept literal. */
export function stringLiteral(raw) {
  const parts = [...String(raw).matchAll(/([rRbBfFuU]*)("([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)')/g)];
  if (!parts.length) return null;
  const rest = String(raw).replace(/[rRbBfFuU]*("([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)')/g, '').trim();
  if (rest) return null;
  return parts.map((p) => {
    const v = p[3] ?? p[4];
    return /r/i.test(p[1]) ? v : v.replace(/\\(.)/g, '$1');
  }).join('');
}

/** Every call to one of `names` in `text`, in source order: [{ name, inside, index }]. Comment lines skipped. */
export function findCalls(text, names) {
  const out = [];
  const re = new RegExp(`(?<![\\w.])(${names.join('|')})\\(`, 'g');
  let m;
  while ((m = re.exec(text))) {
    const lineStart = text.lastIndexOf('\n', m.index) + 1;
    if (/^\s*#/.test(text.slice(lineStart, m.index))) continue;
    let depth = 0;
    let quote = '';
    let i = m.index + m[0].length - 1;
    for (; i < text.length; i++) {
      const c = text[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
      if (c === '"' || c === "'") { quote = c; continue; }
      if (c === '#') { while (i < text.length && text[i] !== '\n') i++; continue; }
      if (c === '(') depth++;
      if (c === ')') { depth--; if (depth === 0) break; }
    }
    out.push({ name: m[1], inside: text.slice(m.index + m[0].length, i), index: m.index });
    re.lastIndex = i;
  }
  return out;
}

/**
 * The values of a Django TextChoices (or IntegerChoices) class, "Name" at module level or
 * "Outer.Name" nested one level in a class: ['formal', 'casual', ...] in source order, or null when
 * the class is not there. A nested alias (`SimulationTypeChoices = AgentTypeChoices`) is null: cite the
 * class it names. Members are `NAME = "value", "Label"` or `NAME = "value"` lines.
 */
export function choiceValues(text, symbol) {
  const [outer, inner] = String(symbol).split('.');
  let lines;
  if (!inner) {
    const src = pythonSymbolSource(text, outer);
    if (src === null || !/^class /.test(src)) return null;
    lines = src.split('\n').slice(1);
  } else {
    const src = pythonSymbolSource(text, outer);
    if (src === null) return null;
    const all = src.split('\n');
    const at = all.findIndex((l) => new RegExp(`^ {4}class ${inner}\\b`).test(l));
    if (at < 0) return null;
    lines = [];
    for (const l of all.slice(at + 1)) {
      if (l.trim() && !/^ {8}/.test(l)) break;
      lines.push(l);
    }
  }
  const values = [];
  for (const l of lines) {
    const m = /^\s+[A-Z][A-Z0-9_]*\s*=\s*(?:"([^"]*)"|'([^']*)'|(-?\d+))/.exec(l);
    if (m) values.push(m[1] ?? m[2] ?? Number(m[3]));
  }
  return values;
}
