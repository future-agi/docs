import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applySiteNotes, OMEGA_CURRENT_VERSION } from './site-notes.mjs';

// OME-2575: every Omega page line that tells a reader which version is current says the
// version `omega --version` prints for the documented release. History (release notes,
// changelog, "first public release", "Verified against" stamps) is not a current-version line.

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const PAGES = path.join(REPO_ROOT, 'src/pages/docs/omega');
const lock = JSON.parse(readFileSync(path.join(REPO_ROOT, 'omega.lock.json'), 'utf8'));
const newStats = () => ({ siteNotes: { applied: [], missing: [] } });

const mdxFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? mdxFiles(full) : entry.name.endsWith('.mdx') ? [full] : [];
  });

// Backticks are optional: the v1.0.1 source types `1.0.0`, while a source that states the
// version through its release token syncs as plain 1.0.1.
const CURRENT_VERSION_PHRASES = [
  /builds version `?v?(\d+\.\d+\.\d+)/,
  /packages are version `?v?(\d+\.\d+\.\d+)/,
  /`@future-agi` scope, each at `?(\d+\.\d+\.\d+)/,
  /omega-model-response-provider`, each at `?(\d+\.\d+\.\d+)/,
  /GA `?v(\d+\.\d+\.\d+)/,
  /to install Omega v(\d+\.\d+\.\d+)/,
  /omega-workspace@(\d+\.\d+\.\d+) pack:cli/,
  /\/omega-cli-(\d+\.\d+\.\d+)\.tgz/
];

test('the current version is the release the pages are synced from', () => {
  if (/^v\d+\.\d+\.\d+$/.test(lock.ref ?? '')) assert.equal(OMEGA_CURRENT_VERSION, lock.ref.slice(1));
});

test('no Omega page names another version as the current one', () => {
  const stale = [];
  for (const file of mdxFiles(PAGES)) {
    const rel = path.relative(PAGES, file);
    if (rel.startsWith('releases/') || rel === 'help/changelog.mdx') continue;
    readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
      for (const phrase of CURRENT_VERSION_PHRASES) {
        const match = phrase.exec(line);
        if (match && match[1] !== OMEGA_CURRENT_VERSION) stale.push(`${rel}:${index + 1} says ${match[1]}`);
      }
    });
  }
  assert.deepEqual(stale, [], `the current Omega version is ${OMEGA_CURRENT_VERSION}`);
});

test('the version notes rewrite the stale version lines the v1.0.1 source still types', () => {
  const cases = [
    ['index', 'Omega is a framework. The source tree builds version `1.0.0`, which `omega --version` prints.'],
    ['help/faq', 'Libraries under the `@future-agi` scope, each at `1.0.0`. More.'],
    ['get-started/migrate/from-crewai', "  Omega's packages are version `1.0.0` ([Installation](/docs/omega/get-started/installation))."],
    ['get-started/migrate/from-langgraph', "  Omega's packages are version `1.0.0`: [Installation](/docs/omega/get-started/installation)."],
    ['get-started/migrate/from-mastra', "  Omega's packages are version `0.1.0`: [Installation](/docs/omega/get-started/installation)."]
  ];
  for (const [slug, text] of cases) {
    const stats = newStats();
    const out = applySiteNotes(slug, text, stats);
    assert.equal(out, text.replace(/`\d+\.\d+\.\d+`/, `\`${OMEGA_CURRENT_VERSION}\``), slug);
    assert.ok(stats.siteNotes.applied.includes(slug), slug);
  }
});

test('the version notes are optional: a source that already states the version passes untouched', () => {
  const text = "  Omega's packages are version 1.0.1: [Installation](/docs/omega/get-started/installation).";
  const stats = newStats();
  assert.equal(applySiteNotes('get-started/migrate/from-genkit', text, stats), text);
  assert.deepEqual(stats.siteNotes.missing, []);
});
