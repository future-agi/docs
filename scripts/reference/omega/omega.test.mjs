import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256 } from '../lib/model.mjs';
import { OMEGA_INDEX, omegaDrift } from './drift.mjs';
import { newNameReport } from '../../omega/lib/npm-names.mjs';
import { collectExtracted, mapShardText, planOmega, releaseVersionFromRef, sanitizeOmegaShard, skippedLanguages, syncOmegaReference } from './step.mjs';
import { versionOf } from '../../../src/lib/reference/page-symbol.mjs';

const quiet = () => {};
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const put = (dir, file, value) => {
  mkdirSync(join(dir, file, '..'), { recursive: true });
  writeFileSync(join(dir, file), typeof value === 'string' ? value : `${JSON.stringify(value)}\n`);
};
const omegaShard = (id, commit, repo = 'future-agi/omega') => ({
  schemaVersion: 1,
  source: { id: 'omega', repo, commit, publicSourceLinks: false, generator: { name: 'g', version: '1' } },
  package: { id, language: id.split(':')[0], name: id, slug: id.split(':')[1] },
  modules: [],
  symbols: [{ id: `${id}/index/A` }],
});
const git = (dir, ...args) => {
  const r = spawnSync('git', ['-C', dir, '-c', 'user.name=test', '-c', 'user.email=', ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

// A stand-in for Omega's driver: same flags and output layout, shards carry `git rev-parse HEAD`.
const FAKE_DRIVER = `
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const argv = process.argv.slice(2);
const out = argv[argv.indexOf('--out') + 1];
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const named = process.env.FAKE_WORKSPACE_NAMES;
const shard = (id) => ({ schemaVersion: 1, source: { id: 'omega', repo: 'future-agi/omega', commit, publicSourceLinks: false, generator: { name: 'g', version: '1' } },
  package: { id, language: id.split(':')[0], name: named ? '@omega/core' : id, slug: id.split(':')[1] }, modules: [], symbols: [{ id: id + '/index/A' }] });
const write = (file, value) => { mkdirSync(join(out, file, '..'), { recursive: true }); writeFileSync(join(out, file), JSON.stringify(value) + '\\n'); };
write('typescript/omega-a.json', shard('typescript:omega-a'));
write('http/omega-web.openapi.json', { openapi: '3.1.0', paths: {} });
if (process.env.FAKE_SKIP_PYTHON) console.log('reference: SKIPPED python: python3 cannot import griffe');
else write('python/omega-p.json', shard('python:omega-p'));
`;

function fakeOmega() {
  const dir = tmp('omega-co-');
  git(dir, 'init', '-q');
  put(dir, 'scripts/reference/extract.mjs', FAKE_DRIVER);
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'extractor');
  return { dir, commit: git(dir, 'rev-parse', 'HEAD') };
}

test('skippedLanguages reads the driver SKIPPED lines', () => {
  const m = skippedLanguages('typescript: {}\nreference: SKIPPED python: no griffe here\nreference: 3 packages\n');
  assert.deepEqual([...m], [['python', 'no griffe here']]);
});

test('collectExtracted copies Omega model shards only', () => {
  const out = tmp('omega-out-');
  put(out, 'typescript/omega-a.json', omegaShard('typescript:omega-a', 'a'.repeat(40)));
  put(out, 'typescript/other.json', omegaShard('typescript:other', 'a'.repeat(40), 'someone/else'));
  put(out, 'http/omega-web.openapi.json', { openapi: '3.1.0' });
  const { files, notRendered } = collectExtracted(out);
  assert.deepEqual([...files.keys()], ['typescript/omega-a.json']);
  assert.deepEqual(notRendered, ['http/omega-web.openapi.json', 'typescript/other.json']);
});

test('the step writes the shards and index, removes stale Omega shards, keeps platform shards, and --check reproduces', () => {
  const { dir, commit } = fakeOmega();
  const data = tmp('omega-data-');
  put(data, 'python/futureagi.json', omegaShard('python:futureagi', 'b'.repeat(40), 'future-agi/futureagi-sdk'));
  put(data, 'typescript/omega-old.json', omegaShard('typescript:omega-old', 'c'.repeat(40)));
  const platformBefore = readFileSync(join(data, 'python/futureagi.json'), 'utf8');

  const r = syncOmegaReference({ omegaDir: dir, dataDir: data, omegaLock: { commit }, log: quiet });
  assert.deepEqual(r.diff.added.sort(), [OMEGA_INDEX, 'python/omega-p.json', 'typescript/omega-a.json']);
  assert.deepEqual(r.diff.removed, ['typescript/omega-old.json']);
  assert.equal(existsSync(join(data, 'typescript/omega-old.json')), false);
  assert.equal(readFileSync(join(data, 'python/futureagi.json'), 'utf8'), platformBefore);
  const index = JSON.parse(readFileSync(join(data, OMEGA_INDEX), 'utf8'));
  assert.equal(index.commit, commit);
  assert.deepEqual(index.notRendered, ['http/omega-web.openapi.json']);
  assert.deepEqual(index.packages.map((p) => [p.file, p.commit]), [['python/omega-p.json', commit], ['typescript/omega-a.json', commit]]);
  assert.equal(index.packages[1].sha256, sha256(readFileSync(join(data, 'typescript/omega-a.json'), 'utf8')));

  assert.equal(syncOmegaReference({ omegaDir: dir, dataDir: data, check: true, log: quiet }).differs, false);
  const noPython = { ...process.env, FAKE_SKIP_PYTHON: '1' }; // skipping Python on the same commit changes nothing
  assert.equal(syncOmegaReference({ omegaDir: dir, dataDir: data, check: true, env: noPython, log: quiet }).differs, false);
  assert.deepEqual(omegaDrift({ dataDir: data, omegaLock: { commit } }), []);
  const drift = omegaDrift({ dataDir: data, omegaLock: { commit: 'd'.repeat(40) } });
  assert.equal(drift.length, 1);
  assert.match(drift[0], new RegExp(`omega drift: 2 of 2 Omega shard\\(s\\).*pins \\(ddddddddd\\): 2 from ${commit.slice(0, 9)}`));

  // A new Omega commit: --check now differs, and nothing is written.
  put(dir, 'NOTE', 'x');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'next');
  const before = readFileSync(join(data, 'typescript/omega-a.json'), 'utf8');
  assert.equal(syncOmegaReference({ omegaDir: dir, dataDir: data, check: true, log: quiet }).differs, true);
  assert.equal(readFileSync(join(data, 'typescript/omega-a.json'), 'utf8'), before);
});

test('a skipped language keeps its committed shards, which then fail the drift check', () => {
  const { dir, commit } = fakeOmega();
  const data = tmp('omega-data-');
  const old = 'e'.repeat(40);
  put(data, 'python/omega-p.json', omegaShard('python:omega-p', old));
  syncOmegaReference({ omegaDir: dir, dataDir: data, env: { ...process.env, FAKE_SKIP_PYTHON: '1' }, log: quiet });
  const index = JSON.parse(readFileSync(join(data, OMEGA_INDEX), 'utf8'));
  assert.deepEqual(index.keptFromEarlierRun, ['python/omega-p.json']);
  assert.equal(index.packages.find((p) => p.file === 'python/omega-p.json').commit, old);
  assert.match(omegaDrift({ dataDir: data, omegaLock: { commit } }).join('\n'), /1 of 2 Omega shard\(s\).*1 from eeeeeeeee/);
});

test('a dirty checkout, a checkout without extractors and a path collision are refused', () => {
  const { dir } = fakeOmega();
  writeFileSync(join(dir, 'scripts/reference/extract.mjs'), `${FAKE_DRIVER}\n// edited\n`);
  assert.throws(() => syncOmegaReference({ omegaDir: dir, dataDir: tmp('omega-data-'), log: quiet }), /uncommitted changes/);
  assert.throws(() => syncOmegaReference({ omegaDir: tmp('not-omega-'), dataDir: tmp('omega-data-'), log: quiet }), /has no scripts\/reference\/extract\.mjs/);

  const data = tmp('omega-data-');
  put(data, 'typescript/omega-a.json', omegaShard('typescript:omega-a', 'b'.repeat(40), 'future-agi/traceAI'));
  const extracted = { files: new Map([['typescript/omega-a.json', { text: '{}' }]]), notRendered: [] };
  assert.throws(() => planOmega({ dataDir: data, extracted, info: { commit: 'a'.repeat(40), tree: 'b'.repeat(40) } }), /is not an Omega shard; refusing/);
});

test('drift: no Omega data passes; a missing index, an edited shard or a missing omega.lock.json fail', () => {
  const commit = 'a'.repeat(40);
  assert.deepEqual(omegaDrift({ dataDir: tmp('omega-data-'), omegaLock: null }), []);

  const data = tmp('omega-data-');
  put(data, 'cli/omega.json', omegaShard('cli:omega', commit));
  assert.match(omegaDrift({ dataDir: data, omegaLock: { commit } }).join('\n'), /but no omega-index\.json/);

  const text = readFileSync(join(data, 'cli/omega.json'), 'utf8');
  put(data, OMEGA_INDEX, { commit, packages: [{ file: 'cli/omega.json', sha256: sha256(text) }] });
  assert.deepEqual(omegaDrift({ dataDir: data, omegaLock: { commit } }), []);
  writeFileSync(join(data, 'cli/omega.json'), text.replace('index/A', 'index/B'));
  assert.match(omegaDrift({ dataDir: data, omegaLock: { commit } }).join('\n'), /differs from its sha256/);
  assert.match(omegaDrift({ dataDir: data, omegaLock: null }).join('\n'), /no omega\.lock\.json/);
});

// The Omega workspace names are not the published ones; the shards are written with the recorded publish names.
const layout = (head, items) => `${head},\n  "modules": [],\n  "symbols": [\n${items.map((item) => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]\n}\n`;
const namedShard = () => {
  const head = JSON.stringify(
    {
      schemaVersion: 1,
      source: { id: 'omega', repo: 'future-agi/omega', commit: 'a'.repeat(40), publicSourceLinks: false, generator: { name: 'g', version: '1' } },
      package: {
        id: 'typescript:omega-core', language: 'typescript', name: '@omega/core', slug: 'omega-core',
        registry: { kind: 'none', name: '@omega/core', published: false },
        readme: { markdown: '# @omega/core\n\n`npm install @omega/core`\nSee @omega/hub and @omega/*.' }
      }
    },
    null,
    2
  ).replace(/\n\}$/, '');
  const items = [
    { id: 'typescript:omega-core/index/A', importPaths: ['@omega/core', '@omega/memory/eval'], type: { text: 'import("@omega/core").A' }, hashes: { signature: '2732f985f65ebc05' } },
    { id: 'typescript:omega-core/index/B', summary: 'Re-exported by @omega/sdk and @omega/cli' }
  ];
  return layout(head, items);
};

