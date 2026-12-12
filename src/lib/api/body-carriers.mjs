/**
 * Plain data classes that carry the validated body to code the handler does not call directly: the
 * Temporal workflows and activities a view starts (`CreateDatasetScenarioWorkflowInput(
 * validated_data=validated_data, ...)`). The activity is named by a string (`execute_activity(
 * "create_dataset_scenario_activity", input)`), so no call reaches it; what reads the body is every
 * function whose parameter is annotated with the carrier class. body-reads.mjs follows a body handed
 * to such a class into each of those functions, with `param.field` standing for the body.
 *
 * Conservative, like the reader: a class with a method, a field the argument does not bind to by
 * name or position, a backend without a word search (readFile.grep), or a carrier the reader then
 * passes somewhere it cannot follow, claims nothing.
 *
 * Launch-review finding (r4 docs r3 verify3, P2): createscenario documented add_persona_automatically
 * as "Automatically assign diverse personas"; nothing reads it. CreateScenarioView.post hands
 * validated_data to the Temporal starters (tfc/temporal/simulate/client.py), so the page had no body
 * contract and the check compared nothing.
 */

import { boundParameter, defParameters } from './python-calls.mjs';

// Calls that hand a carrier on by name to a workflow or activity; the receivers are found by their
// annotation, so passing the carrier to one of these is not an unknown use.
export const TRANSPORT = new Set([
  'execute_activity', 'start_activity', 'execute_local_activity', 'execute_child_workflow', 'start_child_workflow',
  'start_workflow', 'start_workflow_sync', 'start_workflow_async', 'execute_workflow', 'signal', 'signal_with_start',
]);

