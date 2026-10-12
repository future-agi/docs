// Future AGI Management API (Swagger 2.0, committed in the platform repo) ->
// reference shard "rest:futureagi". Pure: takes parsed swagger + parsed MCP catalog.
import { TT, assignSlugs, hash16, makeDoc } from '../lib/model.mjs';

export const REST_ID = 'rest:futureagi';
export const API_BASE = 'https://api.futureagi.com';
const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options'];
const tagSlug = (t) => t.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'untagged';

/** Operation slugs: operationId when unique, else -<method>, else -<sha6(method path)>. */
export function operationSlugs(ops) {
  const count = new Map();
  for (const o of ops) count.set(o.operationId, (count.get(o.operationId) ?? 0) + 1);
  const used = new Set();
  const byMethod = new Map();
  for (const o of ops) byMethod.set(o.operationId + '|' + o.method, (byMethod.get(o.operationId + '|' + o.method) ?? 0) + 1);
  for (const o of ops) {
    let slug = o.operationId;
    if (count.get(slug) > 1) slug = byMethod.get(o.operationId + '|' + o.method) > 1 ? `${o.operationId}-${hash16(o.method + ' ' + o.path).slice(0, 6)}` : `${o.operationId}-${o.method}`;
    if (used.has(slug.toLowerCase())) slug = `${o.operationId}-${hash16(o.method + ' ' + o.path).slice(0, 6)}`;
    used.add(slug.toLowerCase());
    o.slug = slug;
  }
}

const refName = (r) => r.replace('#/definitions/', '');

/** Render a swagger schema as a TypeText, linking $refs to schema symbols. */
export function schemaType(s, idOf, tt = new TT(), depth = 0) {
  if (!s) return tt.add('any');
  if (s.$ref) {
    const n = refName(s.$ref);
    const id = idOf(n);
    return id ? tt.ref(n, { target: id }) : tt.add(n);
  }
  if (s.enum) return tt.add(s.enum.map((v) => JSON.stringify(v)).join(' | '));
  if (s.type === 'array') {
    schemaType(s.items, idOf, tt, depth + 1);
    return tt.add('[]');
  }
  if (s.type === 'object' || s.properties || s.additionalProperties) {
    if (s.additionalProperties && typeof s.additionalProperties === 'object') {
      tt.add('map<string, ');
      schemaType(s.additionalProperties, idOf, tt, depth + 1);
      return tt.add('>');
    }
    return tt.add('object');
  }
  let t = s.type ?? 'any';
  if (s.format) t += `<${s.format}>`;
  return tt.add(t);
}

function constraints(s) {
  const c = [];
  for (const k of ['minLength', 'maxLength', 'minimum', 'maximum', 'pattern']) if (s[k] !== undefined) c.push(`${k}: ${s[k]}`);
  if (s.readOnly) c.push('read-only');
  if (s['x-nullable']) c.push('nullable');
  return c;
}

function fieldDoc(s) {
  const parts = [];
  if (s.description) parts.push(s.description.trim());
  const c = constraints(s);
  if (c.length) parts.push(`Constraints: ${c.join(', ')}.`);
  return makeDoc(parts.join('\n\n'));
}