test('mapShardText writes recorded package names, keeps the layout, and reports what has no recorded name', () => {
  const text = namedShard();
  const report = newNameReport();
  const mapped = mapShardText(text, { report, where: 'typescript/omega-core.json' });
  assert.equal(mapped, text.replaceAll('@omega/core', '@future-agi/omega-core').replaceAll('@omega/memory', '@future-agi/omega-memory').replaceAll('@omega/sdk', '@future-agi/omega-sdk').replaceAll('@omega/cli', '@future-agi/omega').replaceAll('@omega/hub', 'the hub package, which is not published to npm in this release').replaceAll('@omega/*', 'Omega workspace packages'));
  assert.equal(mapped.split('\n').length, text.split('\n').length, 'one element per line, as the extractor wrote it');
  const shard = JSON.parse(mapped);
  assert.equal(shard.package.name, '@future-agi/omega-core');
  assert.equal(shard.package.registry.name, '@future-agi/omega-core');
  assert.equal(shard.package.readme.markdown, '# @future-agi/omega-core\n\n`npm install @future-agi/omega-core`\nSee the hub package, which is not published to npm in this release and Omega workspace packages.');
  assert.deepEqual(shard.symbols[0].importPaths, ['@future-agi/omega-core', '@future-agi/omega-memory/eval']);
  assert.deepEqual(shard.symbols[0].hashes, { signature: '2732f985f65ebc05' });
  assert.deepEqual([...report.unmapped.keys()], ['@omega/hub']);
  assert.deepEqual([...report.scope.keys()], ['@omega/*']);
  assert.equal(mapShardText(mapped), mapped, 'idempotent');
  assert.equal(mapShardText('{"a":1}\n'), '{"a":1}\n');
});

