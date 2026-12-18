import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI_DIR = path.join(ROOT, 'src/pages/docs/cli');

const SIM_PAGES = [
  'environments',
  'runs',
  'scenarios-suites-and-personas',
  'actors-and-evaluations',
  'configuration-and-output',
  'simulate-quickstart',
];

function readPage(name) {
  return fs.readFileSync(path.join(CLI_DIR, `${name}.mdx`), 'utf8');
}

function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/`/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

function headingSlugs(page) {
  const slugs = new Set();
  let inFence = false;
  for (const line of page.split('\n')) {
    if (line.startsWith('```')) inFence = !inFence;
    if (inFence) continue;
    const m = /^#{2,6}\s+(.+?)\s*$/.exec(line);
    if (m) slugs.add(slugify(m[1]));
  }
  return slugs;
}

test('fagi sim pages document credentials, review, readiness and workers', () => {
  const env = readPage('environments');
  assert.match(env, /^### Pass credentials( \(upcoming — post-0\.3\.1\))?$/m);
  assert.match(env, /^### Review changes one by one( \(upcoming — post-0\.3\.1\))?$/m);
  assert.match(env, /^## Check run readiness( \(upcoming — post-0\.3\.1\))?$/m);
  assert.match(env, /`fagi sim env workers ENV_ID`/);
  assert.match(env, /preflight_not_ready/);
  const runs = readPage('runs');
  assert.match(runs, /selection\.held_back/);
  assert.match(readPage('simulate-quickstart'), /environment versioning/);
});

test('in-page and cross-page CLI anchors on fagi sim pages resolve', () => {
  const slugCache = new Map();
  const slugsFor = (name) => {
    if (!slugCache.has(name)) slugCache.set(name, headingSlugs(readPage(name)));
    return slugCache.get(name);
  };
  const broken = [];
  for (const name of SIM_PAGES) {
    const page = readPage(name);
    for (const [, target, anchor] of page.matchAll(/\]\(((?:\/docs\/cli(?:\/[\w-]+)?)?)#([\w-]+)\)/g)) {
      let targetName = name;
      if (target) {
        targetName = target === '/docs/cli' ? 'index' : target.replace('/docs/cli/', '');
      }
      if (!fs.existsSync(path.join(CLI_DIR, `${targetName}.mdx`))) continue;
      if (!slugsFor(targetName).has(anchor)) broken.push(`${name}: ${target}#${anchor}`);
    }
  }
  assert.deepEqual(broken, []);
});