/** The fields of an annotation-only class (`@dataclass` style), in order, or null. */
export function carrierFields(classSource) {
  const lines = String(classSource || '').split('\n');
  if (!/^class \w+\s*(?:\(\s*\))?\s*:/.test(lines[0] || '')) return null;
  const body = lines.slice(1).join('\n').replace(/("""|''')[\s\S]*?\1/g, '');
  const fields = [];
  for (const raw of body.split('\n')) {
    const l = raw.replace(/#.*$/, '');
    if (!l.trim()) continue;
    if (!/^ {4}\S/.test(l)) { if (/^ {5,}/.test(l)) continue; return null; }
    const m = /^ {4}([A-Za-z_]\w*)\s*:\s*[^=]+?(?:=.*)?$/.exec(l);
    if (!m) return null;
    fields.push(m[1]);
  }
  return fields.length ? fields : null;
}

/** The field of `fields` that `root` binds to in a constructor call's argument text, or null. */
export function carrierField(fields, argsText, root) {
  let position = 0;
  for (const raw of rawArguments(argsText)) {
    const a = raw.trim();
    if (/^\*/.test(a)) { if (a.replace(/^\*+\s*/, '') === root) return null; position = Infinity; continue; }
    const kw = /^([A-Za-z_]\w*)\s*=(?!=)\s*([\s\S]*)$/.exec(a);
    if (kw) { if (kw[2].trim() === root) return fields.includes(kw[1]) ? kw[1] : null; continue; }
    if (a === root) return fields[position] ?? null;
    position++;
  }
  return null;
}

function rawArguments(args) {
  const out = [];
  let depth = 0;
  let cur = '';
  let quote = null;
  for (let i = 0; i < args.length; i++) {
    const ch = args[i];
    if (quote) { cur += ch; if (ch === '\\') cur += args[++i] ?? ''; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

const isTestFile = (p) => /(?:^|\/)(?:tests?|testing)\/|(?:^|\/)(?:test_[^/]*|[^/]*_tests?)\.py$|(?:^|\/)conftest\.py$/.test(p);

/**
 * Every function in the backend with a parameter annotated `cls` (`input: CreateGraphScenarioWorkflowInput`,
 * a method or a module-level def): [{ file, source, param }]. `grep(word)` lists the backend files
 * that contain the word; tests are left out. Null when there is no word search.
 */
export function annotatedReaders(readFile, cls) {
  if (typeof readFile?.grep !== 'function') return null;
  let files;
  try { files = readFile.grep(cls); } catch { return null; }
  if (!Array.isArray(files)) return null;
  const out = [];
  const annotated = new RegExp(String.raw`(?:^|[(,])\s*([A-Za-z_]\w*)\s*:\s*(?:"${cls}"|'${cls}'|${cls})\s*(?=[,)=]|$)`);
  for (const file of files.filter((f) => f.endsWith('.py') && !isTestFile(f))) {
    let text;
    try { text = readFile(file); } catch { return null; }
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const d = /^(\s*)(?:async\s+)?def\s+\w+\s*\(/.exec(lines[i]);
      if (!d) continue;
      const { signature, end } = signatureAt(lines, i);
      const params = signature.slice(signature.indexOf('(') + 1);
      const m = annotated.exec(params.replace(/\s+/g, ' '));
      if (!m) continue;
      out.push({ file, source: defSource(lines, i, end, d[1].length), param: m[1] });
    }
  }
  return out;
}

/** The signature text of the def at line `i` (to its balanced `)`), and the line it ends on. */
function signatureAt(lines, i) {
  let depth = 0;
  let text = '';
  for (let j = i; j < lines.length; j++) {
    for (const ch of lines[j]) {
      if (ch === '(') depth++;
      else if (ch === ')') { depth--; if (depth === 0) return { signature: text + lines[j].slice(0, lines[j].indexOf(ch) + 1), end: j }; }
    }
    text += `${lines[j]}\n`;
  }
  return { signature: text, end: lines.length - 1 };
}

/** The source of a def from line `start`: its signature, then every line indented deeper than `indent`. */
function defSource(lines, start, sigEnd, indent) {
  let end = sigEnd + 1;
  while (end < lines.length && (!lines[end].trim() || /^\s*/.exec(lines[end])[0].length > indent)) end++;
  return lines.slice(start, end).join('\n');
}

/**
 * A reader's normalised source with `param.field` written as one name (`param__field`), so the body
 * reader can follow it as an alias. Returns { source, alias }.
 */
export function carriedSource(normalised, param, field) {
  const alias = `${param}__${field}`;
  return { source: normalised.replace(new RegExp(String.raw`(?<![\w.])${param}\s*\.\s*${field}\b`, 'g'), alias), alias };
}

/**
 * The uses of the carrier `param` (after carriedSource) other than reading another field
 * (`param.scenario_id`): [{ kind: 'call', call } | { kind: 'unknown' }]. A call that hands it on
 * whole is returned so the caller can follow it; any other bare use (returned, copied, stored) is
 * unknown.
 */
export function carrierUses(rawSource, param, calls) {
  const out = [];
  // Plain string literals ("Invalid input") are not uses; an f-string's {param} is.
  const source = rawSource.replace(/(?<![fFrRbB\w])("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g, '""');
  const bare = [...source.matchAll(new RegExp(String.raw`(?<![\w.])${param}\b(?!\s*\.\s*\w)`, 'g'))];
  const handed = calls.filter((c) => rawArguments(c.args).some((a) => a.trim().replace(/^\w+\s*=(?!=)\s*/, '') === param));
  for (const c of handed) out.push({ kind: 'call', call: c });
  // The def line names the parameter once; every call argument use is one more. Anything beyond is unknown.
  const accounted = 1 + handed.reduce((n, c) => n + rawArguments(c.args).filter((a) => a.trim().replace(/^\w+\s*=(?!=)\s*/, '') === param).length, 0);
  if (bare.length > accounted) out.push({ kind: 'unknown' });
  return out;
}

/**
 * follow(call, path, depth, at, caller) for a mapping handed to a carrier class: the union of what
 * every annotated reader reads, or null. `read(source, alias, path, depth, reader)` reads one
 * reader's scope with `alias` standing for the body (body-reads.mjs scopeReads); `resolve` is the
 * function resolver, `resolveClass` the class resolver, `calls(source)` callArguments.
 */
export function carrierFollower({ readFile, resolve, resolveClass, maxFollow, read, calls, normalise }) {
  const visited = new Set();
  const merge = (into, sub) => { for (const x of sub.reads) into.reads.add(x); for (const x of sub.opaque) into.opaque.add(x); };
  // One reader: `param.field` is the body; the carrier itself may only be handed on to a workflow or
  // activity by name (TRANSPORT), to another annotated reader, or to a function followed the same way.
  const scope = (reader, field, path, depth, readers) => {
    const { source, alias } = carriedSource(normalise(reader.source), reader.param, field);
    const out = { reads: new Set(), opaque: new Set() };
    for (const use of carrierUses(source, reader.param, calls(source))) {
      if (use.kind === 'unknown') return null;
      if (TRANSPORT.has(use.call.name)) continue;
      if (use.call.self && readers.some((r) => r.file === reader.file && new RegExp(String.raw`^\s*(?:async\s+)?def\s+${use.call.name}\s*\(`).test(r.source))) continue;
      const fn = use.call.self || use.call.name === '?' ? null : resolve(use.call.name, reader.file, reader.source);
      const params = fn ? defParameters(fn.source) : null;
      const bound = params ? boundParameter(use.call.args, reader.param, params) : null;
      if (!bound || depth + 1 >= maxFollow) return null;
      const next = scope({ file: fn.file, source: fn.source, param: bound }, field, path, depth + 1, readers);
      if (!next) return null;
      merge(out, next);
    }
    const own = read(source, alias, path, depth, reader);
    if (!own) return null;
    merge(out, own);
    return out;
  };
  return (call, path, depth, at, caller) => {
    const cls = resolveClass(call.name, at, caller);
    const fields = cls ? carrierFields(cls.source) : null;
    const field = fields ? carrierField(fields, call.args || '', call.root) : null;
    if (!field) return null;
    const key = `${cls.file}:${call.name}.${field}:${path}`;
    if (visited.has(key)) return { reads: new Set(), opaque: new Set() };
    visited.add(key);
    const readers = annotatedReaders(readFile, call.name);
    if (!readers) return null;
    const out = { reads: new Set(), opaque: new Set() };
    for (const r of readers) {
      const sub = scope(r, field, path, depth, readers);
      if (!sub) return null;
      merge(out, sub);
    }
    return out;
  };
}