test('mapShardText refuses a package name in an object key rather than guess', () => {
  assert.throws(() => mapShardText('{"dependencies":{"@omega/core":"workspace:*"}}\n', { where: 'cli/omega.json' }), /cli\/omega\.json: mapping the package names changed more than string values/);
});

test('collectExtracted maps package names, and the index records the sha256 of the text as written', () => {
  const out = tmp('omega-out-');
  put(out, 'typescript/omega-core.json', namedShard());
  const report = newNameReport();
  const extracted = collectExtracted(out, undefined, report);
  const { text, shard } = extracted.files.get('typescript/omega-core.json');
  assert.equal(shard.package.name, '@future-agi/omega-core');
  assert.equal(text, mapShardText(namedShard()));
  assert.ok(report.mapped >= 8);
  const { next } = planOmega({ dataDir: tmp('omega-data-'), extracted, info: { commit: 'a'.repeat(40), tree: 'b'.repeat(40) } });
  const index = JSON.parse(next.get(OMEGA_INDEX));
  assert.equal(index.packages[0].sha256, sha256(text));
  assert.equal(index.packages[0].bytes, Buffer.byteLength(text));
});

test('the step writes publish names, passes the drift check, and --check reproduces the mapped shards', () => {
  const { dir, commit } = fakeOmega();
  const data = tmp('omega-data-');
  const env = { ...process.env, FAKE_WORKSPACE_NAMES: '1' };
  const lines = [];
  syncOmegaReference({ omegaDir: dir, dataDir: data, omegaLock: { commit }, env, log: (line) => lines.push(line) });
  assert.equal(JSON.parse(readFileSync(join(data, 'typescript/omega-a.json'), 'utf8')).package.name, '@future-agi/omega-core');
  assert.ok(lines.some((line) => /npm names: 2 package-name occurrence\(s\) mapped/.test(line)));
  assert.deepEqual(omegaDrift({ dataDir: data, omegaLock: { commit } }), []);
  assert.equal(syncOmegaReference({ omegaDir: dir, dataDir: data, check: true, env, log: quiet }).differs, false);
  // Shards still holding the workspace name are out of date: a run with the mapping would change them.
  const stale = JSON.parse(readFileSync(join(data, 'typescript/omega-a.json'), 'utf8'));
  stale.package.name = '@omega/core';
  writeFileSync(join(data, 'typescript/omega-a.json'), `${JSON.stringify(stale)}\n`);
  assert.equal(syncOmegaReference({ omegaDir: dir, dataDir: data, check: true, env, log: quiet }).differs, true);
});

