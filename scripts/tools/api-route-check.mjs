#!/usr/bin/env node
/**
 * api-route-check.mjs: every API endpoint page documents a route the backend serves, with a method
 * the backend accepts on it, and only path/query parameters the backend accepts.
 *
 * Page side: each page under src/pages/docs/api with an <ApiPlayground>, read by
 * src/lib/api/page-methods.mjs (method, endpoint, baseUrl, parameters). That one element drives the
 * page's badge, its samples and Try it's Send, so if it is right, all of them are.
 *
 * Backend side: the platform's route table as its OpenAPI document, api_contracts/openapi/swagger.json.
 * drf-yasg generates it from the Django URLconf (model_hub/urls.py and every other urls module), one
 * path per routed view with the methods that view's class defines, so a PUT on a view that only has
 * post() is absent from it. Sources, first match wins:
 *   --swagger <file>          a swagger.json
 *   --platform <dir>          <dir>/api_contracts/openapi/swagger.json, a platform checkout
 *   --git <repo> [--ref <r>]  `git -C <repo> show <r>:api_contracts/openapi/swagger.json` (default ref
 *                             origin/dev); read-only
 *   (none)                    the site's REST Reference data, src/data/reference/rest/futureagi.json:
 *                             the same swagger at the commit reference.lock.json pins, so this runs
 *                             offline and in node --test
 *
 * Per page it fails on: a base URL other than https://api.futureagi.com; a path the backend does not
 * route (a trailing slash that differs is named as such: Django does not redirect a POST); a method
 * the backend does not accept on that path; a parameter with no `in` or an `in` other than path or
 * query (Try it drops it); path parameters that are not exactly the endpoint's {placeholders}; and
 * query parameters that are not accepted by the operation's request contract. Parameter names inside
 * {} are not compared (the page's {id} is the backend's {dataset_id}).
 *
 *   node scripts/tools/api-route-check.mjs [--swagger f | --platform d | --git repo [--ref r]]
 *
 * Exit 0 clean, 1 on any mismatch (each is printed), 2 when there is nothing to compare or the
 * command line is wrong (an unknown flag, a flag without its value).
 * Launch-review finding (r3): update-cell-value said PUT where the backend accepts only POST, and
 * update-dataset documented a route that does not exist; both pages were pinned by tests as right.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { API_PAGES_DIR, HTTP_METHODS, parsePlayground } from '../../src/lib/api/page-methods.mjs';
import { proseQueryNames } from '../../src/lib/api/page-contract.mjs';
import { resolvePageViews } from '../../src/lib/api/backend-views.mjs';
import { loadViews } from './api-contract-check.mjs';
import { routeShape } from '../../src/lib/api/backend-contract.mjs';
import { REPO, REFERENCE_DATA, SWAGGER_PATH, argvProblems, loadBackendSource, sourceOptionsFromArgv } from './api-backend-source.mjs';

export const API_BASE = 'https://api.futureagi.com';
export { REFERENCE_DATA, SWAGGER_PATH };

// A path template with every {placeholder} reduced to {}: the shape both sides are compared in.
export { routeShape };

/** Route table from a Swagger 2 / OpenAPI 3 document: Map(shape -> { path, methods: Set, query: Map }). */
export function routesFromSwagger(doc) {
  const routes = new Map();
  for (const [p, ops] of Object.entries(doc?.paths || {})) {
    const pathParameters = Array.isArray(ops?.parameters) ? ops.parameters : [];
    for (const m of Object.keys(ops)) {
      if (!HTTP_METHODS.includes(m.toUpperCase())) continue;
      const operationParameters = Array.isArray(ops[m]?.parameters) ? ops[m].parameters : [];
      addRoute(routes, (doc.basePath && doc.basePath !== '/' ? doc.basePath : '') + p, m, [...pathParameters, ...operationParameters]);
    }
  }
  return routes;
}

/** Route table from the site's REST Reference data (operation symbols carry rest.method/path). */
export function routesFromReference(data) {
  const routes = new Map();
  for (const s of data?.symbols || []) {
    if (s.kind === 'operation' && s.rest?.path) addRoute(routes, s.rest.path, s.rest.method, s.rest.parameters);
  }
  return routes;
}

