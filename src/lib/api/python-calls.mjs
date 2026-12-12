/**
 * Find the module-level function a Python call names, so the status scan (status-scan.mjs) can read
 * the code a view handler calls: a `def` in the same module, or a name imported with
 * `from <module> import <name>` (at the top of the module or inside the calling function) from a
 * module of the backend. Read as text (python-source.mjs); no Python is run.
 *
 * Launch-review finding (r2 verify3, P3): CreateRunTestView.post and three other run-test handlers
 * call _voice_sim_gate_response, a module-level helper in simulate/views/run_test.py, which imports
 * tfc.ee_gates.voice_sim_gate_response inside its body. That helper answers 403 (plan without voice
 * simulation, upgrade_required) or 402 (a build without the voice code). The scan followed only
 * self.method() calls, so the four pages did not have to name either code.
 */
import { pythonSymbolSource } from './python-source.mjs';

const BACKEND_ROOT = 'futureagi';

/** `from a.b import c, d as e` / `from .x import (f,\n g)` -> [{ module, name, alias }]. */
export function importedNames(text) {
  const out = [];
  const re = /^[ \t]*from[ \t]+(\.*[\w.]*)[ \t]+import[ \t]+(\([^)]*\)|[^\n]+)/gm;
  // Comments go first: `import (  # Graph Scenario Sub-Activity Types (v2+v3)` would close the list
  // at the comment's `)` (workflows.py imports its carrier classes that way).
  const code = String(text || '').replace(/#[^\n]*/g, '');
  let m;
  while ((m = re.exec(code))) {
    const list = m[2].replace(/^\(|\)$/g, '');
    for (const part of list.split(',')) {
      const [name, alias] = part.trim().split(/\s+as\s+/);
      if (/^\w+$/.test(name || '')) out.push({ module: m[1], name, alias: alias?.trim() || name });
    }
  }
  return out;
}

/** The backend file of a module named in `fromFile` ("tfc.ee_gates", ".helpers"): candidate paths. */
export function modulePaths(module, fromFile) {
  let parts;
  if (module.startsWith('.')) {
    const dots = /^\.+/.exec(module)[0].length;
    const dir = fromFile.split('/').slice(0, -1);
    parts = [...dir.slice(0, dir.length - (dots - 1)), ...module.slice(dots).split('.').filter(Boolean)];
  } else {
    parts = [BACKEND_ROOT, ...module.split('.')];
  }
  const base = parts.join('/');
  return [`${base}.py`, `${base}/__init__.py`];
}

/**
 * resolve(name, file, callerSource) -> { file, source } of the function `name` called in `file`,
 * or null when it is not a module-level def of the backend (a class, a builtin, a third-party name).
 */
export function functionResolver(readFile) {
  return symbolResolver(readFile, (src) => /^(?:async )?def /.test(src));
}

/**
 * The same for a class (`raise FeatureUnavailable(...)`): { file, source } of a backend class
 * named in `file`, or null (a library class such as rest_framework's NotFound).
 */
export function classResolver(readFile) {
  return symbolResolver(readFile, (src) => /^class /.test(src));
}