test('shards use bare names for unshipped packages, retaining JSON layout and provenance', () => {
  for (const name of ['hub', 'studio', 'agent-server', 'managed-runtime', 'computer-use-provider', 'future-private']) {
    const text = JSON.stringify({ name: `@omega/${name}`, importPath: `@omega/${name}/tools`, type: { text: `import("@omega/${name}").A` }, hashes: { signature: 'untouched' } }, null, 2) + '\n';
    const mapped = mapShardText(text);
    assert.equal(mapped, text.replaceAll(`@omega/${name}`, name));
    assert.equal(mapShardText(mapped), mapped);
  }
});

test('shard string values retain checkout contexts through JSON escaping', () => {
  const workspaceDirs = new Map([['@omega/core', 'packages/engine']]);
  const values = [
    ['pnpm --filter "@omega/core..." build', 'pnpm --filter "./packages/engine..." build'],
    ['"@omega/core": "workspace:*"', '"packages/engine": "workspace:*"'],
    ['```json title="package.json"\n{"name":"@omega/core"}\n```', '```json title="package.json"\n{"name":"packages/engine"}\n```'],
    ['```yaml title="pnpm-workspace.yaml"\npackages:\n  - "@omega/core"\n```', '```yaml title="pnpm-workspace.yaml"\npackages:\n  - "packages/engine"\n```'],
    ['packages/@omega/core/src/a.ts', 'packages/engine/src/a.ts'],
    ['"@omega/core": minor', '"packages/engine": minor # directory shown instead of the workspace package name'],
    ["Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@omega/core'", 'Error [ERR_MODULE_NOT_FOUND]: Cannot find package [workspace name omitted; see packages/engine]'],
    ['git tag named `@omega/core@<version>`', 'git tag named `[workspace name omitted; see packages/engine]@<version>`']
  ];
  for (const [before, after] of values) {
    const input = JSON.stringify({ readme: { markdown: before } }, null, 2) + '\n';
    assert.equal(mapShardText(input, { workspaceDirs }), JSON.stringify({ readme: { markdown: after } }, null, 2) + '\n');
  }
});