function addRoute(routes, p, method, parameters = []) {
  const key = routeShape(p);
  if (!routes.has(key)) routes.set(key, { path: p, methods: new Set(), query: new Map(), pathKinds: new Map() });
  const route = routes.get(key);
  const upper = String(method).toUpperCase();
  route.methods.add(upper);
  if (!route.query.has(upper)) route.query.set(upper, new Set());
  for (const parameter of parameters || []) {
    if (parameter?.in === 'query' && parameter.name) route.query.get(upper).add(parameter.name);
  }
  // The kind of each {placeholder}, in path order: what a path parameter's documented type must say.
  const names = [...p.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
  route.pathKinds.set(upper, names.map((name) => pathKind(parameters.find((x) => x?.in === 'path' && x.name === name))));
}

/** 'integer', 'string' or 'uuid' for a swagger or Reference path parameter; null when it says nothing. */
export function pathKind(parameter) {
  if (!parameter) return null;
  const text = String(parameter.type?.text ?? parameter.type ?? '');
  if (/^integer|^number/.test(text)) return 'integer';
  if (parameter.format === 'uuid' || /<uuid>/.test(text)) return 'uuid';
  return /^string/.test(text) ? 'string' : null;
}

const PATH_TYPE_WORDS = {
  integer: /\b(?:integer|int|number)\b/i,
  uuid: /\b(?:uuid|string)\b/i,
  string: /\b(?:string|uuid|slug)\b/i,
};

/** Every endpoint page under `root`: [{ rel, method, endpoint, baseUrl, parameters }]. */
export function readEndpointPages(root = REPO) {
  const pages = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!/\.mdx?$/.test(e.name)) continue;
      const rel = path.relative(root, full).split(path.sep).join('/');
      const source = fs.readFileSync(full, 'utf8');
      const pg = parsePlayground(source, rel);
      if (!pg) continue;
      const pathFields = [...source.matchAll(/<ParamField\b[^>]*\bpath=(?:"([^"]*)"|'([^']*)')[^>]*>/g)]
        .map((m) => ({ name: m[1] ?? m[2], type: /\btype="([^"]*)"/.exec(m[0])?.[1] ?? null }));
      const pathParams = pathFields.map((f) => f.name);
      let parameters = [];
      let paramError = null;
      if (pg.parametersSource) {
        // The prop is a JSON or JS literal array written in the page; evaluate it with no globals.
        try { parameters = vm.runInNewContext(`(${pg.parametersSource})`, Object.create(null), { timeout: 1000 }); } catch (err) { paramError = err.message; }
      }
      pages.push({
        rel,
        method: pg.method,
        endpoint: pg.endpoint,
        baseUrl: pg.baseUrl,
        parameters,
        queryParams: parameters.filter((p) => p?.in === 'query').map((p) => p.name),
        proseQueryParams: proseQueryNames(source),
        pathParams,
        pathFields,
        paramError,
      });
    }
  };
  walk(path.join(root, API_PAGES_DIR));
  return pages.sort((a, b) => a.rel.localeCompare(b.rel));
}

