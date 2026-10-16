/**
 * Where the API checks (api-route-check, api-contract-check) read the backend from, chosen by the
 * same command-line options. First match wins:
 *   --swagger <file>          a swagger.json; no backend source files
 *   --platform <dir>          a platform checkout: <dir>/api_contracts/openapi/swagger.json, and its files
 *   --git <repo> [--ref <r>]  `git -C <repo> show <r>:<path>` (default ref origin/dev); read-only
 *   (none)                    the site's REST Reference data, src/data/reference/rest/futureagi.json:
 *                             the swagger at the commit reference.lock.json pins (offline, CI)
 *
 * Returns { kind: 'swagger' | 'reference', doc, source, readFile(path) | null }. readFile reads a
 * backend source file (a path from the repository root, e.g. futureagi/model_hub/views/scores.py),
 * or is null when the source has no files (--swagger, the Reference data).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SWAGGER_PATH = 'api_contracts/openapi/swagger.json';
export const REFERENCE_DATA = 'src/data/reference/rest/futureagi.json';

export function loadBackendSource(opts = {}) {
  if (opts.swagger) return { kind: 'swagger', doc: JSON.parse(fs.readFileSync(opts.swagger, 'utf8')), source: opts.swagger, readFile: null };
  if (opts.platform) {
    const file = path.join(opts.platform, SWAGGER_PATH);
    return {
      kind: 'swagger',
      doc: JSON.parse(fs.readFileSync(file, 'utf8')),
      source: file,
      readFile: (p) => fs.readFileSync(path.join(opts.platform, p), 'utf8'),
    };
  }
  if (opts.git) {
    const ref = opts.ref || 'origin/dev';
    const sha = execFileSync('git', ['-C', opts.git, 'rev-parse', ref], { encoding: 'utf8' }).trim();
    const show = (p) => execFileSync('git', ['-C', opts.git, 'show', `${sha}:${p}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    return { kind: 'swagger', doc: JSON.parse(show(SWAGGER_PATH)), source: `${opts.git} ${ref} (${sha.slice(0, 10)}):${SWAGGER_PATH}`, readFile: show };
  }
  const data = JSON.parse(fs.readFileSync(path.join(opts.root || REPO, REFERENCE_DATA), 'utf8'));
  const src = data.source || {};
  return { kind: 'reference', doc: data, source: `${REFERENCE_DATA} (${src.repo}@${String(src.commit).slice(0, 10)}, ${src.ref})`, readFile: null };
}

/** The source options from process.argv (--swagger, --platform, --git, --ref). */
export function sourceOptionsFromArgv(argv = process.argv) {
  const arg = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? null : argv[i + 1]; };
  return { swagger: arg('swagger'), platform: arg('platform'), git: arg('git'), ref: arg('ref') };
}