test('shard context rule: decoded Markdown distinguishes prose, labels, types and imports', () => {
  const markdown = [
    '# @omega/studio',
    '',
    'Use @omega/studio. Then @omega/studio runs.',
    '',
    '| @omega/studio | `@omega/hub` |',
    'See [@omega/hub](/hub).',
    '```ts',
    'import { server } from "@omega/studio";',
    'type Server = import("@omega/studio").Server;',
    '```'
  ].join('\n');
  const input = { package: { name: '@omega/studio', readme: { markdown } }, modules: [{ importPath: '@omega/studio', summary: '@omega/studio is private.' }], symbols: [{ type: { text: 'import("@omega/studio").Server' } }] };
  const text = JSON.stringify(input, null, 2) + '\n';
  const mapped = mapShardText(text);
  const out = JSON.parse(mapped);
  assert.equal(out.package.name, 'studio');
  assert.equal(out.modules[0].importPath, 'studio');
  assert.equal(out.modules[0].summary, 'studio is private.');
  assert.equal(out.symbols[0].type.text, 'import("studio").Server');
  assert.equal(out.package.readme.markdown, [
    '# studio', '',
    'Use the studio package, which is not published to npm in this release. Then studio runs.', '',
    '| studio | `hub` |', 'See [hub](/hub).', '```ts',
    '// the studio package is not published to npm in this release and is built from the omega repo',
    'type Server = import("studio").Server;', '```'
  ].join('\n'));
  assert.equal(mapped.split('\n').length, text.split('\n').length);
  assert.equal(mapShardText(mapped), mapped);
});

test('shard policy follows the distribution when a formerly private package ships', async () => {
  const { distribution } = await import('../../omega/lib/npm-names.mjs');
  const next = { ...distribution, ship: { ...distribution.ship, libraries: [...distribution.ship.libraries, '@omega/hub'] } };
  assert.equal(mapShardText('{"name":"@omega/hub"}\n', { distribution: next }), '{"name":"@future-agi/omega-hub"}\n');
});

test('sanitizeOmegaShard replaces stale not-on-npm README boilerplate on published TS packages and keeps unpublished intact', () => {
  const registry = {
    'typescript:omega-core': { published: true, latest: '1.0.1' },
    'typescript:omega-memory': { published: true, latest: '1.0.1' },
    'typescript:omega-agent-harness': { published: true, latest: '1.0.1' },
    'typescript:omega-workflow-local-provider': { published: true, latest: '1.0.1' },
    'typescript:omega-gateway': { published: true, latest: '1.0.1' },
    'typescript:omega-agent-server': { published: false },
  };
  const cases = [
    [
      'typescript:omega-core',
      '@future-agi/omega-core',
      '`@future-agi/omega-core` is not on npm: the package is `"private": true`, and the `@future-agi/omega-core` name on the public npm registry belongs to another project. Build the repository at its root with `pnpm install && pnpm build`. Core imports the built `@future-agi/omega-memory` package, so build the whole workspace rather than core alone.',
    ],
    [
      'typescript:omega-memory',
      '@future-agi/omega-memory',
      'The package is not published to npm (`"private": true`). Build the repository at its root with `pnpm install && pnpm build`. From the repository root it resolves under their workspace names as `packages/memory`.',
    ],
    [
      'typescript:omega-agent-harness',
      '@future-agi/omega-agent-harness',
      "The package is open source (Apache-2.0) but not published to npm yet. Build the repository\n(`pnpm install && pnpm build`). The examples below call the bin `agent-harness`; until the package\nis published, run `node dist/cli.js` from this package's directory instead.",
    ],
    [
      'typescript:omega-workflow-local-provider',
      '@future-agi/omega-workflow-local-provider',
      'It is open source (Apache-2.0), private to this workspace (`"private": true`) and not published to npm. Build the repository (`pnpm install && pnpm build`); from the repository root it also resolves under their workspace names as `packages/workflow-local-provider`.',
    ],
    [
      'typescript:omega-gateway',
      '@future-agi/omega-gateway',
      'It is open source (Apache-2.0) but not published to npm yet. Build the repository (`pnpm install && pnpm build`) and import the built package.',
    ],
  ];
  for (const [id, name, markdown] of cases) {
    const out = sanitizeOmegaShard({ package: { id, language: 'typescript', name, readme: { markdown } } }, { registry });
    assert.equal(out.package.install, `npm install ${name}`);
    assert.match(out.package.readme.markdown, new RegExp(`npm install ${name.replace('/', '\\/')}`));
    assert.doesNotMatch(out.package.readme.markdown, /is not on npm|not published to npm/i);
  }
  const unpub = sanitizeOmegaShard(
    { package: { id: 'typescript:omega-agent-server', language: 'typescript', name: 'agent-server', readme: { markdown: 'It is open source (Apache-2.0) but not published to npm yet.' } } },
    { registry }
  );
  assert.equal(unpub.package.registry.published, false);
  assert.match(unpub.package.readme.markdown, /not published to npm yet/);
});

