/**
 * The code a page's handler reaches OUTSIDE its view file, by name (for cite-scope.mjs). From the
 * handler's reach in the view file (cite-scope.mjs handlerReach: the reached methods, the class
 * statements and the top-level blocks they name), every name that the view file imports from a
 * backend module is followed to its class or def (python-calls.mjs resolvers), and from there every
 * name that code uses, in its own file or through that file's imports, to DEPTH levels.
 *
 * A class is reached whole when the framework may call any of its methods: a serializer (DRF calls its
 * validate_* and create), a field, permission, authentication, paginator, throttle, manager, view,
 * exception or task class, and any class with a base outside the backend. A plain helper class (no
 * base, or only backend helper bases, such as GeneralMethods) and a Django model are reached by METHOD:
 * their class-level statements, the methods some reached code names (`self._gm.success_response(`
 * names success_response; a property is named by its attribute), their dunder methods, and for a
 * model the methods Django itself runs on a write (save, delete) and, once that model's own reached
 * methods or code outside models name full_clean, the ones full_clean runs (clean, clean_fields,
 * validate_unique, validate_constraints). A method nothing reached names is
 * out of reach: Persona.clean, which DRF does not run, or GeneralMethods.too_many_requests on a page
 * whose handler never calls it.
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
 * as in scope whatever it was. Its verify (fix round 2, P3, the cross-file form of r2-verify3's
 * sibling-method finding): a class was reached whole, so "More than 60 updates a minute from one key
 * are refused with 429." passed cited to GeneralMethods.too_many_requests (general_methods.py:463), and
 * "An empty description is refused." cited to Persona.clean (persona.py:407); neither runs on update.
 */
import { classMembers, topLevelBlocks } from './cite-scope.mjs';
import { classResolver, functionResolver, importedNames } from './python-calls.mjs';
import { classBases } from './python-source.mjs';
import { serializerFor } from './serializer-reads.mjs';

