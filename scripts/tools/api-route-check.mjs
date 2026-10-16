#!/usr/bin/env node
/**
 * api-route-check.mjs: every API endpoint page documents a route the backend serves, with a method
 * the backend accepts on it.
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
 * query (Try it drops it); path parameters that are not exactly the endpoint's {placeholders}.
 * Parameter names inside {} are not compared (the page's {id} is the backend's {dataset_id}).
 *
 *   node scripts/tools/api-route-check.mjs [--swagger f | --platform d | --git repo [--ref r]]
 *
 * Exit 0 clean, 1 on any mismatch (each is printed), 2 when there is nothing to compare.
 * Launch-review finding (r3): update-cell-value said PUT where the backend accepts only POST, and
 * update-dataset documented a route that does not exist; both pages were pinned by tests as right.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { API_PAGES_DIR, HTTP_METHODS, parsePlayground } from '../../src/lib/api/page-methods.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const API_BASE = 'https://api.futureagi.com';
export const SWAGGER_PATH = 'api_contracts/openapi/swagger.json';
export const REFERENCE_DATA = 'src/data/reference/rest/futureagi.json';

/** A path template with every {placeholder} reduced to {}: the shape both sides are compared in. */
export const routeShape = (p) => String(p).replace(/\{[^}]*\}/g, '{}');

/** Route table from a Swagger 2 / OpenAPI 3 document: Map(shape -> { path, methods: Set }). */
export function routesFromSwagger(doc) {
  const routes = new Map();
  for (const [p, ops] of Object.entries(doc?.paths || {})) {
    for (const m of Object.keys(ops)) {
      if (HTTP_METHODS.includes(m.toUpperCase())) addRoute(routes, (doc.basePath && doc.basePath !== '/' ? doc.basePath : '') + p, m);
    }
  }
  return routes;
}

/** Route table from the site's REST Reference data (operation symbols carry rest.method/path). */
export function routesFromReference(data) {
  const routes = new Map();
  for (const s of data?.symbols || []) if (s.kind === 'operation' && s.rest?.path) addRoute(routes, s.rest.path, s.rest.method);
  return routes;
}

function addRoute(routes, p, method) {
  const key = routeShape(p);
  if (!routes.has(key)) routes.set(key, { path: p, methods: new Set() });
  routes.get(key).methods.add(String(method).toUpperCase());
}

/** Every endpoint page under `root`: [{ rel, method, endpoint, baseUrl, parameters }]. */
export function readEndpointPages(root = REPO) {
  const pages = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!/\.mdx?$/.test(e.name)) continue;
      const rel = path.relative(root, full).split(path.sep).join('/');
      const pg = parsePlayground(fs.readFileSync(full, 'utf8'), rel);
      if (!pg) continue;
      let parameters = [];
      let paramError = null;
      if (pg.parametersSource) {
        // The prop is a JSON or JS literal array written in the page; evaluate it with no globals.
        try { parameters = vm.runInNewContext(`(${pg.parametersSource})`, Object.create(null), { timeout: 1000 }); } catch (err) { paramError = err.message; }
      }
      pages.push({ rel, method: pg.method, endpoint: pg.endpoint, baseUrl: pg.baseUrl, parameters, paramError });
    }
  };
  walk(path.join(root, API_PAGES_DIR));
  return pages.sort((a, b) => a.rel.localeCompare(b.rel));
}

/** Compare pages with a route table. Returns { pages, checked, problems: string[] }. */
export function checkRoutes(pages, routes) {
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
    }
    checked++;
  }
  return { pages: pages.length, checked, problems };
}

/** The route table and a label naming where it came from, from the command line options. */
export function loadRoutes(opts = {}) {
  if (opts.swagger) return { routes: routesFromSwagger(JSON.parse(fs.readFileSync(opts.swagger, 'utf8'))), source: opts.swagger };
  if (opts.platform) {
    const file = path.join(opts.platform, SWAGGER_PATH);
    return { routes: routesFromSwagger(JSON.parse(fs.readFileSync(file, 'utf8'))), source: file };
  }
  if (opts.git) {
    const ref = opts.ref || 'origin/dev';
    const sha = execFileSync('git', ['-C', opts.git, 'rev-parse', ref], { encoding: 'utf8' }).trim();
    const text = execFileSync('git', ['-C', opts.git, 'show', `${sha}:${SWAGGER_PATH}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    return { routes: routesFromSwagger(JSON.parse(text)), source: `${opts.git} ${ref} (${sha.slice(0, 10)}):${SWAGGER_PATH}` };
  }
  const data = JSON.parse(fs.readFileSync(path.join(opts.root || REPO, REFERENCE_DATA), 'utf8'));
  const src = data.source || {};
  return { routes: routesFromReference(data), source: `${REFERENCE_DATA} (${src.repo}@${String(src.commit).slice(0, 10)}, ${src.ref})` };
}

function main() {
  const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? null : process.argv[i + 1]; };
  const { routes, source } = loadRoutes({ swagger: arg('swagger'), platform: arg('platform'), git: arg('git'), ref: arg('ref') });
  const pages = readEndpointPages(REPO);
  if (!pages.length || !routes.size) {
    console.error(`api-route-check: nothing to compare (${pages.length} endpoint pages, ${routes.size} backend routes from ${source})`);
    process.exit(2);
  }
  const r = checkRoutes(pages, routes);
  for (const p of r.problems) console.error(`route mismatch: ${p}`);
  const summary = `${r.checked} endpoint pages against ${routes.size} backend routes from ${source}`;
  console.log(r.problems.length ? `${r.problems.length} mismatch(es); ${summary}` : `ok: every page's method and path is a backend route; ${summary}`);
  process.exit(r.problems.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