test('sanitizeOmegaShard normalizes the OAuth provider list in cli:omega/login/login', async () => {
  const { deniedTextIn } = await import('../lib/denied-text.mjs');
  const out = sanitizeOmegaShard({
    package: { id: 'cli:omega', language: 'cli', name: 'omega' },
    symbols: [{
      id: 'cli:omega/login/login',
      doc: {
        summary: 'Store a model API key.',
        markdown: '`omega login` connects a model vendor. Supports API keys across 34 vendors, OAuth / subscription sign-in for OpenAI ChatGPT, Anthropic Claude Pro/Max, GitHub Copilot (GitHub.com and Enterprise), xAI SuperGrok/X Premium, Google Gemini AI Ultra (pilot), and OpenRouter PKCE, plus the local Claude Code binary route (`--reuse`) and headless pairing (`--pair`). Credentials are stored mode `0600` in `~/.omega/connect.json` and never printed.',
      },
      params: [{
        name: '--oauth',
        doc: { summary: 'old', markdown: 'Sign in with OAuth for (`openai`, `anthropic`).' },
      }],
      cli: {
        flags: [{
          name: '--oauth',
          doc: {
            summary: 'Sign in with OAuth / subscription for supported providers (`openai`, `anthropic`, `github-copilot`, `xai`, `google`, `openrouter`).',
            markdown: 'Sign in with OAuth / subscription for supported providers (`openai`, `anthropic`, `github-copilot`, `xai`, `google`, `openrouter`). Refuses unsupported vendors with exit code 2.',
          },
        }],
      },
    }],
  });
  assert.deepEqual(deniedTextIn(out), []);
  const md = out.symbols[0].doc.markdown;
  assert.doesNotMatch(md, /Claude Pro\/Max|SuperGrok|AI Ultra/i);
  assert.doesNotMatch(md, /com and Enterprise\)/);
  assert.match(md, /Credentials are stored mode `0600`/);
  assert.doesNotMatch(md, /1\.0\.1/);
  assert.doesNotMatch(md, /`anthropic`/);
  for (const p of ['openai', 'github-copilot', 'xai', 'opencode', 'huggingface', 'moonshot', 'openrouter', 'google']) {
    assert.match(md, new RegExp('`' + p + '`'));
    assert.match(out.symbols[0].params[0].doc.markdown, new RegExp('`' + p + '`'));
    assert.match(out.symbols[0].cli.flags[0].doc.summary, new RegExp('`' + p + '`'));
    assert.match(out.symbols[0].cli.flags[0].doc.markdown, new RegExp('`' + p + '`'));
  }
  assert.doesNotMatch(out.symbols[0].params[0].doc.markdown, /1\.0\.1/);
  assert.doesNotMatch(out.symbols[0].cli.flags[0].doc.summary, /1\.0\.1/);
  assert.doesNotMatch(out.symbols[0].cli.flags[0].doc.markdown, /1\.0\.1/);
});

test('releaseVersionFromRef extracts bare semver from release tags and ignores branches or SHAs', () => {
  assert.equal(releaseVersionFromRef('v1.5.0'), '1.5.0');
  assert.equal(releaseVersionFromRef('v1.4.2-rc.1'), '1.4.2-rc.1');
  assert.equal(releaseVersionFromRef('main'), null);
  assert.equal(releaseVersionFromRef('9526fd88f8b9df7b26bcf543ae943cc16eb2ce7d'), null);
  assert.equal(releaseVersionFromRef(null), null);
});

