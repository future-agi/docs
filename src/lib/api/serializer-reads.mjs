/**
 * The body contract of a handler with no validated_request decorator (backend-views.json
 * `bodyContract`, ruling 105 item 7): what it reads of request.data, so the never-read check
 * (field-facts.mjs unreadFields) runs on every body page. Read as text; no Python is run.
 *
 *   - keys read by name: `request.data.get("x")`, `request.data["x"]`, the same through an alias
 *     (`data = request.data`), and `serializer.validated_data.get("x")`;
 *   - a serializer the body is handed to and saved (`s = self.get_serializer(data=request.data)` then
 *     `s.save()` or `self.perform_create(s)`; `super().update(request, ...)`; a create, update or
 *     partial_update DRF defines): every writable field the serializer declares, when its save path
 *     hands validated_data on whole (no create or update of its own on a ModelSerializer, or one that
 *     passes `**validated_data`, loops over `validated_data.items()` or calls super with it).
 * Anything else the body is handed to, or a save path the reader cannot follow, claims nothing (null).
 * The writable fields are an over-approximation where DRF adds read_only itself (a model's
 * non-editable id or auto_now_add field listed in Meta.fields): such a field counts as read, so the
 * never-read check can miss it but never marks a read field ignored.
 *
 * Launch review (DOCS-API-SWEEP verify3 round 2, 2026-10-23, finding 6): update-label, create-queue,
 * update-queue, check-config-exists, create- and update-custom-eval-config, createpersona and
 * updatepersona had no body contract, so a field described as working that the handler never reads
 * was caught only by the ledger review.
 */
import { pythonSymbolSource, classMethods, classBases } from './python-source.mjs';
import { classResolver } from './python-calls.mjs';

