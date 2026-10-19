/**
 * Which view serves a request, read from the backend's Django URLconf the way Django resolves it:
 * the root urls module (futureagi/tfc/urls.py) and every module it include()s, in order, first
 * match wins; DRF routers expand a registered viewset into its list, extra-list, detail and
 * extra-detail routes (SimpleRouter.get_routes order), each only when the viewset has a handler for
 * it. A request's handler is the view method for its HTTP method (an APIView's get/post/...; a
 * viewset's list/create/retrieve/update/partial_update/destroy or @action method).
 *
 * For each handler it reports the permission classes in force (the @action's own, else the class's
 * permission_classes, else a base class's, else DRF's default) and whether authentication_classes is
 * emptied, so the API checks can tell whether the endpoint requires the API key pair.
 *
 * Text only (src/lib/api/python-source.mjs); readFile(path) reads a backend file by its path from
 * the repository root and throws when it does not exist.
 */
import {
  callKeywords, classAttribute, classBases, classMethods, findCalls, nameList, pythonSymbolSource, splitArgs, stringLiteral,
} from './python-source.mjs';

export const ROOT_URLCONF = 'futureagi/tfc/urls.py';
const UUID_SAMPLE = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const CONVERTERS = { str: '[^/]+', int: '[0-9]+', slug: '[-a-zA-Z0-9_]+', uuid: '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', path: '.+' };
const ROUTER_ACTIONS = {
  list: { get: 'list', post: 'create' },
  detail: { get: 'retrieve', put: 'update', patch: 'partial_update', delete: 'destroy' },
};
// DRF classes whose handlers a view inherits (rest_framework/viewsets.py, mixins.py).
const DRF_ACTIONS = {
  ModelViewSet: ['list', 'create', 'retrieve', 'update', 'partial_update', 'destroy'],
  ReadOnlyModelViewSet: ['list', 'retrieve'],
  ListModelMixin: ['list'], CreateModelMixin: ['create'], RetrieveModelMixin: ['retrieve'],
  UpdateModelMixin: ['update', 'partial_update'], DestroyModelMixin: ['destroy'],
  ListAPIView: ['get'], CreateAPIView: ['post'], RetrieveAPIView: ['get'], DestroyAPIView: ['delete'],
  UpdateAPIView: ['put', 'patch'], ListCreateAPIView: ['get', 'post'], RetrieveUpdateAPIView: ['get', 'put', 'patch'],
  RetrieveDestroyAPIView: ['get', 'delete'], RetrieveUpdateDestroyAPIView: ['get', 'put', 'patch', 'delete'],
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A django path() route as a regex source (no anchors). */
export function pathRouteRegex(route) {
  let out = '';
  let last = 0;
  for (const m of route.matchAll(/<(?:(\w+):)?(\w+)>/g)) {
    out += escapeRe(route.slice(last, m.index)) + `(?:${CONVERTERS[m[1] || 'str'] || '[^/]+'})`;
    last = m.index + m[0].length;
  }
  return out + escapeRe(route.slice(last));
}

/** A re_path() regex without its ^ and $ anchors, named groups made plain. */
const rePathRegex = (re) => re.replace(/^\^/, '').replace(/\$$/, '').replace(/\(\?P<\w+>/g, '(?:');

/** The file of a dotted module ('model_hub.views.x'), or null when neither x.py nor x/__init__.py exists. */
function moduleFile(readFile, dotted) {
  const base = `futureagi/${dotted.replace(/\./g, '/')}`;
  for (const f of [`${base}.py`, `${base}/__init__.py`]) {
    try { readFile(f); return f; } catch { /* next */ }
  }
  return null;
}

/** Imported names of a module: Map(name -> dotted module), plus the star-imported modules. */
function imports(text) {
  const names = new Map();
  const stars = [];
  for (const m of text.matchAll(/^from\s+([\w.]+)\s+import\s+(\([\s\S]*?\)|[^\n]+)/gm)) {
    const list = m[2].replace(/[()]/g, '').replace(/#[^\n]*/g, '');
    if (/^\s*\*/.test(list)) { stars.push(m[1]); continue; }
    for (const part of list.split(',')) {
      const [orig, alias] = part.trim().split(/\s+as\s+/);
      if (orig) names.set((alias || orig).trim(), m[1]);
    }
  }
  return { names, stars };
}

/** Find class `name` as seen from module file `file`: { file, source } or null. */
export function findClass(readFile, file, name, seen = new Set()) {
  if (!file || seen.has(`${file}:${name}`)) return null;
  seen.add(`${file}:${name}`);
  let text;
  try { text = readFile(file); } catch { return null; }
  const source = pythonSymbolSource(text, name);
  if (source !== null && /^class /.test(source)) return { file, source };
  const imp = imports(text);
  const pkg = file.replace(/^futureagi\//, '').replace(/\/__init__\.py$|\.py$/, '').replace(/\//g, '.');
  const resolveRel = (mod) => {
    if (!mod.startsWith('.')) return mod;
    const dots = /^\.+/.exec(mod)[0].length;
    const parts = pkg.split('.');
    const baseParts = file.endsWith('__init__.py') ? parts : parts.slice(0, -1);
    return [...baseParts.slice(0, baseParts.length - dots + 1), mod.slice(dots)].filter(Boolean).join('.');
  };
  if (imp.names.has(name)) return findClass(readFile, moduleFile(readFile, resolveRel(imp.names.get(name))), name, seen);
  for (const star of imp.stars) {
    const hit = findClass(readFile, moduleFile(readFile, resolveRel(star)), name, seen);
    if (hit) return hit;
  }
  return null;
}

/** What a class (and its bases, recursively) provides: { handlers: Set, actions: [], permission, noAuth, chain }. */
export function viewFacts(readFile, file, name) {
  const found = findClass(readFile, file, name);
  if (!found) return null;
  const facts = {
    file: found.file, name, ownSource: found.source, handlers: new Set(), methods: new Map(), actions: [],
    permission: null, permissionFrom: null, noAuth: null, chain: [],
  };
  const walk = (f, depth) => {
    if (!f || depth > 6) return;
    facts.chain.push(`${f.file}:${/^class (\w+)/.exec(f.source)[1]}`);
    const cls = /^class (\w+)/.exec(f.source)[1];
    for (const m of classMethods(f.source)) {
      facts.handlers.add(m.name);
      if (!facts.methods.has(m.name)) facts.methods.set(m.name, { from: `${f.file}:${cls}`, decorators: m.decorators });
      const act = m.decorators.find((d) => /^@action\b/.test(d));
      if (act && !facts.actions.some((a) => a.name === m.name)) facts.actions.push({ name: m.name, from: `${f.file}:${cls}`, ...actionInfo(act, m.name) });
    }
    if (facts.permission === null) {
      const raw = classAttribute(f.source, 'permission_classes');
      if (raw !== null) { facts.permission = nameList(raw); facts.permissionFrom = `${f.file}:${cls}`; }
    }
    if (facts.noAuth === null) {
      const raw = classAttribute(f.source, 'authentication_classes');
      if (raw !== null) facts.noAuth = nameList(raw).length === 0;
    }
    for (const b of classBases(f.source)) {
      for (const a of DRF_ACTIONS[b] || []) facts.handlers.add(a);
      if (DRF_ACTIONS[b] || /^(APIView|GenericAPIView|ViewSet|GenericViewSet|ViewSetMixin|View|object)$/.test(b)) continue;
      walk(findClass(readFile, f.file, b), depth + 1);
    }
  };
  walk(found, 0);
  return facts;
}

function actionInfo(decorator, name) {
  const kw = callKeywords(decorator);
  const methods = kw.methods ? [...kw.methods.matchAll(/["'](\w+)["']/g)].map((m) => m[1].toLowerCase()) : ['get'];
  return {
    detail: kw.detail === 'True',
    urlPath: kw.url_path ? stringLiteral(kw.url_path) : name,
    methods,
    permission: kw.permission_classes ? nameList(kw.permission_classes) : null,
  };
}

/** The ordered route list of a urls module: [{ regex, cls, file, kind, action? }]. */
export function urlRoutes(readFile, file = ROOT_URLCONF, prefix = '', depth = 0) {
  if (depth > 6) return [];
  let text;
  try { text = readFile(file); } catch { return []; }
  const routers = new Map();
  const slash = new Map();
  for (const m of text.matchAll(/^(\w+)\s*=\s*(?:\w+\.)?(?:DefaultRouter|SimpleRouter)\(([^)]*)\)/gm)) {
    routers.set(m[1], []);
    slash.set(m[1], /trailing_slash\s*=\s*False/.test(m[2]) ? '' : '/');
  }
  if (routers.size) {
    for (const c of findCalls(text, [...routers.keys()].map((r) => `${r}\\.register`))) {
      const args = splitArgs(c.inside);
      routers.get(c.name.split('.')[0]).push({ prefix: stringLiteral(args[0]), cls: args[1] });
    }
  }
  const out = [];
  const routerRoutes = (name, pre) => {
    for (const reg of routers.get(name) || []) {
      const facts = viewFacts(readFile, file, reg.cls);
      if (!facts) continue;
      const base = pre + rePathRegex(reg.prefix || '');
      const lookup = '[^/.]+';
      const t = slash.get(name);
      const has = (map) => Object.values(map).some((a) => facts.handlers.has(a));
      const route = (regex, kind, action = null) => out.push({ regex: `^${regex}$`, cls: reg.cls, file: facts.file, kind, action, facts });
      if (has(ROUTER_ACTIONS.list)) route(`${base}${t}`, 'list');
      for (const a of facts.actions.filter((x) => !x.detail)) route(`${base}/${escapeRe(a.urlPath)}${t}`, 'action', a);
      if (has(ROUTER_ACTIONS.detail)) route(`${base}/${lookup}${t}`, 'detail');
      for (const a of facts.actions.filter((x) => x.detail)) route(`${base}/${lookup}/${escapeRe(a.urlPath)}${t}`, 'action', a);
    }
  };
  // path()/re_path() calls and `*router.urls` spreads, in source order; include([...]) lists recurse.
  const entries = (body, pre0) => {
    const spread = [...body.matchAll(/^\s*\*(\w+)\.urls\b/gm)].map((m) => ({ name: 'spread', router: m[1], index: m.index }));
    for (const e of [...findCalls(body, ['path', 're_path']), ...spread].sort((a, b) => a.index - b.index)) {
      if (e.name === 'spread') { routerRoutes(e.router, pre0); continue; }
      const args = splitArgs(e.inside);
      const route = stringLiteral(args[0]);
      if (route === null || !args[1]) continue;
      const pre = pre0 + (e.name === 'path' ? pathRouteRegex(route) : rePathRegex(route));
      const target = args[1];
      const inc = /^include\(([\s\S]*)\)$/.exec(target);
      if (inc) {
        const incArgs = splitArgs(inc[1]);
        const routerRef = /^\(?\s*(\w+)\.urls\b/.exec(incArgs[0]);
        const mod = stringLiteral(incArgs[0]) ?? stringLiteral((/"[^"]+"(?=\s*if\b)/.exec(incArgs[0]) || [''])[0]);
        if (/^\[/.test(incArgs[0])) entries(incArgs[0], pre);
        else if (routerRef && routers.has(routerRef[1])) routerRoutes(routerRef[1], pre.replace(/\/$/, '') + (pre ? '/' : ''));
        else if (mod) out.push(...urlRoutes(readFile, moduleFile(readFile, mod), pre, depth + 1));
        continue;
      }
      const view = /^(\w+)\.as_view\(/.exec(target);
      if (!view) continue;
      const facts = viewFacts(readFile, file, view[1]);
      out.push({ regex: `^${pre}$`, cls: view[1], file: facts?.file ?? null, kind: 'view', action: null, facts });
    }
  };
  entries(text, prefix);
  return out.map((r) => (r.kind !== 'view' && r.regex.includes('//') ? { ...r, regex: r.regex.replace(/\/\//g, '/') } : r));
}

/**
 * The view for `method` `endpoint` ("/model-hub/scores/{id}/"): { route, handler, symbol, file,
 * kind ('view' for an APIView route, 'list' | 'detail' | 'action' for a router route), handlerFrom
 * ('file:Class' that defines the handler, or 'rest_framework' for a DRF mixin's), validates,
 * bodyDeclared (the handler's own decorator names its request body), permission, permissionFrom,
 * noAuth } or { error }. Placeholders are filled with a UUID, as a
 * reader's request would be.
 */
export function resolveView(routes, method, endpoint) {
  const sample = endpoint.replace(/^\//, '').replace(/\{[^}]+\}/g, UUID_SAMPLE);
  const route = routes.find((r) => new RegExp(r.regex).test(sample));
  if (!route) return { error: `no URL pattern matches ${endpoint}` };
  const m = method.toLowerCase();
  const f = route.facts;
  if (!f) return { error: `${route.cls} (${endpoint}) is not a class this resolver can read` };
  let handler = null;
  let permission = f.permission;
  let permissionFrom = f.permissionFrom;
  if (route.kind === 'view') handler = m;
  else if (route.kind === 'action') {
    if (!route.action.methods.includes(m)) return { error: `${route.cls}.${route.action.name} accepts ${route.action.methods.join(', ').toUpperCase()}, not ${method}` };
    handler = route.action.name;
    if (route.action.permission) { permission = route.action.permission; permissionFrom = `${route.action.from}.${handler}`; }
  } else handler = ROUTER_ACTIONS[route.kind][m];
  if (!handler || !f.handlers.has(handler)) return { error: `${route.cls} has no ${handler || m} handler for ${method} ${endpoint}` };
  const own = classMethods(f.ownSource).some((x) => x.name === handler);
  const def = f.methods.get(handler);
  return {
    route: route.regex, kind: route.kind, cls: route.cls, file: f.file, handler,
    symbol: own ? `${route.cls}.${handler}` : route.cls,
    handlerFrom: def ? def.from : 'rest_framework',
    validates: def ? validation(def.decorators) : null,
    bodyDeclared: def ? def.decorators.some((d) => /^@(?:validated_(?:api_)?request|swagger_auto_schema)\b/.test(d) && (/\brequest_(?:serializer|body)\s*=/.test(d) || (/^@validated_/.test(d) && validation([d])?.request))) : false,
    permission, permissionFrom, noAuth: f.noAuth === true,
  };
}

/**
 * What @validated_request (tfc/utils/api_contracts.py) checks before the handler runs: a body
 * against request_serializer and the query against query_serializer, answering 400 when either
 * fails (unless strict_request_validation=False), and with partial=True when
 * partial_request_validation=True. null when the handler has no such decorator.
 */
function bareName(raw) {
  return String(raw || '').trim().split('.').pop().replace(/\(\)$/, '');
}

function stringNames(raw) {
  return [...String(raw || '').matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
}

/**
 * Read the serializer and framework query arguments from either decorator used by the backend.
 * The names are carried into backend-views.json so the offline check can enforce the runtime
 * query contract instead of trusting drf-yasg's paginator parameters.
 */
function validation(decorators) {
  const d = decorators.find((x) => /^@validated_(?:api_)?request\b/.test(x))
    || decorators.find((x) => /^@swagger_auto_schema\b/.test(x));
  if (!d) return null;
  const kw = callKeywords(d);
  const args = splitArgs(d.slice(d.indexOf('(') + 1, d.lastIndexOf(')')));
  const querySerializer = kw.query_serializer ? bareName(kw.query_serializer) : null;
  const frameworkQueryParams = kw.framework_query_params ? stringNames(kw.framework_query_params) : [];
  const validated = /^@validated_/.test(d);
  return {
    request: validated && (Boolean(kw.request_serializer) || (args.length > 0 && !/=/.test(args[0]))),
    query: Boolean(querySerializer),
    strict: validated ? kw.strict_request_validation !== 'False' : false,
    partial: validated && kw.partial_request_validation === 'True',
    rejectUnknown: validated && kw.reject_unknown_fields === 'True',
    querySerializer,
    frameworkQueryParams,
  };
}
