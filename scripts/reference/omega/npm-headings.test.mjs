import test from 'node:test';
import assert from 'node:assert/strict';
import { npmHeadingAliases } from './npm-headings.mjs';
import { mapShardText, collectExtracted, planOmega, applyPlan, diffPlan } from './step.mjs';
import { docHtml, withHeadingIds } from '../../../src/lib/reference/docs.mjs';
import { heldOmegaNames } from '../../tools/served-npm-names-check.mjs';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('published and unpublished README headings retain old fragment destinations', () => {
  const before = '# `@omega/core`\n\n## @omega/managed-client\n\n## @omega/managed-client\n\n## Install';
  const after = JSON.parse(mapShardText(JSON.stringify({ markdown: before }))).markdown;
  const aliases = npmHeadingAliases(before, after);
  assert.deepEqual(aliases, { omegacore: 'future-agiomega-core', 'omegamanaged-client': 'managed-client', 'omegamanaged-client-1': 'managed-client-1' });
  const html = withHeadingIds(docHtml(after, {}, 2), aliases);
  for (const old of Object.keys(aliases)) assert.ok(html.includes(`id="${old}"`));
  assert.equal(heldOmegaNames(html).length, 0);
  assert.equal(heldOmegaNames(JSON.stringify(aliases)).length, 0);
  assert.deepEqual(npmHeadingAliases(after, after), {});
});

test('compatibility anchors never duplicate canonical IDs or inject arbitrary markup', () => {
  const html = withHeadingIds('<h2>Install</h2><h2>Install</h2>', { install: 'install-1', legacy: 'install', bad: 'missing', '\"><script>': 'install' });
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['legacy', 'install', 'install-1']);
  assert.ok(!html.includes('<script>'));
  assert.throws(() => npmHeadingAliases('# @omega/managed-client\n\n# omegamanaged-client', '# managed-client\n\n# omegamanaged-client'), /reassign an existing README fragment/);
});

test('the actual reference ingest records and preserves heading aliases in its index', () => {
  const dir = mkdtempSync(join(tmpdir(), 'reference-npm-headings-'));
  const extractedDir = join(dir, 'input');
  const dataDir = join(dir, 'data');
  mkdirSync(join(extractedDir, 'typescript'), { recursive: true });
  mkdirSync(dataDir);
  const shard = { schemaVersion: 1, source: { repo: 'future-agi/omega', commit: 'a'.repeat(40) }, package: { id: 'typescript:omega-core', language: 'typescript', name: '@omega/core', slug: 'omega-core', readme: { markdown: '# @omega/core' } }, modules: [], symbols: [] };
  writeFileSync(join(extractedDir, 'typescript/omega-core.json'), JSON.stringify(shard));
  const extracted = collectExtracted(extractedDir);
  const info = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
  const plan = planOmega({ dataDir, extracted, info });
  applyPlan(dataDir, plan, diffPlan(dataDir, plan));
  const index = JSON.parse(readFileSync(join(dataDir, 'omega-index.json'), 'utf8'));
  assert.deepEqual(index.packages[0].headingAliases, { omegacore: 'future-agiomega-core' });
  // Reapplying presentation to already-mapped shards must not drop old links.
  const again = planOmega({ dataDir, extracted: collectExtracted(dataDir), info });
  assert.deepEqual(JSON.parse(again.next.get('omega-index.json')).packages[0].headingAliases, index.packages[0].headingAliases);
});