export const DEPTH = 5;
const NAME = /\b[A-Za-z_]\w*\b/g;
// Classes the framework drives by name: their every method may run without being named.
const DRIVEN = /(?:Serializer|Field|Permission|Authentication|Pagination|Paginator|Throttle|Manager|QuerySet|View|ViewSet|Mixin|Task|Error|Exception|Admin|Form|Filter|Consumer|Command|Middleware|Backend|Handler|Config)$/;
const DUNDER = /^__\w+__$/;
const MODEL_RUNS = new Set(['save', 'delete']);
// Django's Model.full_clean runs these model methods when reached code names full_clean.
const FULL_CLEAN = new Set(['clean', 'clean_fields', 'validate_unique', 'validate_constraints']);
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
  // How a class is reached: 'whole', or by method ('helper', 'model'); see the header.
  const kinds = new Map();
  const kindOf = (f, src, depth = 0) => {
    const key = `${f}:${/^class\s+(\w+)/.exec(src)?.[1]}`;
    if (kinds.has(key)) return kinds.get(key);
    kinds.set(key, 'whole');
    const name = /^class\s+(\w+)/.exec(src)?.[1] || '';
    let kind = DRIVEN.test(name) ? 'whole' : 'helper';
    for (const b of kind === 'whole' ? [] : classBases(src)) {
      if (b === 'object') continue;
      if (b === 'Model') { kind = 'model'; continue; }
      const hit = depth < 4 ? resolveClass(b, f, readText(f) || '') : null;
      const k = hit ? kindOf(hit.file, hit.source, depth + 1) : 'whole';
      if (k === 'whole') { kind = 'whole'; break; }
      if (k === 'model') kind = 'model';
    }
    kinds.set(key, kind);
    return kind;
  };
  const partial = new Map(); // `${file}:${class}` -> { file, kind, members, reached: Set, depth, names: Set }
  const allNames = new Set();
  const outsideModels = new Set(); // names in reached code that is no model class's own
  // Reach a top-level block: a function or a whole class queues its source; a class reached by method
  // queues its class-level statements, and its methods as reached code names them.
  const reachBlock = (f, name, src, depth) => {
    if (!add(f, name)) return;
    const isClass = /^class\s/.test(src);
    const kind = isClass ? kindOf(f, src) : 'whole';
    const b = isClass && kind !== 'whole' ? shared.blocks(f).find((x) => x.name === name) : null;
    if (!b) { queue.push({ file: f, source: code(src), depth }); return; }
    const lines = (readText(f) || '').split('\n');
    const members = classMembers(readText(f) || '', b);
    const inMethod = new Set();
    for (const r of members.methods.values()) for (let n = r.start; n <= r.end; n++) inMethod.add(n);
    partial.set(`${f}:${name}`, { file: f, kind, members, lines, reached: new Set(), depth, names: new Set() });
    const classLevel = [];
    for (let n = b.start; n <= b.end; n++) if (!inMethod.has(n)) classLevel.push(lines[n - 1] ?? '');
    queue.push({ file: f, source: code(classLevel.join('\n')), depth, owner: `${f}:${name}` });
  };
  const growPartials = () => {
    let grew = false;
    for (const [key, p] of partial) {
      for (const [m, r] of p.members.methods) {
        if (p.reached.has(m)) continue;
        const cleans = FULL_CLEAN.has(m) && (p.names.has('full_clean') || outsideModels.has('full_clean'));
        const runs = p.kind === 'model' && (MODEL_RUNS.has(m) || cleans);
        if (!(allNames.has(m) || DUNDER.test(m) || runs)) continue;
        p.reached.add(m);
        // The def line names the method itself, which names nothing it calls.
        const body = p.lines.slice(r.start - 1, r.end).join('\n').replace(/^(\s*(?:async\s+)?def\s+)\w+/m, '$1_');
        queue.push({ file: p.file, source: code(body), depth: p.depth + 1, owner: key });
        grew = true;
      }
    }
    return grew;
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
  // Reached code may name more methods of a class reached by method: repeat until none is new.
  do {
    while (queue.length) {
      const { file: f, source: src, depth, owner } = queue.shift();
      const own = owner && partial.get(owner)?.kind === 'model' ? partial.get(owner).names : outsideModels;
      // A string names no method ("clean" in `CLEAN = "clean", "Clean"`); it may still name a class.
      for (const n of src.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""').match(NAME) || []) { allNames.add(n); own.add(n); }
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
          const b = local.get(n);
          reachBlock(f, n, fileText.split('\n').slice(b.start - 1, b.end).join('\n'), depth + 1);
          continue;
        }
        if (!imported.has(n) || local.has(n)) continue;
        const hit = resolveClass(n, f, src) || resolveFunction(n, f, src);
        if (!hit) continue;
        const blockName = /^(?:class|(?:async\s+)?def)\s+(\w+)/.exec(hit.source)?.[1] || n;
        reachBlock(hit.file, blockName, hit.source, depth + 1);
      }
    }
  } while (growPartials());
  // A line of a block reached by name: in a class reached by method, a class-level line or a reached method.
  const lineReached = (f, b, line) => {
    if (!reached.get(f)?.has(b.name)) return false;
    const p = partial.get(`${f}:${b.name}`);
    if (!p) return true;
    for (const [m, r] of p.members.methods) if (line >= r.start && line <= r.end) return p.reached.has(m);
    return true;
  };
  // A block reached by name through other files (a view-file helper that a task class calls back).
  const reachedBlock = (f, line) => {
    const b = shared.blocks(f).find((x) => line >= x.start && line <= x.end);
    return Boolean(b && lineReached(f, b, line));
  };
  const inScope = (f, line) => {
    if (f === file) return true; // judged by cite-scope.mjs lineInReach (and reachedBlock)
    const t = readText(f);
    if (t === null) return true; // checkCitations reports a missing file
    const b = shared.blocks(f).find((x) => line >= x.start && line <= x.end);
    if (!b) return true; // module level
    return lineReached(f, b, line);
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
