/**
 * The code a page's handler reaches OUTSIDE its view file, by name (for cite-scope.mjs). From the
 * handler's reach in the view file (cite-scope.mjs handlerReach: the reached methods, the class
 * statements and the top-level blocks they name), every name that the view file imports from a
 * backend module is followed to its class or def (python-calls.mjs resolvers), and from there every
 * name that code uses, in its own file or through that file's imports, to DEPTH levels. A class is
 * reached whole: DRF calls a serializer's validate_* and create, Django a model's methods.
 *
 * The settings.REST_FRAMEWORK classes DRF runs on every request (DEFAULT_AUTHENTICATION_CLASSES,
 * EXCEPTION_HANDLER) are reached too, and DEFAULT_PAGINATION_CLASS when the handler paginates.
 *
 * A citation into another file stands when its line is in a reached block, or at module level (a
 * constant, a settings dict). A view's get_serializer_class reached by the handler names every
 * serializer it can return; only the one it returns for the handler's action is followed (serializer-
 * reads.mjs serializerFor), so a create serializer's validate does not prove an update's behaviour.
 *
 * Launch review (DOCS-API-SWEEP verify after ruling 105, 2026-10-23, P3): updatepersona's multilingual
 * "Requires `language` when `true`" cited PersonaCreateSerializer.validate (persona.py:560), which the
 * update handler never runs (it uses PersonaSerializer); a citation outside the view file was taken
 * as in scope whatever it was.
 */
import { topLevelBlocks } from './cite-scope.mjs';
import { classResolver, functionResolver, importedNames } from './python-calls.mjs';
import { serializerFor } from './serializer-reads.mjs';

