/**
 * Where the API checks (api-route-check, api-contract-check) read the backend from, chosen by the
 * same command-line options. First match wins:
 *   --swagger <file>          a swagger.json; no backend source files
 *   --platform <dir>          a platform checkout: <dir>/api_contracts/openapi/swagger.json, and its files
 *   --git <repo> [--ref <r>]  `git -C <repo> show <r>:<path>` (default ref origin/dev); read-only
 *   (none)                    the site's REST Reference data, src/data/reference/rest/futureagi.json:
 *                             the swagger at the commit reference.lock.json pins (offline, CI)
 *
 * Returns { kind: 'swagger' | 'reference', doc, source, commit, readFile(path) | null, readAt }; readAt(commit),
 * for a git source, returns a reader of the files at another commit (the truth ledger's citations). `commit` is the
 * backend commit the source is (null for --swagger, or a --platform directory that is not a git
 * checkout). readFile reads a
 * backend source file (a path from the repository root, e.g. futureagi/model_hub/views/scores.py),
 * or is null when the source has no files (--swagger, the Reference data). readFile.grep(word) lists
 * the backend files that contain the word (git grep -l -w), for body-carriers.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SWAGGER_PATH = 'api_contracts/openapi/swagger.json';
export const REFERENCE_DATA = 'src/data/reference/rest/futureagi.json';
const BACKEND_DIR = 'futureagi';

/** `git grep -l` output as paths; no match (exit 1) is an empty list. */
function gitGrep(args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).split('\n').filter(Boolean);
  } catch (e) {
    if (e.status === 1) return [];
    throw e;
  }
}

/** readAt(commit) for a git checkout: a reader of the backend files at another commit (the ledger's). */
const gitReader = (repo) => (commit) => (p) => execFileSync('git', ['-C', repo, 'show', `${commit}:${p}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

export function loadBackendSource(opts = {}) {
  if (opts.swagger) return { kind: 'swagger', doc: JSON.parse(fs.readFileSync(opts.swagger, 'utf8')), source: opts.swagger, commit: null, readFile: null };
  if (opts.platform) {
    const file = path.join(opts.platform, SWAGGER_PATH);
    let commit = null;
    try { commit = execFileSync('git', ['-C', opts.platform, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not a checkout */ }
    const readFile = (p) => fs.readFileSync(path.join(opts.platform, p), 'utf8');
    // The backend files that contain a word (body-carriers.mjs); the working tree's tracked files.
    readFile.grep = (word) => gitGrep(['-C', opts.platform, 'grep', '-l', '-w', '-F', word, '--', BACKEND_DIR]);
    const readAt = commit ? gitReader(opts.platform) : null;
    return { kind: 'swagger', doc: JSON.parse(fs.readFileSync(file, 'utf8')), source: file, commit, readFile, readAt };
  }
  if (opts.git) {
    const ref = opts.ref || 'origin/dev';
    const sha = execFileSync('git', ['-C', opts.git, 'rev-parse', ref], { encoding: 'utf8' }).trim();
    const show = (p) => execFileSync('git', ['-C', opts.git, 'show', `${sha}:${p}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    show.grep = (word) => gitGrep(['-C', opts.git, 'grep', '-l', '-w', '-F', word, sha, '--', BACKEND_DIR]).map((l) => l.replace(`${sha}:`, ''));
    return { kind: 'swagger', doc: JSON.parse(show(SWAGGER_PATH)), source: `${opts.git} ${ref} (${sha.slice(0, 10)}):${SWAGGER_PATH}`, commit: sha, readFile: show, readAt: gitReader(opts.git) };
  }
  const data = JSON.parse(fs.readFileSync(path.join(opts.root || REPO, REFERENCE_DATA), 'utf8'));
  const src = data.source || {};
  return { kind: 'reference', doc: data, source: `${REFERENCE_DATA} (${src.repo}@${String(src.commit).slice(0, 10)}, ${src.ref})`, commit: src.commit || null, readFile: null };
}

/** The source options from process.argv (--swagger, --platform, --git, --ref). */
export function sourceOptionsFromArgv(argv = process.argv) {
  const arg = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? null : argv[i + 1]; };
  return { swagger: arg('swagger'), platform: arg('platform'), git: arg('git'), ref: arg('ref') };
}

/**
 * Problems with a command line for these checks: an unknown argument, or a flag without its value.
 * A mistyped flag must not fall back to the offline default and print "ok" (r4 verify2 P3c: an
 * unsplit "--git <path> --ref origin/dev" argument did). `extra` names more flags: { '--x': 0 | 1 }.
 */
export function argvProblems(argv, extra = {}) {
  const known = { '--swagger': 1, '--platform': 1, '--git': 1, '--ref': 1, ...extra };
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const n = known[argv[i]];
    if (n === undefined) { out.push(`unknown argument ${JSON.stringify(argv[i])}`); continue; }
    if (n && (i + 1 >= argv.length || argv[i + 1].startsWith('--'))) out.push(`${argv[i]} needs a value`);
    i += n;
  }
  if (argv.includes('--ref') && !argv.includes('--git')) out.push('--ref needs --git');
  return out;
}