export function buildRest(swagger, mcpCatalog, { sdkCalls = new Map(), editions = null, mcpIds = new Map() } = {}) {
  const diagnostics = [];
  const defNames = Object.keys(swagger.definitions ?? {}).sort();
  const schemaMod = `${REST_ID}/schemas`;

  // schema symbols (slug = name, case-insensitive clashes get -schema-N)
  const schemaItems = defNames.map((n) => ({ name: n, kind: 'schema' }));
  assignSlugs(schemaItems);
  const schemaId = new Map(schemaItems.map((i) => [i.name, `${schemaMod}/${i.slug}`]));
  const idOf = (n) => schemaId.get(n);

  // operations
  const ops = [];
  for (const [path, item] of Object.entries(swagger.paths ?? {})) {
    for (const method of METHODS) {
      const o = item[method];
      if (!o) continue;
      ops.push({ path, method, op: o, pathParams: item.parameters ?? [], operationId: o.operationId ?? `${method}_${path.replace(/[^A-Za-z0-9]+/g, '_')}` });
    }
  }
  ops.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : METHODS.indexOf(a.method) - METHODS.indexOf(b.method)));
  operationSlugs(ops);

  const mcpByOp = new Map();
  for (const t of mcpCatalog?.tools ?? []) {
    const k = t.source?.operationId;
    if (k) (mcpByOp.get(k) ?? mcpByOp.set(k, []).get(k)).push(t.name);
  }

  const modules = new Map();
  const symbols = [];
  const addModule = (slug, importPath, summary) => {
    if (!modules.has(slug)) modules.set(slug, { id: `${REST_ID}/${slug}`, slug, importPath, ...(summary ? { summary } : {}) });
    return modules.get(slug).id;
  };

  const globalSecurity = (swagger.security ?? []).flatMap((s) => Object.keys(s));
  for (const x of ops) {
    const o = x.op;
    const tag = o.tags?.[0] ?? 'untagged';
    const ts = tagSlug(tag);
    if (ts === 'schemas') diagnostics.push({ code: 'reserved-tag', message: `tag "${tag}" collides with the schemas module`, symbol: x.operationId });
    const modId = addModule(ts, tag);
    const params = [...x.pathParams, ...(o.parameters ?? [])];
    const rest = { method: x.method, path: x.path, operationId: x.operationId, tags: o.tags ?? [] };
    rest.parameters = params.filter((p) => ['path', 'query', 'header'].includes(p.in)).map((p) => {
      const t = p.schema ? schemaType(p.schema, idOf) : schemaType({ type: p.type, format: p.format, items: p.items, enum: p.enum }, idOf);
      const q = { name: p.name, in: p.in, type: t.done() };
      if (p.required) q.required = true;
      const d = fieldDoc(p);
      if (d) q.doc = d;
      return q;
    });
    const body = params.find((p) => p.in === 'body');
    const form = params.filter((p) => p.in === 'formData');
    if (body) rest.requestBody = { contentType: (o.consumes ?? swagger.consumes ?? ['application/json'])[0], required: !!body.required, schema: schemaType(body.schema, idOf).done() };
    else if (form.length) rest.requestBody = { contentType: 'multipart/form-data', required: form.some((p) => p.required), schema: { text: `{ ${form.map((p) => `${p.name}${p.required ? '' : '?'}: ${p.type ?? 'any'}`).join('; ')} }` } };
    rest.responses = Object.entries(o.responses ?? {}).sort(([a], [b]) => (a === 'default') - (b === 'default') || (a < b ? -1 : a > b ? 1 : 0)).map(([status, r]) => {
      const e = { status };
      if (r.description) e.description = r.description;
      if (r.schema) e.schema = schemaType(r.schema, idOf).done();
      return e;
    });
    rest.security = (o.security ? o.security.flatMap((s) => Object.keys(s)) : globalSecurity);
    const badges = [];
    const mcp = mcpByOp.get(x.operationId) ?? [];
    const sdk = sdkCalls.get(`${x.method} ${x.path}`) ?? [];
    if (sdk.length) badges.push('sdk');
    if (mcp.length) badges.push('mcp');
    if (o.deprecated) badges.push('deprecated');
    if (editions?.ee?.includes(`${x.method} ${x.path}`)) badges.push('ee');
    if (badges.length) rest.badges = badges;
    rest.samples = [curlSample(x, rest, body, form)];
    const text = (o.summary ? o.summary + '\n\n' : '') + (o.description ?? '');
    const sym = {
      id: `${modId}/${x.slug}`, name: x.operationId, slug: x.slug, kind: 'operation', module: modId,
      doc: makeDoc(text.replace(/^[A-Z]+ \S+ - /, '')),
      rest,
      signatures: [{ text: { text: `${x.method.toUpperCase()} ${x.path}` } }],
    };
    if (o.deprecated) sym.deprecated = {};
    const calledBy = [...sdk, ...mcp.map((n) => mcpIds.get(n)).filter(Boolean)];
    if (calledBy.length) sym.usages = { calledBy };
    symbols.push(sym);
  }

  // schema symbols
  addModule('schemas', 'Schemas', 'Request and response models of the Management API.');
  for (const item of schemaItems) {
    const def = swagger.definitions[item.name];
    const req = new Set(def.required ?? []);
    const members = Object.entries(def.properties ?? {}).map(([name, p]) => {
      const m = { name, kind: 'field', anchor: name, type: schemaType(p, idOf).done() };
      if (!req.has(name)) m.optional = true;
      if (p.readOnly) m.readonly = true;
      if (p.default !== undefined) m.default = JSON.stringify(p.default).slice(0, 200);
      const d = fieldDoc(p);
      if (d) m.doc = d;
      return m;
    });
    const sym = { id: `${schemaMod}/${item.slug}`, name: item.name, slug: item.slug, kind: 'schema', module: schemaMod };
    const d = makeDoc(def.description ?? def.title ?? '');
    if (d) sym.doc = d;
    if (members.length) sym.members = members;
    else sym.type = schemaType(def, idOf).done();
    symbols.push(sym);
  }

  // dangling schema refs
  const known = new Set(defNames);
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      if (typeof v.$ref === 'string' && !known.has(refName(v.$ref))) diagnostics.push({ code: 'dangling-ref', message: v.$ref });
      Object.values(v).forEach(walk);
    }
  };
  walk(swagger.paths);
  walk(swagger.definitions);

  const info = swagger.info ?? {};
  return {
    package: {
      id: REST_ID, language: 'rest', name: info.title ?? 'Future AGI Management API', slug: 'futureagi', project: 'rest-mcp', group: 'Platform client',
      version: info.version, registry: { kind: 'none', published: false },
      summary: (info.description ?? '').trim() || 'The Future AGI Management API.',
      edition: 'oss', status: 'stable',
    },
    modules: [...modules.values()], symbols, diagnostics,
  };
}