export const DEPTH = 5;
const NAME = /\b[A-Za-z_]\w*\b/g;
// Comments and docstrings name things that run nothing.
const code = (src) => String(src || '').replace(/("""|''')[\s\S]*?\1/g, '""').replace(/(^|\s)#[^\n]*/g, '$1');

/**
 * { inScope(file, line) } for one handler. `read(file)` reads a backend file (null or a throw when
 * absent); `view`: { file, text, reachedSource: string, action } where reachedSource is the handler's
 * reached code in the view file and `classSource` the view class (for get_serializer_class).
 */
export function crossFileReach(read, { file, text, reachedSource, classSource = '', action = null, paginates = false }, shared = sharedReader(read)) {
  const { readText, resolveClass, resolveFunction } = shared;
  void text;
  const reached = new Map(); // file -> Set(block name)
  const add = (f, name) => {
    if (!reached.has(f)) reached.set(f, new Set());
    if (reached.get(f).has(name)) return false;
    reached.get(f).add(name);
    return true;
  };
  // The serializers get_serializer_class returns for other actions are not followed.
  let source = code(reachedSource);
  if (classSource && /def get_serializer_class\b/.test(classSource) && action) {
    const own = serializerFor(classSource, action);
    const others = [...classSource.matchAll(/\breturn\s+(\w+Serializer)\b/g)].map((m) => m[1]).filter((n) => n !== own);
    for (const n of new Set(others)) {
      // Drop only the return statements of get_serializer_class, not other uses of the name.
      source = source.replace(new RegExp(String.raw`\breturn\s+${n}\b`, 'g'), 'return _');
    }
  }
  const queue = [{ file, source, depth: 0 }];
  // What DRF runs for every request from settings.REST_FRAMEWORK (the authentication classes and the
  // exception handler), and the default paginator when the handler paginates.
  const pages = paginates || /paginat/i.test(reachedSource);
  for (const seed of shared.settingsSeeds()) {
    if (seed.key === 'DEFAULT_PAGINATION_CLASS' && !pages) continue;
    const t = readText(seed.file);
    const b = t !== null ? shared.blocks(seed.file).find((x) => x.name === seed.name) : null;
    if (b && add(seed.file, seed.name)) queue.push({ file: seed.file, source: code(t.split('\n').slice(b.start - 1, b.end).join('\n')), depth: 1 });
  }
  while (queue.length) {
    const { file: f, source: src, depth } = queue.shift();
    if (depth >= DEPTH) continue;
    const fileText = readText(f) || '';
    const local = new Map(shared.blocks(f).map((b) => [b.name, b]));
    const imported = new Map(shared.imports(f).map((i) => [i.alias, i]));
    for (const imp of importedNames(src)) imported.set(imp.alias, imp);
    const names = new Set(src.match(NAME) || []);
    // A module-level instance (`_gm = GeneralMethods()`): its right-hand side is followed.
    const assigned = shared.assignments(f);
    for (const n of names) {
      if (assigned.has(n) && add(f, `=${n}`)) queue.push({ file: f, source: code(assigned.get(n)), depth: depth + 1 });
    }
    for (const n of names) {
      if (local.has(n) && !(f === file && depth === 0)) {
        if (add(f, n)) { const b = local.get(n); queue.push({ file: f, source: code(fileText.split('\n').slice(b.start - 1, b.end).join('\n')), depth: depth + 1 }); }
        continue;
      }
      if (!imported.has(n) || local.has(n)) continue;
      const hit = resolveClass(n, f, src) || resolveFunction(n, f, src);
      if (!hit) continue;
      const blockName = /^(?:class|(?:async\s+)?def)\s+(\w+)/.exec(hit.source)?.[1] || n;
      if (add(hit.file, blockName)) queue.push({ file: hit.file, source: code(hit.source), depth: depth + 1 });
    }
  }
  // A block reached by name through other files (a view-file helper that a task class calls back).
  const reachedBlock = (f, line) => {
    const b = shared.blocks(f).find((x) => line >= x.start && line <= x.end);
    return Boolean(b && reached.get(f)?.has(b.name));
  };
  const inScope = (f, line) => {
    if (f === file) return true; // judged by cite-scope.mjs lineInReach (and reachedBlock)
    const t = readText(f);
    if (t === null) return true; // checkCitations reports a missing file
    const b = shared.blocks(f).find((x) => line >= x.start && line <= x.end);
    if (!b) return true; // module level
    return Boolean(reached.get(f)?.has(b.name));
  };
  return { inScope, reached, reachedBlock };
}

/** One file cache and one set of resolvers for every handler of a run (each read is a `git show`). */
export function sharedReader(read) {
  const cache = new Map();
  const readText = (f) => {
    if (!cache.has(f)) { let t = null; try { t = read(f); } catch { t = null; } cache.set(f, t); }
    return cache.get(f);
  };
  const reader = (f) => { const t = readText(f); if (t === null) throw new Error(`no ${f}`); return t; };
  const memo = (fn) => { const m = new Map(); return (f) => { if (!m.has(f)) m.set(f, fn(readText(f) || '')); return m.get(f); }; };
  let seeds = null;
  const settingsSeeds = () => {
    if (seeds) return seeds;
    seeds = [];
    const rf = /^REST_FRAMEWORK\s*=\s*\{[\s\S]*?^\}/m.exec(readText(SETTINGS_FILE) || '')?.[0] || '';
    for (const key of SEEDED) {
      const m = new RegExp(`["']${key}["']\\s*:\\s*([\\s\\S]*?)(?:,\\s*\\n\\s*["']|\\n\\})`).exec(rf);
      for (const d of m ? [...m[1].matchAll(/["']([\w.]+)["']/g)].map((x) => x[1]) : []) {
        const parts = d.split('.');
        seeds.push({ key, file: `futureagi/${parts.slice(0, -1).join('/')}.py`, name: parts[parts.length - 1] });
      }
    }
    return seeds;
  };
  const assignments = memo((t) => new Map([...t.matchAll(/^([A-Za-z_]\w*)\s*=\s*([^\n]+)$/gm)].map((m) => [m[1], m[2]])));
  return { readText, resolveClass: classResolver(reader), resolveFunction: functionResolver(reader), blocks: memo(topLevelBlocks), imports: memo(importedNames), assignments, settingsSeeds };
}
const SETTINGS_FILE = 'futureagi/tfc/settings/settings.py';
const SEEDED = ['DEFAULT_AUTHENTICATION_CLASSES', 'EXCEPTION_HANDLER', 'DEFAULT_PAGINATION_CLASS'];