test('sanitizeOmegaShard stamps published release version from lock/tag metadata and never labels unpublished releases', () => {
  const baseShard = (id, name) => ({
    schemaVersion: 1,
    source: { id: 'omega', repo: 'future-agi/omega', commit: 'a'.repeat(40), publicSourceLinks: false, generator: { name: 'g', version: '1' } },
    package: { id, language: 'typescript', name, slug: name.replace(/^@future-agi\//, ''), project: 'typescript', group: 'Agent framework', version: '1.0.1', registry: { kind: 'npm', name, published: false }, status: 'unpublished' },
    modules: [],
    symbols: [],
  });
  const registry = {
    'typescript:omega-core': { published: true, latest: '1.5.0', versionPublished: true },
    'typescript:omega-agent-server': { published: false, versionPublished: false },
  };

  // Published package with matching release tag -> version 1.5.0 and versionOf() returns 1.5.0
  const published = sanitizeOmegaShard(baseShard('typescript:omega-core', '@future-agi/omega-core'), { registry, releaseVersion: '1.5.0' });
  assert.equal(published.package.version, '1.5.0');
  assert.deepEqual(published.package.registry, { kind: 'npm', name: '@future-agi/omega-core', published: true, latest: '1.5.0' });
  assert.equal(versionOf(published.package), '1.5.0');

  // Fallback to lock registry latest when releaseVersion is omitted
  const fallback = sanitizeOmegaShard(baseShard('typescript:omega-core', '@future-agi/omega-core'), { registry });
  assert.equal(fallback.package.version, '1.5.0');
  assert.equal(versionOf(fallback.package), '1.5.0');

  // Unreleased tag ahead of npm latest -> versionOf() refuses to stamp unpublished release label
  const ahead = sanitizeOmegaShard(baseShard('typescript:omega-core', '@future-agi/omega-core'), { registry, releaseVersion: '1.6.0' });
  assert.equal(ahead.package.version, '1.6.0');
  assert.equal(ahead.package.registry.latest, '1.5.0');
  assert.equal(versionOf(ahead.package), '');

  // Unpublished package stays unpublished with no install command or version label
  const unpub = sanitizeOmegaShard(baseShard('typescript:omega-agent-server', 'agent-server'), { registry, releaseVersion: '1.5.0' });
  assert.equal(unpub.package.registry.published, false);
  assert.equal(unpub.package.status, 'unpublished');
  assert.equal(unpub.package.install, undefined);
  assert.equal(versionOf(unpub.package), '');
});

test('sanitizeOmegaShard scrubs disallowed Claude OAuth CLI wording and stamps CLI release version', () => {
  const cliShard = {
    schemaVersion: 1,
    source: { id: 'omega', repo: 'future-agi/omega', commit: 'a'.repeat(40), publicSourceLinks: false, generator: { name: 'g', version: '1' } },
    package: { id: 'cli:omega', language: 'cli', name: 'omega', slug: 'omega', project: 'cli', group: 'Agent framework', version: '1.0.1', registry: { kind: 'npm', name: '@future-agi/omega' } },
    modules: [],
    symbols: [
      {
        id: 'cli:omega/login/login',
        doc: { markdown: 'Supports API keys across 33 cloud vendors (plus local `ollama` and `lmstudio`), Claude Pro/Max through your unmodified local Claude Code CLI (`--reuse` / `claude --oauth` -> `omega chat --backend claude-code`), direct OAuth / subscription sign-in for OpenAI, plus headless pairing (`--pair`).' },
        cli: { usage: ['omega login claude --oauth | omega login --reuse'], helpText: 'omega login claude --oauth | omega login --reuse' },
      },
      {
        id: 'cli:omega/setup/setup',
        doc: { markdown: '`omega login --reuse` or `omega login claude --oauth` connects your local Claude Code CLI.' },
      },
    ],
  };
  const out = sanitizeOmegaShard(cliShard, { releaseVersion: '1.5.0' });
  assert.equal(out.package.version, '1.5.0');
  const serialized = JSON.stringify(out);
  assert.doesNotMatch(serialized, /Claude Pro\/Max/i);
  assert.doesNotMatch(serialized, /omega login claude --oauth/i);
  assert.match(serialized, /omega login --reuse/);
});