/** Compare pages with a route table and (when supplied) source-derived query contracts. Returns { pages, checked, problems: string[] }. */
export function checkRoutes(pages, routes, views = null) {
  const problems = [];
  let checked = 0;
  for (const pg of pages) {
    const at = `${pg.rel}: ${pg.method} ${pg.endpoint}`;
    if (!pg.endpoint || !pg.endpoint.startsWith('/')) { problems.push(`${at}: the endpoint is not a path starting with /`); continue; }
    if (pg.baseUrl !== API_BASE) problems.push(`${at}: base URL ${JSON.stringify(pg.baseUrl)}, not ${API_BASE}`);
    const shape = routeShape(pg.endpoint);
    const route = routes.get(shape);
    if (!route) {
      const other = routes.get(shape.endsWith('/') ? shape.slice(0, -1) : shape + '/');
      problems.push(other
        ? `${at}: the backend routes ${other.path} (the trailing slash differs; Django does not redirect a ${pg.method})`
        : `${at}: no such route in the backend (no path ${shape} in its route table)`);
    } else if (!route.methods.has(pg.method)) {
      problems.push(`${at}: the backend accepts ${[...route.methods].sort().join(', ')} on ${route.path}, not ${pg.method}`);
    } else {
      problems.push(...comparePathTypes(pg, route, at));
      const recorded = views?.[pg.rel];
      if (recorded?.method && recorded.method !== pg.method) {
        problems.push(`${at}: ${recorded.symbol}.${recorded.handler} serves ${recorded.method} here (src/data/api/backend-views.json); the page documents ${pg.method}`);
      }
      const view = views?.[pg.rel] || null;
      const contract = view?.queryContract;
      const accepted = contract && Array.isArray(contract.accepted)
        ? new Set(contract.accepted)
        : null;
      const documented = new Set([
        ...(Array.isArray(pg.queryParams) ? pg.queryParams : []),
        ...(Array.isArray(pg.proseQueryParams) ? pg.proseQueryParams : []),
      ]);
      if (accepted) {
        for (const name of documented) {
          if (accepted.has(name)) continue;
          problems.push(contract
            ? `${at}: query parameter ${name}: the backend query serializer ${contract.serializer || 'used by the view'} does not accept it; the view answers 400 "Unknown field."`
            : `${at}: query parameter ${name} is not listed for ${pg.method} ${route.path}`);
        }
      }
    }
    if (pg.paramError) problems.push(`${at}: the parameters prop does not evaluate (${pg.paramError})`);
    else if (!Array.isArray(pg.parameters)) problems.push(`${at}: the parameters prop is not an array`);
    else {
      const placeholders = [...pg.endpoint.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
      for (const p of pg.parameters) {
        if (p?.in !== 'path' && p?.in !== 'query') problems.push(`${at}: parameter ${JSON.stringify(p?.name)} has in=${JSON.stringify(p?.in)}; it must be "path" or "query" (Try it drops anything else)`);
      }
      const inPath = pg.parameters.filter((p) => p?.in === 'path').map((p) => p.name);
      for (const name of placeholders) if (!inPath.includes(name)) problems.push(`${at}: {${name}} has no path parameter`);
      for (const name of inPath) if (!placeholders.includes(name)) problems.push(`${at}: path parameter ${name} is not in the endpoint`);
      if (Array.isArray(pg.pathParams)) {
        for (const name of placeholders) if (!pg.pathParams.includes(name)) problems.push(`${at}: {${name}} has no path field in the page text`);
        for (const name of pg.pathParams) if (!placeholders.includes(name)) problems.push(`${at}: path field ${name} is not in the endpoint`);
      }
    }
    checked++;
  }
  return { pages: pages.length, checked, problems };
}

/**
 * A path parameter's documented type (its ParamField and Try it's parameter) against the kind the
 * backend's route gives the placeholder at the same position. Names are not compared: the URL is
 * positional, and the page's {persona_id} is the backend's {id}.
 */
export function comparePathTypes(pg, route, at) {
  const kinds = route.pathKinds?.get(pg.method) || [];
  const placeholders = [...pg.endpoint.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
  const out = [];
  placeholders.forEach((name, i) => {
    const kind = kinds[i];
    if (!kind) return;
    const documented = [
      ['path field', (pg.pathFields || []).find((f) => f.name === name)?.type],
      ["Try it's parameter", (Array.isArray(pg.parameters) ? pg.parameters : []).find((p) => p?.in === 'path' && p.name === name)?.type],
    ];
    for (const [where, type] of documented) {
      if (type && !PATH_TYPE_WORDS[kind].test(type)) out.push(`${at}: ${where} ${name} is typed ${JSON.stringify(type)}; the backend's {${route.path.match(/\{([^}]+)\}/g)?.[i]?.slice(1, -1)}} is ${kind === 'uuid' ? 'a UUID' : `${kind === 'integer' ? 'an' : 'a'} ${kind}`}`);
    }
  });
  return out;
}

/** The route table and a label naming where it came from, from the command line options. */
export function loadRoutes(opts = {}) {
  const b = loadBackendSource(opts);
  return { routes: b.kind === 'swagger' ? routesFromSwagger(b.doc) : routesFromReference(b.doc), source: b.source };
}

function main() {
  const bad = argvProblems(process.argv.slice(2));
  if (bad.length) {
    console.error(`api-route-check: ${bad.join('; ')}\nusage: node scripts/tools/api-route-check.mjs [--swagger f | --platform d | --git repo [--ref r]]`);
    process.exit(2);
  }
  const options = sourceOptionsFromArgv();
  const { routes, source } = loadRoutes(options);
  const pages = readEndpointPages(REPO);
  if (!pages.length || !routes.size) {
    console.error(`api-route-check: nothing to compare (${pages.length} endpoint pages, ${routes.size} backend routes from ${source})`);
    process.exit(2);
  }
  let views = loadViews(REPO).pages;
  let viewProblems = [];
  const backend = loadBackendSource(options);
  if (backend.readFile) {
    const fresh = resolvePageViews(pages, backend.readFile);
    views = fresh.entries;
    viewProblems = fresh.problems;
  }
  const r = checkRoutes(pages, routes, views);
  r.problems.unshift(...viewProblems);
  for (const p of r.problems) console.error(`route mismatch: ${p}`);
  const summary = `${r.checked} endpoint pages against ${routes.size} backend routes from ${source}`;
  console.log(r.problems.length ? `${r.problems.length} mismatch(es); ${summary}` : `ok: every page's method, path and query parameters are accepted by the backend; ${summary}`);
  process.exit(r.problems.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
