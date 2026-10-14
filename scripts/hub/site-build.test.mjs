/**
 * The built site (SPEC §14.4 acceptance 2 and 3). Each case is a full `astro build` of ~25,000 pages
 * (about 2.5 minutes), so this runs only with HUB_SITE_TESTS=1:
 *
 *   HUB_SITE_TESTS=1 node --test scripts/hub/site-build.test.mjs
 *
 * A case reuses a finished build when HUB_SITE_DIST_FIXTURE, HUB_SITE_DIST_EMPTY or HUB_SITE_DIST_RULES
 * (with HUB_SITE_RULES_SNAPSHOT, the randomized snapshot it was built from) names one. Builds made here
 * go to a temporary folder and are deleted afterwards (each is ~2 GB).
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { displayedStrings, rulesView } from '../../src/lib/hub/rules-view.mjs';
import { randomizeRules } from '../../src/lib/hub/test-fixture.mjs';
import { writeData } from './lib/snapshot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURE = path.join(ROOT, 'scripts', 'hub', 'fixtures', 'registry-export.json');
const skip = process.env.HUB_SITE_TESTS === '1' ? false : 'set HUB_SITE_TESTS=1 to build the site (about 2.5 minutes per case)';

async function build(name, snapshot) {
  const given = process.env[`HUB_SITE_DIST_${name.toUpperCase()}`];
  if (given && existsSync(path.join(given, 'hub'))) return { dist: given, done: async () => {} };
  const work = await mkdtemp(path.join(tmpdir(), `hub-site-${name}-`));
  const data = path.join(work, 'data');
  if (snapshot) await writeData(snapshot, data);
  const dist = path.join(work, 'dist');
  const result = spawnSync('npx', ['astro', 'build', '--outDir', dist], {
    cwd: ROOT, encoding: 'utf8', timeout: 15 * 60_000, maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, OMEGA_HUB_DATA_DIR: data, OMEGA_HUB_REGISTRY: '' }
  });
  assert.equal(result.status, 0, `astro build failed:\n${String(result.stdout).slice(-4000)}\n${String(result.stderr).slice(-4000)}`);
  return { dist, done: () => (process.env.HUB_SITE_KEEP ? Promise.resolve() : rm(work, { recursive: true, force: true })) };
}

const page = (dist, route) => readFileSync(path.join(dist, route, 'index.html'), 'utf8');
const refreshTo = (html) => /<meta http-equiv="refresh" content="0; url=([^"]+)"/.exec(html)?.[1] ?? null;
const between = (html, start, end) => { const a = html.indexOf(start); return a < 0 ? '' : html.slice(a, html.indexOf(end, a + start.length)); };

test('the fixture build: entry, tombstone, redirect, legacy and publisher pages', { skip }, async () => {
  const { dist, done } = await build('fixture', JSON.parse(readFileSync(FIXTURE, 'utf8')));
  try {
    const first = page(dist, 'hub/future-agi/first-agent');
    for (const text of ['Confirmed in review', 'Reviewed by Future AGI', 'omega hub add hub:future-agi/first-agent@1.0.0', 'Discuss on Discord',
      'https://discord.com/invite/n2tCUKBkAw', 'Like on Future AGI', 'https://app.futureagi.com/dashboard/hub/future-agi/first-agent?report=1',
      'Maintainer pick', 'Checked live with', 'Remixes (1)', 'from commit']) assert.ok(first.includes(text), `first-agent: ${text}`);
    const csv = page(dist, 'hub/acme-labs/csv-answers');
    for (const text of ['Derived from', 'href="/hub/future-agi/first-agent"', 'Image: A chart of the sample data', 'Yanked: Ran a shell command', 'Verified publisher', '1 flagged call reviewed'])
      assert.ok(csv.includes(text), `csv-answers: ${text}`);
    assert.doesNotMatch(between(csv, 'class="hub-readme"', '</section>'), /<img/);
    const notes = page(dist, 'hub/sam-dev/notes-tools');
    assert.ok(notes.includes('Not ranked: quality'));
    assert.match(notes, /<strong>—<\/strong>/);
    assert.ok(page(dist, 'hub/someone/thing').includes('Removed: security issue'));
    assert.equal(refreshTo(page(dist, 'hub/acme-labs/old-csv')), '/hub/acme-labs/csv-answers');
    assert.equal(refreshTo(page(dist, 'hub/first-agent')), '/hub/future-agi/first-agent');
    assert.equal(refreshTo(page(dist, 'hub/notes-plugin')), '/hub');
    assert.equal(refreshTo(page(dist, 'hub/makers')), '/hub/publishers');
    const browse = page(dist, 'hub');
    assert.ok(browse.includes('Maintainer picks this week'));
    assert.match(browse, /<li class="hub-card" data-card data-ref="sam-dev\/notes-tools" hidden/);
    for (const handle of ['acme-labs', 'future-agi', 'sam-dev']) assert.ok(existsSync(path.join(dist, 'hub', 'publishers', handle, 'index.html')), handle);
    assert.ok(page(dist, 'hub/publishers').includes('Acme Labs'));
  } finally { await done(); }
});

test('a build with no registry data succeeds and says the registry is not connected', { skip }, async () => {
  const { dist, done } = await build('empty', null);
  try {
    assert.ok(page(dist, 'hub').includes('The Hub registry is not connected to this build'));
    assert.ok(page(dist, 'hub/submit').includes('The Hub registry is not connected to this build'));
    assert.equal(refreshTo(page(dist, 'hub/first-agent')), '/hub');
    assert.ok(!existsSync(path.join(dist, 'hub', 'future-agi')));
  } finally { await done(); }
});

test('no hard-coded rules: every randomized rules text appears on /hub/submit', { skip }, async () => {
  const given = process.env.HUB_SITE_RULES_SNAPSHOT;
  const snapshot = given ? JSON.parse(readFileSync(given, 'utf8')) : JSON.parse(readFileSync(FIXTURE, 'utf8'));
  if (!given) snapshot.rules = randomizeRules(snapshot.rules);
  const { dist, done } = await build('rules', snapshot);
  try {
    const html = page(dist, 'hub/submit');
    const strings = displayedStrings(rulesView(snapshot.rules));
    assert.ok(strings.length >= 50);
    assert.deepEqual(strings.filter((text) => !html.includes(text)), []);
    const entry = page(dist, 'hub/acme-labs/csv-answers');
    for (const text of [snapshot.rules.counts.installs, snapshot.rules.counts.opens, ...snapshot.rules.reviewMeans]) assert.ok(entry.includes(text), text);
    if (process.env.HUB_SITE_KEEP) await writeFile(path.join(path.dirname(dist), 'snapshot.json'), JSON.stringify(snapshot));
  } finally { await done(); }
});
