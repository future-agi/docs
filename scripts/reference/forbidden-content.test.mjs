import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { forbiddenReferenceContent } from './lib/checks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = path.join(ROOT, 'src/data/reference');

test('deny-list rejects ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK, BETA_HEADER, ToS gray area, and Claude Code identity fixtures', () => {
  const fixtures = [
    {
      name: 'ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK symbol',
      shard: {
        package: { id: 'typescript:omega-core', summary: 'Core' },
        modules: [],
        symbols: [{ id: 'typescript:omega-core/index/ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK', name: 'ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK', slug: 'ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK', type: { text: '"You are Claude Code, Anthropic\'s official CLI for Claude."' } }],
      },
    },
    {
      name: 'ANTHROPIC_OAUTH_BETA_HEADER symbol',
      shard: {
        package: { id: 'typescript:omega-core', summary: 'Core' },
        modules: [],
        symbols: [{ id: 'typescript:omega-core/index/ANTHROPIC_OAUTH_BETA_HEADER', name: 'ANTHROPIC_OAUTH_BETA_HEADER', slug: 'ANTHROPIC_OAUTH_BETA_HEADER', type: { text: '"oauth-2025-04-20"' } }],
      },
    },
    {
      name: 'ToS gray area doc wording',
      shard: {
        package: { id: 'typescript:omega-core', summary: 'Core' },
        modules: [],
        symbols: [{ id: 'typescript:omega-core/index/Foo', name: 'Foo', slug: 'Foo', doc: { summary: 'A documented ToS gray area.', markdown: 'A documented ToS gray area.' } }],
      },
    },
    {
      name: 'impersonation doc wording',
      shard: {
        package: { id: 'typescript:omega-core', summary: 'Core' },
        modules: [],
        symbols: [{ id: 'typescript:omega-core/index/Bar', name: 'Bar', slug: 'Bar', doc: { summary: 'It impersonates the first-party CLI.', markdown: 'It impersonates the first-party CLI.' } }],
      },
    },
  ];

  for (const fx of fixtures) {
    const hits = forbiddenReferenceContent(fx.shard, fx.name);
    assert.ok(hits.length > 0, `Expected deny-list to reject ${fx.name}`);
  }
});

test('all committed reference shards pass the forbidden-content deny-list and pinned Omega release export/version contract', () => {
  const omegaIdx = JSON.parse(fs.readFileSync(path.join(DATA, 'omega-index.json'), 'utf8'));
  const omegaLock = JSON.parse(fs.readFileSync(path.join(ROOT, 'omega.lock.json'), 'utf8'));
  const refLock = JSON.parse(fs.readFileSync(path.join(ROOT, 'reference.lock.json'), 'utf8'));
  const expectedVersion = String(refLock.sources?.omega?.ref ?? '').replace(/^v/, '');
  assert.match(expectedVersion, /^\d+\.\d+\.\d+/, 'reference.lock.json sources.omega.ref must be a semver release tag');
  assert.equal(omegaIdx.commit, omegaLock.commit, 'omega-index.json must match omega.lock.json commit');
  assert.equal(refLock.sources.omega.commit, omegaLock.commit, 'reference.lock.json sources.omega.commit must match omega.lock.json commit');

  const sdk = JSON.parse(fs.readFileSync(path.join(DATA, 'typescript/omega-sdk.json'), 'utf8'));
  assert.equal(sdk.package.version, expectedVersion);
  assert.equal(sdk.package.registry.latest, expectedVersion);
  assert.equal(sdk.package.registry.published, true);
  assert.equal(sdk.package.install, 'npm install @future-agi/omega-sdk');
  const sdkImports = new Set(sdk.modules.map((m) => m.importPath));
  assert.ok(sdkImports.has('@future-agi/omega-sdk'), 'sdk documents root export');
  assert.ok(sdkImports.has('@future-agi/omega-sdk/react'), 'sdk documents ./react subpath');
  assert.ok(sdkImports.has('@future-agi/omega-sdk/langgraph'), 'sdk documents ./langgraph subpath');
  assert.ok(!sdkImports.has('@future-agi/omega-sdk/client'), 'sdk does not document phantom ./client subpath');
  assert.ok(!sdkImports.has('@future-agi/omega-sdk/approval-callback'), 'sdk does not document phantom ./approval-callback subpath');
  assert.doesNotMatch(sdk.package.readme?.markdown ?? '', /@future-agi\/omega-sdk[^\n]*belong to third parties/i);

  const core = JSON.parse(fs.readFileSync(path.join(DATA, 'typescript/omega-core.json'), 'utf8'));
  assert.equal(core.package.version, expectedVersion);
  assert.equal(core.package.registry.latest, expectedVersion);
  assert.equal(core.package.registry.published, true);
  assert.equal(core.package.install, 'npm install @future-agi/omega-core');
  assert.equal(forbiddenReferenceContent(core, 'omega-core.json').length, 0);
  assert.equal(forbiddenReferenceContent(sdk, 'omega-sdk.json').length, 0);

  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.json') && !['platform-index.json', 'omega-index.json', 'usages.json'].includes(e.name)) {
        const sh = JSON.parse(fs.readFileSync(full, 'utf8'));
        const hits = forbiddenReferenceContent(sh, path.relative(DATA, full));
        assert.deepEqual(hits, [], `${path.relative(DATA, full)} failed deny-list`);
      }
    }
  };
  walk(DATA);
});