function symbolResolver(readFile, accept) {
  const cache = new Map();
  const read = (p) => {
    if (!cache.has(p)) { try { cache.set(p, readFile(p)); } catch { cache.set(p, null); } }
    return cache.get(p);
  };
  const defs = new Map();
  const defIn = (file, name) => {
    const key = `${file}:${name}`;
    if (!defs.has(key)) {
      const text = read(file);
      const src = text ? pythonSymbolSource(text, name) : null;
      defs.set(key, src !== null && accept(src) ? { file, source: src } : null);
    }
    return defs.get(key);
  };
  // A name imported from django, rest_framework or another library is not backend code: only a
  // module under a top-level package of the backend (one with an __init__.py) is read.
  const packages = new Map();
  const isPackage = (top) => {
    if (!packages.has(top)) packages.set(top, read(`${BACKEND_ROOT}/${top}/__init__.py`) !== null);
    return packages.get(top);
  };
  const moduleImports = new Map();
  const importsOf = (file) => {
    if (!moduleImports.has(file)) moduleImports.set(file, importedNames(read(file) || ''));
    return moduleImports.get(file);
  };
  // A package's __init__.py that re-exports a name (`from .client import start_x`) is followed, to
  // 3 levels: the view imports `from tfc.temporal.simulate import start_x` (createscenario).
  const lookup = (name, file, callerSource, level) => {
    const local = defIn(file, name);
    if (local) return local;
    const imports = [...importedNames(callerSource), ...importsOf(file)];
    const hit = imports.find((i) => i.alias === name);
    if (!hit) return null;
    if (!hit.module.startsWith('.') && !isPackage(hit.module.split('.')[0])) return null;
    for (const p of modulePaths(hit.module, file)) {
      const found = defIn(p, hit.name) || (level < 3 && p.endsWith('/__init__.py') && read(p) !== null ? lookup(hit.name, p, '', level + 1) : null);
      if (found) return found;
    }
    return null;
  };
  return (name, file, callerSource = '') => lookup(name, file, callerSource, 0);
}

/**
 * The parameters of a `def` (its source, from the def line): [{ name, kind }] with kind 'pos'
 * (positional or keyword), 'kw' (keyword-only, after `*`), 'star' (*args) or 'dstar' (**kwargs).
 */
export function defParameters(source) {
  const text = String(source || '');
  const at = /(?:^|\n)\s*(?:async\s+)?def\s+\w+\s*\(/.exec(text);
  if (!at) return null;
  let depth = 1;
  let i = at.index + at[0].length;
  const start = i;
  for (; i < text.length && depth; i++) {
    if ('([{'.includes(text[i])) depth++;
    else if (')]}'.includes(text[i])) depth--;
  }
  const inner = text.slice(start, i - 1).replace(/#[^\n]*/g, '');
  const parts = [];
  let cur = '';
  depth = 0;
  for (const ch of inner) {
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  const out = [];
  let keywordOnly = false;
  for (const raw of parts.map((p) => p.trim()).filter(Boolean)) {
    if (raw === '/') continue;
    if (raw === '*') { keywordOnly = true; continue; }
    const m = /^(\*{0,2})\s*([A-Za-z_]\w*)/.exec(raw);
    if (!m) return null;
    const kind = m[1] === '**' ? 'dstar' : m[1] === '*' ? 'star' : keywordOnly ? 'kw' : 'pos';
    if (kind === 'star') keywordOnly = true;
    out.push({ name: m[2], kind });
  }
  return out;
}

/**
 * The parameter of `params` (defParameters, without self) that the argument `root` binds to in a
 * call's argument text, or null when it is not bound by name or position (a *args, a **kwargs, or
 * `root` not passed alone).
 */
export function boundParameter(argsText, root, params) {
  if (!params) return null;
  const args = [];
  let cur = '';
  let depth = 0;
  let quote = null;
  for (let i = 0; i < argsText.length; i++) {
    const ch = argsText[i];
    if (quote) { cur += ch; if (ch === '\\') { cur += argsText[++i] ?? ''; } else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { args.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  let position = 0;
  for (const a of args) {
    if (/^\*/.test(a)) { if (a.replace(/^\*+\s*/, '') === root) return null; position = Infinity; continue; }
    const kw = /^([A-Za-z_]\w*)\s*=(?!=)\s*([\s\S]*)$/.exec(a);
    if (kw) {
      if (kw[2].trim() !== root) continue;
      const p = params.find((x) => x.name === kw[1] && (x.kind === 'pos' || x.kind === 'kw'));
      return p ? p.name : null;
    }
    if (a === root) {
      const p = params.filter((x) => x.kind === 'pos')[position];
      return p ? p.name : null;
    }
    position++;
  }
  return null;
}
