/**
 * @module omega/lib/omega-site
 *
 * The Omega side of the sync: which commit the checkout is at, and the Omega site builder's
 * output for it. The builder (docs/public-docs/site/build.mjs in the Omega repository) is
 * run as is, into a temporary directory; this pipeline reads two of its outputs:
 *
 * - api/pages.json: every page's slug, title, lead, tab, group, status, headings and the
 *   path of its Markdown twin;
 * - the Markdown twins (`<slug>.md`): the page source with includes expanded, directives
 *   written as text, and links pointing at other twins or at GitHub.
 */

import { builderPublicRef, publicRepositorySetting } from './public-repository.mjs';

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BUILDER = path.join('docs', 'public-docs', 'site', 'build.mjs');

function git(omegaDir, args) {
  const result = spawnSync('git', ['-C', omegaDir, ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${omegaDir}: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

/**
 * The commit to record. `pin` (optional) names a commit whose tree must equal HEAD's, for a
 * checkout whose HEAD is a different commit with the same content (a merge of it, say).
 */
export function omegaCommit(omegaDir, pin) {
  if (!existsSync(path.join(omegaDir, BUILDER))) {
    throw new Error(`${omegaDir} is not an Omega checkout: ${BUILDER} is missing`);
  }
  const head = git(omegaDir, ['rev-parse', 'HEAD']);
  const tree = git(omegaDir, ['rev-parse', 'HEAD^{tree}']);
  const dirty = git(omegaDir, ['status', '--porcelain', '--untracked-files=no']) !== '';
  let commit = head;
  if (pin) {
    commit = git(omegaDir, ['rev-parse', '--verify', `${pin}^{commit}`]);
    const pinnedTree = git(omegaDir, ['rev-parse', `${commit}^{tree}`]);
    if (pinnedTree !== tree) throw new Error(`--pin ${pin} (${commit}) has tree ${pinnedTree}, HEAD has ${tree}: not the same content`);
  }
  return { head, commit, tree, dirty };
}

/**
 * Run the Omega site builder into `outDir` (which must not exist yet). The builder runs with
 * lib/twin-markers.mjs preloaded, so its Markdown twins keep tab groups, card grids, steps
 * and the hero as structure markers (see that module).
 */
export function buildOmegaSite(omegaDir, outDir, publicRepository = publicRepositorySetting()) {
  const repoRef = builderPublicRef(publicRepository);
  const preload = pathToFileURL(fileURLToPath(new URL('./twin-markers.mjs', import.meta.url))).href;
  const result = spawnSync(process.execPath, ['--import', preload, BUILDER, '--out', outDir, '--repo-ref', repoRef], {
    cwd: omegaDir,
    encoding: 'utf8',
    env: { ...process.env, OMEGA_SYNC_SITE: path.join(omegaDir, path.dirname(BUILDER)) },
    maxBuffer: 64 * 1024 * 1024
  });
  if (result.status !== 0) {
    throw new Error(`the Omega site builder failed (exit ${result.status}):\n${(result.stderr || result.stdout).trim()}`);
  }
  return result.stdout.trim();
}

/** pages.json and every page's twin. */
export async function readOmegaSite(outDir) {
  const api = JSON.parse(await readFile(path.join(outDir, 'api', 'pages.json'), 'utf8'));
  if (!Array.isArray(api.pages)) throw new Error('api/pages.json has no pages array');
  const pages = [];
  for (const page of api.pages) {
    for (const key of ['slug', 'title', 'markdown', 'tab', 'group']) {
      if (typeof page[key] !== 'string') throw new Error(`api/pages.json: page ${page.slug ?? '?'} has no ${key}`);
    }
    const twin = await readFile(path.join(outDir, ...page.markdown.split('/')), 'utf8');
    pages.push({ ...page, twin });
  }
  return { docVersion: api['doc-version'], pages };
}
