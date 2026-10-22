// The Try it explorer learns each body field's path, Required flag and type from the page's rendered
// ParamFields (extractBodyMeta, buildMetaPath in ApiExplorer.astro); the API checks learn the same
// from the page source (bodyFields in page-request.mjs). This runs the explorer's own functions on a
// small element tree built the way ParamField.astro, ApiCollapsible.astro and ApiSection.astro render
// (the drift test below pins that markup), for every API page, and requires both readers to agree.
//
// Launch-review finding (r4 docs r3 verify2, P3 5c, round 1): bulk-create-scores writes its item
// fields inside the scores field's description. The explorer read them as top-level fields and Send
// added `value: {}` to the body; a field also read a nested field's Required badge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bodyFields } from './page-request.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const explorer = read('src/components/docs/ApiExplorer.astro');

/** The source of `function name(...) { ... }` in the explorer's script. */
function fnSource(name) {
  const start = explorer.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `no function ${name}`);
  let depth = 0;
  for (let i = explorer.indexOf('{', start); i < explorer.length; i++) {
    if (explorer[i] === '{') depth++;
    else if (explorer[i] === '}' && --depth === 0) return explorer.slice(start, i + 1);
  }
  throw new Error(`unterminated ${name}`);
}
const extractBodyMeta = new Function(`${fnSource('ownPart')}\n${fnSource('buildMetaPath')}\n${fnSource('extractBodyMeta')}\nreturn extractBodyMeta;`)();

// ------------------------------------------------------------------ a small element tree
const SELECTOR = /^((?:\.[\w-]+)+)((?:\[[\w-]+="[^"]*"\])*)$/;
class El {
  constructor(classes = [], attrs = {}, text = '') {
    this.cls = new Set(classes);
    this.attrs = attrs;
    this.text = text;
    this.children = [];
    this.parentElement = null;
    this.classList = { contains: (c) => this.cls.has(c) };
  }
  add(child) { child.parentElement = this; this.children.push(child); return child; }
  getAttribute(name) { return Object.hasOwn(this.attrs, name) ? this.attrs[name] : null; }
  get previousElementSibling() {
    const i = this.parentElement ? this.parentElement.children.indexOf(this) : -1;
    return i > 0 ? this.parentElement.children[i - 1] : null;
  }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  *walk() { for (const c of this.children) { yield c; yield* c.walk(); } }
  matches(selector) {
    // Only the selector forms the explorer uses here; anything else fails the test loudly.
    const m = SELECTOR.exec(selector);
    if (!m) throw new Error(`selector not modelled: ${selector}`);
    const classes = m[1].split('.').filter(Boolean);
    const attrs = [...m[2].matchAll(/\[([\w-]+)="([^"]*)"\]/g)];
    return classes.every((c) => this.cls.has(c)) && attrs.every(([, k, v]) => this.getAttribute(k) === v);
  }
  querySelector(selector) { for (const e of this.walk()) if (e.matches(selector)) return e; return null; }
  querySelectorAll(selector) { return [...this.walk()].filter((e) => e.matches(selector)); }
}

const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
const flag = (tag, name) => new RegExp(`\\s${name}(?=[\\s/>])`).test(tag);

/** A ParamField as ParamField.astro renders it; returns [field, the element its slot fills]. */
function paramField(tag) {
  const kind = ['path', 'query', 'body', 'header'].find((k) => attr(tag, k) !== null) || '';
  const name = (kind ? attr(tag, kind) : attr(tag, 'name')) || '';
  const type = attr(tag, 'type');
  const field = new El(['fapi-param', 'param-field'], { 'data-kind': kind });
  const head = field.add(new El(['fapi-param-header']));
  head.add(new El(['fapi-param-name', 'param-name'], {}, name));
  if (type) {
    const meta = head.add(new El(['fapi-param-meta']));
    meta.add(new El(['fapi-param-type'], {}, type));
    const status = !kind && /^\d{3}$/.test(name);
    if (!status) meta.add(new El([flag(tag, 'optional') || !flag(tag, 'required') ? 'fapi-param-optional' : 'fapi-param-required']));
    if (attr(tag, 'constraint')) meta.add(new El(['fapi-param-constraint'], {}, attr(tag, 'constraint')));
    if (attr(tag, 'default')) meta.add(new El(['fapi-param-default'], {}, `Defaults to ${attr(tag, 'default')}`));
  }
  const desc = field.add(new El(['fapi-param-desc']));
  const values = /\senum=\{(\[[^\]]*\])\}/.exec(tag);
  if (values) {
    const box = field.add(new El(['fapi-param-enum']));
    const list = box.add(new El(['fapi-param-enum-values']));
    for (const v of JSON.parse(values[1])) list.add(new El(['fapi-param-enum-val'], {}, v));
  }
  return [field, desc];
}

/** The element tree of an API page's ParamFields, ResponseFields, ApiCollapsibles and ApiSections. */
function render(source) {
  const doc = new El(['doc']);
  const stack = [{ name: 'doc', slot: doc }];
  const tags = /<(\/?)(ParamField|ResponseField|ApiCollapsible|ApiSection)\b([^>]*?)(\/?)>/g;
  let last = 0;
  for (const m of source.matchAll(tags)) {
    const top = stack.at(-1).slot;
    // Prose between components is a paragraph (an element the explorer's sibling walk steps over).
    if (source.slice(last, m.index).trim()) top.add(new El(['p']));
    last = m.index + m[0].length;
    const [tag, closing, name, , selfClosing] = m;
    if (closing) { if (stack.at(-1).name === name) stack.pop(); continue; }
    let el, slot;
    if (name === 'ParamField') [el, slot] = paramField(tag);
    else if (name === 'ResponseField') {
      el = new El(['fapi-param']);
      el.add(new El(['fapi-param-header'])).add(new El(['fapi-param-name'], {}, attr(tag, 'name') || ''));
      slot = el.add(new El(['fapi-param-desc']));
    } else if (name === 'ApiCollapsible') {
      el = new El(['api-collapsible']);
      el.add(new El(['api-collapsible-trigger']));
      slot = el.add(new El(['api-collapsible-content']));
    } else {
      el = new El(['fapi-section']);
      el.add(new El(['fapi-section-header']));
      slot = el.add(new El(['fapi-section-content']));
    }
    top.add(el);
    if (!selfClosing) stack.push({ name, slot });
  }
  return doc;
}

function apiPages() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.mdx?$/.test(e.name)) out.push(full);
    }
  };
  walk(path.join(ROOT, 'src/pages/docs/api'));
  return out;
}

