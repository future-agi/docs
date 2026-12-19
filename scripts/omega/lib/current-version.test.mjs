import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applySiteNotes, normalizeFrontmatterProse, OMEGA_CURRENT_VERSION, resolveCurrentVersion } from './site-notes.mjs';

// Every Omega page line that tells a reader which version is current says the
// version `omega --version` prints for the documented release. History (release notes,
// changelog, "first public release", "Verified against" stamps, minimum-version floors)
// is not a current-version line.

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const PAGES = path.join(REPO_ROOT, 'src/pages/docs/omega');
const lock = JSON.parse(readFileSync(path.join(REPO_ROOT, 'omega.lock.json'), 'utf8'));
const newStats = () => ({ siteNotes: { applied: [], missing: [] } });

const mdxFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? mdxFiles(full) : entry.name.endsWith('.mdx') ? [full] : [];
  });

const CURRENT_VERSION_PHRASES = [
  /builds version `?v?(\d+\.\d+\.\d+)/,
  /packages are version `?v?(\d+\.\d+\.\d+)/,
  /`@future-agi` scope, each at `?(\d+\.\d+\.\d+)/,
  /omega-model-response-provider`, each at `?(\d+\.\d+\.\d+)/,
  /GA `?v(\d+\.\d+\.\d+)/,
  /GA \(`v(\d+\.\d+\.\d+)`\)/,
  /to install Omega v(\d+\.\d+\.\d+)/,
  /Install Omega `?v(\d+\.\d+\.\d+)/,
  /`omega --version` prints `(\d+\.\d+\.\d+)`/,
  /`omega --version` and verify it prints `(\d+\.\d+\.\d+)`/,
  /omega-workspace@(\d+\.\d+\.\d+) pack:cli/,
  /\/omega-cli-(\d+\.\d+\.\d+)\.tgz/,
  /current (?:public npm )?release (?:is )?`?(\d+\.\d+\.\d+)/,
  /\((\d+\.\d+\.\d+) is the current release\)/,
  /published as `@future-agi\/omega-core` at version `(\d+\.\d+\.\d+)`/,
  /published as @future-agi\/omega-core at version (\d+\.\d+\.\d+)\./,
  /are on npm at `(\d+\.\d+\.\d+)`/,
  /pull the public `v(\d+\.\d+\.\d+)` images/,
  /(?:is the |Install )`@future-agi\/omega-memory@(\d+\.\d+\.\d+)`/,
  /(?:Package:\*\* |Install )`@future-agi\/omega-agent-harness@(\d+\.\d+\.\d+)`/,
  /published as `@future-agi\/omega-sdk` \(version `(\d+\.\d+\.\d+)`\)/,
  /ships on npm as `@future-agi\/omega-sdk` \(`(\d+\.\d+\.\d+)`\)/,
  /Additional `omega-client` (\d+\.\d+\.\d+) public APIs/,
  /Published npm packages \(`v(\d+\.\d+\.\d+)`\)/,
  /Published SDKs & CLI \(`(\d+\.\d+\.\d+)`\)/,
  /checkout-only in v(\d+\.\d+\.\d+)\)/,
  /not published to npm in `v(\d+\.\d+\.\d+)`/
];

test('resolveCurrentVersion reads explicit version, semver ref, or locked commit map', () => {
  assert.equal(resolveCurrentVersion({ version: '1.6.0', ref: 'main', commit: lock.commit }), '1.6.0');
  assert.equal(resolveCurrentVersion({ ref: 'v1.5.0', commit: '0'.repeat(40) }), '1.5.0');
  assert.equal(resolveCurrentVersion({ ref: 'main', commit: '9526fd88f8b9df7b26bcf543ae943cc16eb2ce7d' }), '1.5.0');
  assert.equal(OMEGA_CURRENT_VERSION, '1.5.0');
});

test('the current version is the release the pages are synced from', () => {
  if (/^v\d+\.\d+\.\d+$/.test(lock.ref ?? '')) assert.equal(OMEGA_CURRENT_VERSION, lock.ref.slice(1));
  assert.equal(OMEGA_CURRENT_VERSION, resolveCurrentVersion(lock));
});