function curlSample(x, rest, body, form) {
  const pathParams = rest.parameters.filter((p) => p.in === 'path').map((p) => p.name);
  let url = API_BASE + x.path.replace(/\{([^}]+)\}/g, (_, n) => `{${n}}`);
  const q = rest.parameters.filter((p) => p.in === 'query' && p.required).map((p) => `${p.name}=<${p.name}>`);
  if (q.length) url += '?' + q.join('&');
  const lines = [`curl -X ${x.method.toUpperCase()} "${url}"`, '  -H "X-Api-Key: $FI_API_KEY"', '  -H "X-Secret-Key: $FI_SECRET_KEY"'];
  if (body) { lines.push('  -H "Content-Type: application/json"'); lines.push("  -d '{}'"); }
  else if (form.length) for (const p of form) lines.push(`  -F "${p.name}=<${p.name}>"`);
  void pathParams;
  return { lang: 'bash', code: lines.join(' \\\n') };
}

/** MCP catalog -> shard fragment "mcp:futureagi" (tool -> operation links are added by linkMcp). */
export function buildMcp(catalog) {
  const MCP_ID = 'mcp:futureagi';
  const modules = new Map();
  const symbols = [];
  const items = (catalog.tools ?? []).map((t) => ({ name: t.name, kind: 'tool', t }));
  assignSlugs(items);
  for (const it of items) {
    const t = it.t;
    const gslug = tagSlug(t.group ?? 'tools');
    if (!modules.has(gslug)) modules.set(gslug, { id: `${MCP_ID}/${gslug}`, slug: gslug, importPath: t.group ?? 'tools' });
    const modId = modules.get(gslug).id;
    const tool = { group: t.group };
    if (t.annotations) tool.annotations = t.annotations;
    const sym = { id: `${modId}/${it.slug}`, name: t.name, slug: it.slug, kind: 'tool', module: modId, tool, schema: t.inputSchema ?? {}, _op: t.source?.operationId, _req: t.request };
    const d = makeDoc(t.description);
    if (d) sym.doc = d;
    if (t.request) sym.signatures = [{ text: { text: `${t.request.method} ${t.request.path}` } }];
    symbols.push(sym);
  }
  return {
    package: { id: MCP_ID, language: 'mcp', name: 'Future AGI MCP server', slug: 'futureagi', project: 'rest-mcp', group: 'Platform client', summary: `${symbols.length} tools that expose the Management API to MCP clients.`, registry: { kind: 'none', published: false }, edition: 'oss', status: 'stable' },
    modules: [...modules.values()], symbols, diagnostics: [],
  };
}

/** Sets tool.operation from the REST shard fragment (method + path first, operationId second). */
export function linkMcp(mcpFrag, restFrag) {
  const byKey = new Map();
  const byOp = new Map();
  for (const s of restFrag.symbols) if (s.kind === 'operation') { byKey.set(`${s.rest.method} ${s.rest.path}`, s.id); if (!byOp.has(s.rest.operationId)) byOp.set(s.rest.operationId, s.id); }
  for (const s of mcpFrag.symbols) {
    const r = s._req;
    const op = (r && byKey.get(`${String(r.method).toLowerCase()} ${r.path}`)) ?? byOp.get(s._op);
    if (op) s.tool.operation = op;
    else mcpFrag.diagnostics.push({ code: 'mcp-operation-missing', message: `${s.name}: no REST operation for ${s._op}`, symbol: s.name });
    delete s._op;
    delete s._req;
  }
}