// ------------------------------------------------------------------ tests
test('the explorer and page-request.mjs read the same body fields on every API page', () => {
  let pages = 0;
  let fields = 0;
  for (const file of apiPages()) {
    const source = fs.readFileSync(file, 'utf8');
    const documented = bodyFields(source);
    if (!documented.length) continue;
    pages++;
    const rel = path.relative(ROOT, file);
    const meta = extractBodyMeta(render(source));
    const byPath = new Map(documented.map((f) => [f.path, f]));
    for (const [p, f] of byPath) {
      fields++;
      const m = meta[p];
      assert.ok(m, `${rel}: the explorer has no ${p}`);
      assert.equal(m.required, f.required, `${rel}: ${p} required`);
      assert.equal(m.type, f.type || 'string', `${rel}: ${p} type`);
      assert.equal(m.top, !p.includes('.'), `${rel}: ${p} top-level`);
    }
    // Any other key is a nested field's bare name kept as a lookup fallback, never a top-level field.
    for (const [key, m] of Object.entries(meta)) {
      if (byPath.has(key)) continue;
      assert.ok(!m.top, `${rel}: ${key} is read as a top-level field the page does not document there`);
      assert.ok([...byPath.keys()].some((p) => p.endsWith(`.${key}`)), `${rel}: ${key} is not a documented field`);
    }
  }
  assert.ok(pages > 60 && fields > 400, `saw ${pages} pages and ${fields} fields`);
});

test('bulk-create-scores: the item fields written inside scores are nested, and notes is both', () => {
  const meta = extractBodyMeta(render(read('src/pages/docs/api/annotations/scores/bulk-create-scores.mdx')));
  const top = Object.keys(meta).filter((k) => meta[k].top).sort();
  assert.deepEqual(top, ['notes', 'project_id', 'queue_item_id', 'scores', 'source_id', 'source_type', 'span_notes', 'span_notes_source_id']);
  for (const k of ['label_id', 'value', 'notes', 'score_source']) assert.equal(meta[`scores.${k}`]?.top, false, `scores.${k}`);
  assert.equal(meta['scores.label_id'].required, true);
  assert.equal(meta['scores.notes'].required, false);
  // The bare name `value` may serve nested lookups, but it is not a top-level field Send adds.
  assert.notEqual(meta.value?.top, true);
});