test('no Omega page names another version (including stale 1.0.1) as the current one', () => {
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

test('zero stale 1.0.1 current-version lines remain on key Omega entry, install, faq, migrate, and docker pages', () => {
  const mustHaveZero101 = [
    'index.mdx',
    'get-started/installation.mdx',
    'get-started/quickstart.mdx',
    'help/faq.mdx',
    'help/versioning.mdx',
    'get-started/migrate/from-crewai.mdx',
    'get-started/migrate/from-genkit.mdx',
    'get-started/migrate/from-google-adk.mdx',
    'get-started/migrate/from-langchain.mdx',
    'get-started/migrate/from-langgraph.mdx',
    'get-started/migrate/from-langgraph-persistence.mdx',
    'get-started/migrate/from-mastra.mdx',
    'get-started/migrate/from-openai-agents-sdk.mdx',
    'get-started/migrate/from-vercel-ai-sdk.mdx',
    'get-started/migrate/from-modal-e2b-daytona-sandbox.mdx',
    'get-started/migrate/memory-from-mem0-and-others.mdx',
    'reference/index.mdx',
    'reference/sdk-api.mdx',
    'reference/refusals.mdx',
    'tutorials/01-quickstart.mdx',
    'tutorials/index.mdx',
    'guides/index.mdx',
    'guides/omega-2-0-foundational-os.mdx',
    'help/background/harness-platform-comparison.mdx'
  ];
  for (const rel of mustHaveZero101) {
    const text = readFileSync(path.join(PAGES, rel), 'utf8');
    assert.doesNotMatch(text, /\b1\.0\.1\b/, `${rel} still contains stale 1.0.1`);
  }
  // deploy/docker.mdx keeps verbatim locked Dockerfile/docker-compose.yml blocks,
  // while its pull prose points at OMEGA_CURRENT_VERSION images.
  const docker = readFileSync(path.join(PAGES, 'deploy/docker.mdx'), 'utf8');
  assert.ok(docker.includes(`public \`v${OMEGA_CURRENT_VERSION}\` images`), 'deploy/docker.mdx names current public image release');
  assert.ok(docker.includes(`ghcr.io/future-agi/omega-cli:${OMEGA_CURRENT_VERSION}`), 'deploy/docker.mdx names current omega-cli image');
  assert.ok(docker.includes(`ghcr.io/future-agi/omega-server:${OMEGA_CURRENT_VERSION}`), 'deploy/docker.mdx names current omega-server image');
  assert.doesNotMatch(docker, /pull the public `v1\.0\.1` images/, 'deploy/docker.mdx has no stale v1.0.1 pull prose');
});

test('the version notes deterministically rewrite stale 0.1.0, 1.0.0, and 1.0.1 current-version lines to OMEGA_CURRENT_VERSION', () => {
  const cases = [
    ['index', 'Omega is a framework. The source tree builds version `1.0.0`, which `omega --version` prints.'],
    ['index', 'Omega is a framework. The source tree builds version `1.0.1`, which `omega --version` prints.'],
    ['help/faq', 'Libraries under the `@future-agi` scope, each at `1.0.0`. More.'],
    ['help/faq', 'Libraries under the `@future-agi` scope, each at `1.0.1`. More.'],
    ['get-started/migrate/from-crewai', "  Omega's packages are version `1.0.0` ([Installation](/docs/omega/get-started/installation))."],
    ['get-started/migrate/from-crewai', "  Omega's packages are version `1.0.1` ([Installation](/docs/omega/get-started/installation))."],
    ['get-started/migrate/from-langgraph', "  Omega's packages are version `1.0.0`: [Installation](/docs/omega/get-started/installation)."],
    ['get-started/migrate/from-mastra', "  Omega's packages are version `0.1.0`: [Installation](/docs/omega/get-started/installation)."],
    ['reference/sdk-api', 'The SDK and core libraries are published as `@future-agi/omega-sdk` (version `1.0.1`) and `@future-agi/omega-core` (version `1.0.1`).'],
    ['reference/refusals', '(GA `v1.0.1` packages `@future-agi/omega*` are published on npm)']
  ];
  for (const [slug, text] of cases) {
    const stats = newStats();
    const out = applySiteNotes(slug, text, stats);
    assert.equal(out, text.replace(/`(v?)\d+\.\d+\.\d+`/g, `\`$1${OMEGA_CURRENT_VERSION}\``), `${slug}: ${text}`);
    assert.ok(stats.siteNotes.applied.includes(slug), slug);
  }
  assert.equal(
    normalizeFrontmatterProse("Omega's runtime is published as @future-agi/omega-core at version 1.0.1.", 'tutorials/01-quickstart'),
    `Omega's runtime is published as @future-agi/omega-core at version ${OMEGA_CURRENT_VERSION}.`
  );
});

test('historical changelog and release-notes 1.0.1 references pass through untouched', () => {
  const changelog = '### v1.0.1 (2026-12-11)\n\n- Omega 1.0.1 is published on npm.';
  const stats = newStats();
  assert.equal(applySiteNotes('help/changelog', changelog, stats), changelog);
  assert.equal(applySiteNotes('releases/1.0.1', 'Omega 1.0.1 is a maintenance release.', stats), 'Omega 1.0.1 is a maintenance release.');
  assert.deepEqual(stats.siteNotes.missing, []);
});

test('the version notes are optional: a source that already states the current version passes untouched', () => {
  const text = `  Omega's packages are version ${OMEGA_CURRENT_VERSION}: [Installation](/docs/omega/get-started/installation).`;
  const stats = newStats();
  assert.equal(applySiteNotes('get-started/migrate/from-genkit', text, stats), text);
  assert.deepEqual(stats.siteNotes.missing, []);
});