const strip = (src) => String(src || '').replace(/("""|''')[\s\S]*?\1/g, '""').split('\n').map((l) => l.replace(/(^|\s)#.*$/, '')).join('\n');
const KEY = String.raw`\s*["']([\w-]+)["']`;

/** The call text from `start` (an open parenthesis) to its close. */
function callAt(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return text.slice(start, i + 1);
  }
  return text.slice(start);
}

/** The writable fields a serializer declares: [names], or null when it cannot tell (`__all__`, exclude). */
export function writableFields(source, resolveClass = null, file = null, depth = 0) {
  const src = strip(source);
  const meta = /^ {4}class Meta\b[^\n]*\n((?: {8}[^\n]*\n|\s*\n)*)/m.exec(src)?.[1] || '';
  if (/^\s*fields\s*=\s*["']__all__["']|^\s*exclude\s*=/m.test(meta)) return null;
  const list = (name) => { const m = new RegExp(String.raw`^\s*${name}\s*=\s*([[(][\s\S]*?[\])])`, 'm').exec(meta); return m ? [...m[1].matchAll(/["']([\w-]+)["']/g)].map((x) => x[1]) : null; };
  const metaFields = list('fields');
  const readOnly = new Set(list('read_only_fields') || []);
  for (const m of meta.matchAll(/["'](\w+)["']\s*:\s*\{[^}]*["']read_only["']\s*:\s*True/g)) readOnly.add(m[1]);
  const declared = new Map();
  for (const m of src.matchAll(/^ {4}(\w+)\s*=\s*[\w.]*(?:Field|Serializer|Method\w*)\s*\(/gm)) {
    const call = callAt(src, m.index + m[0].length - 1);
    // A method or read-only field type never takes input (DRF makes it read_only).
    declared.set(m[1], /\bread_only\s*=\s*True/.test(call) || /(?:SerializerMethodField|ReadOnlyField|HiddenField)\s*\($/.test(src.slice(m.index, m.index + m[0].length)));
  }
  // A base serializer of the backend's own: its declared fields too (one level).
  if (resolveClass && depth < 2) {
    for (const b of classBases(source)) {
      if (/^(?:Serializer|ModelSerializer|HyperlinkedModelSerializer|ListSerializer)$/.test(b)) continue;
      const base = resolveClass(b, file, source);
      const fields = base ? writableFields(base.source, resolveClass, base.file, depth + 1) : null;
      for (const f of fields || []) if (!declared.has(f)) declared.set(f, false);
    }
  }
  const names = metaFields || [...declared.keys()];
  return names.filter((n) => !readOnly.has(n) && declared.get(n) !== true);
}

/** Whether a serializer's save path hands validated_data on whole for `action` (true), or null when it cannot tell. */
export function savesWhole(source, action) {
  const name = action === 'create' ? 'create' : 'update';
  const method = classMethods(source).find((m) => m.name === name);
  if (!method) return /\bModelSerializer\b/.test(classBases(source).join(' ')) ? true : null;
  const body = strip(method.source);
  const param = /def\s+\w+\(\s*self\s*,\s*(?:\w+\s*,\s*)?(\w+)/.exec(body)?.[1] || 'validated_data';
  return new RegExp(String.raw`\*\*${param}\b|\b${param}\s*\.\s*items\(\)|super\(\)\s*\.\s*${name}\([^)]*\b${param}\b`).test(body) ? true : null;
}

/** The serializer class a view's get_serializer gives `action`: from get_serializer_class, or serializer_class. */
export function serializerFor(classSource, action) {
  const gsc = classMethods(classSource).find((m) => m.name === 'get_serializer_class');
  if (gsc) {
    const src = strip(gsc.source);
    for (const m of src.matchAll(/self\.action\s*(?:==\s*["'](\w+)["']|in\s*[[(]([^\])]*)[\])])\s*:\s*\n\s*return\s+(\w+)/g)) {
      const actions = m[1] ? [m[1]] : [...m[2].matchAll(/["'](\w+)["']/g)].map((x) => x[1]);
      if (actions.includes(action)) return m[3];
    }
    const last = [...src.matchAll(/^\s{8}return\s+(\w+)\s*$/gm)].pop();
    if (last) return last[1];
  }
  return /^ {4}serializer_class\s*=\s*(\w+)/m.exec(classSource)?.[1] || null;
}

/**
 * The contract for a resolved view (backend-views.json entry fields: file, symbol, handler), or null.
 * `readFile(path)` reads the backend at the pinned commit.
 */
export function unvalidatedBodyContract(readFile, view) {
  let text;
  try { text = readFile(view.file); } catch { return null; }
  const cls = String(view.symbol).split('.')[0];
  const classSource = pythonSymbolSource(text, cls);
  if (!classSource) return null;
  const action = view.handler === 'partial_update' ? 'update' : view.handler;
  const handler = classMethods(classSource).find((m) => m.name === view.handler);
  const reads = new Set();
  let serializer = null;
  let saved = false;
  if (handler) {
    let code = strip(handler.source);
    // partial_update that sets partial and calls self.update: read update.
    if (/return\s+self\.update\(\s*request/.test(code)) code += `\n${strip(classMethods(classSource).find((m) => m.name === 'update')?.source)}`;
    // An alias is a statement (`data = request.data`), not a keyword argument (`data=request.data`).
    const aliases = ['request\\.data', ...[...code.matchAll(/^\s*(\w+)\s*=\s*request\.data\s*$/gm)].map((m) => m[1])];
    for (const a of aliases) for (const m of code.matchAll(new RegExp(String.raw`(?<![\w.])${a}\s*(?:\.\s*get\(|\[)${KEY}`, 'g'))) reads.add(m[1]);
    // A key tested for presence (`"config" in data`) is read by name.
    for (const a of aliases) for (const m of code.matchAll(new RegExp(String.raw`["']([\w-]+)["']\s+(?:not\s+)?in\s+${a}\b`, 'g'))) reads.add(m[1]);
    for (const m of code.matchAll(new RegExp(String.raw`\b\w+\.validated_data\s*(?:\.\s*get\(|\[)${KEY}`, 'g'))) reads.add(m[1]);
    // Every other use of the body: as data= of a serializer construction, or nothing.
    for (const a of aliases) {
      for (const m of code.matchAll(new RegExp(String.raw`(?<![\w.])${a}\b(?!\s*(?:\.\s*get\(|\[|=(?!=)))`, 'g'))) {
        const before = code.slice(Math.max(0, m.index - 200), m.index);
        if (new RegExp(String.raw`["'][\w-]+["']\s+(?:not\s+)?in\s+$`).test(before)) continue;
        if (/\bdata\s*=\s*$/.test(before) || /^\s*\w+\s*=\s*$/.test(before.split('\n').pop())) continue;
        if (/^\s*\.\s*(?:get|copy)\b/.test(code.slice(m.index + m[0].length))) continue;
        return null;
      }
    }
    const made = new RegExp(String.raw`\b(\w+)\s*=\s*(self\.get_serializer|\w+Serializer)\(([\s\S]*?)\)\s*\n`).exec(code);
    if (made && /\bdata\s*=/.test(made[3])) {
      const v = made[1];
      serializer = made[2] === 'self.get_serializer' ? serializerFor(classSource, view.handler) : made[2];
      const perform = new RegExp(String.raw`self\.perform_(create|update)\(\s*${v}\s*\)`).exec(code);
      saved = new RegExp(String.raw`\b${v}\.save\(`).test(code) || Boolean(perform && /\.save\(/.test(strip(classMethods(classSource).find((m) => m.name === `perform_${perform[1]}`)?.source || 'serializer.save(')));
    } else if (new RegExp(String.raw`super\(\)\s*\.\s*(?:create|update|partial_update)\(\s*request`).test(code)) {
      serializer = serializerFor(classSource, view.handler);
      const perform = classMethods(classSource).find((m) => m.name === `perform_${action}`);
      saved = !perform || /\.save\(/.test(strip(perform.source));
    }
  } else if (['create', 'update'].includes(action)) {
    serializer = serializerFor(classSource, view.handler);
    const perform = classMethods(classSource).find((m) => m.name === `perform_${action}`);
    saved = !perform || /\.save\(/.test(strip(perform.source));
  } else return null;
  if (serializer && saved) {
    const found = classResolver(readFile)(serializer, view.file, text);
    if (!found || savesWhole(found.source, action) !== true) return null;
    const fields = writableFields(found.source, classResolver(readFile), found.file);
    if (!fields) return null;
    for (const f of fields) reads.add(f);
  }
  if (!reads.size) return null;
  return { complete: true, reads: [...reads].sort(), ...(serializer && saved ? { serializer } : {}) };
}