test('a field reads only its own Required badge, constraint and allowed values', () => {
  const source = [
    '<ApiSection title="Request body">',
    '<ParamField body="filters" type="object">',
    '  Optional filters.',
    '  <ApiCollapsible title="Show 1 property">',
    '    <ParamField body="mode" type="string" required constraint="1-5" enum={["a", "b"]}>The mode.</ParamField>',
    '  </ApiCollapsible>',
    '</ParamField>',
    '<ParamField body="sort" type="object"/>',
    '<ApiCollapsible title="Show 1 property">',
    '  <ParamField body="field" type="string" required>Sort field.</ParamField>',
    '</ApiCollapsible>',
    '</ApiSection>',
  ].join('\n');
  const meta = extractBodyMeta(render(source));
  assert.deepEqual(meta.filters, { required: false, type: 'object', enumVals: [], constraint: '', top: true });
  assert.deepEqual(meta['filters.mode'], { required: true, type: 'string', enumVals: ['a', 'b'], constraint: '1-5', top: false });
  assert.equal(meta.sort.required, false);
  assert.equal(meta['sort.field'].required, true);
  assert.equal(meta['sort.field'].top, false);
  assert.deepEqual(bodyFields(source).map((f) => [f.path, f.required]), [['filters', false], ['filters.mode', true], ['sort', false], ['sort.field', true]]);
});

test('Send adds a missing documented field to the body only when it is a top-level field', () => {
  const build = fnSource('buildBodyForm');
  assert.match(build, /for \(var mk in currentBodyMeta\) \{\s*if \(currentBodyMeta\.hasOwnProperty\(mk\) && currentBodyMeta\[mk\]\.top &&/);
});

test('a body with no required field starts with the fields its sample fills (add-items sent no items)', () => {
  assert.match(fnSource('buildBodyForm'), /attachOptionalPickers\(bodyFields\);\s*if \(requiredKeys\.length === 0\) addSampleOptionals\(sample, optionalKeys\);\s*\}$/);
  const bodyFields = new El(['apx-body-fields']);
  const nested = bodyFields.add(new El(['apx-field'])).add(new El(['apx-optional-picker'], { 'data-prefix': 'items' }));
  const picker = bodyFields.add(new El(['apx-optional-picker'], { 'data-prefix': '' }));
  const clicked = [];
  for (const key of ['items', 'project_id', 'note', 'flag', 'deep']) {
    const item = picker.add(new El(['apx-optional-item'], { 'data-opt-key': key }));
    item.click = () => clicked.push(key);
  }
  nested.add(new El(['apx-optional-item'], { 'data-opt-key': 'items' })).click = () => clicked.push('nested items');
  const addSampleOptionals = new Function('bodyFields', `${fnSource('addSampleOptionals')}\nreturn addSampleOptionals;`)(bodyFields);
  // project_id is a documented field the sample lacks (merged in as ''); note is filled empty.
  addSampleOptionals({ items: [{ source_type: 'trace' }], note: '', flag: false, deep: {} }, ['items', 'project_id', 'note', 'flag', 'deep']);
  assert.deepEqual(clicked, ['items', 'flag', 'deep']);
});

test('the markup this test builds is the markup the components render', () => {
  const pf = read('src/components/docs/ParamField.astro');
  const order = ['<div class="fapi-param param-field" data-kind={paramKind}>', '<div class="fapi-param-header">', 'class="fapi-param-name param-name"',
    'class="fapi-param-type"', 'class="fapi-param-required"', 'class="fapi-param-constraint"', '<div class="fapi-param-desc">', '<slot />',
    '<div class="fapi-param-enum">', 'class="fapi-param-enum-val"'];
  let at = -1;
  for (const s of order) {
    const i = pf.indexOf(s, at + 1);
    assert.ok(i > at, `ParamField.astro: "${s}" is missing or out of order`);
    at = i;
  }
  assert.match(pf, /const paramKind = path \? 'path' : query \? 'query' : body \? 'body' : header \? 'header' : '';/);
  assert.match(pf, /\{type && \(/, 'the Required badge is rendered inside the type block');
  const ac = read('src/components/docs/ApiCollapsible.astro');
  assert.match(ac, /<div class="api-collapsible">\s*<button type="button" class="api-collapsible-trigger">[\s\S]*?<\/button>\s*<div class="api-collapsible-content">\s*<slot \/>\s*<\/div>\s*<\/div>/);
  const rf = read('src/components/docs/ResponseField.astro');
  assert.match(rf, /<div class="fapi-param">\s*<div class="fapi-param-header">/);
  assert.doesNotMatch(rf, /data-kind/, 'a ResponseField is never a body field');
});
