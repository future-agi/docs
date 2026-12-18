import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { compareOutput } from './output.mjs';
import { applySiteNotes } from './site-notes.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const OMEGA_PAGES_DIR = path.join(REPO_ROOT, 'src/pages/docs/omega');
const policy = JSON.parse(readFileSync(new URL('../../../src/data/omega-site-policy.json', import.meta.url), 'utf8'));
const stats = () => ({ siteNotes: { applied: [], missing: [] } });

const CORE_SITE_OWNED = [
  'components/dynamic-context',
  'components/omega-agents-context',
  'components/studio',
  'components/studio-presets-and-datasets',
  'memory/context-lifecycle'
];

function walkMdx(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMdx(full, out);
    else if (entry.name.endsWith('.mdx')) out.push(full);
  }
  return out;
}

test('sync retains all registered site-owned pages and flags unsourced non-site-owned pages', async () => {
  assert.ok(Array.isArray(policy.siteOwnedPages) && policy.siteOwnedPages.length >= CORE_SITE_OWNED.length);
  assert.equal(new Set(policy.siteOwnedPages).size, policy.siteOwnedPages.length, 'siteOwnedPages must not contain duplicates');
  for (const coreSlug of CORE_SITE_OWNED) {
    assert.ok(policy.siteOwnedPages.includes(coreSlug), `core site-owned guide ${coreSlug} must stay registered`);
  }
  for (const slug of policy.siteOwnedPages) {
    const onDisk = path.join(OMEGA_PAGES_DIR, slug + '.mdx');
    assert.ok(existsSync(onDisk), `registered site-owned page must exist on disk: ${slug}`);
  }
  const root = await mkdtemp(path.join(os.tmpdir(), 'omega-keep-test-'));
  try {
    for (const slug of [...policy.siteOwnedPages, 'integrations/python', 'guides/unsourced-hand-edit']) {
      const file = path.join(root, 'repo/src/pages/docs/omega', slug + '.mdx');
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, '# Example\n');
    }
    const diff = await compareOutput(
      path.join(root, 'stage'),
      path.join(root, 'repo'),
      [{ path: 'src/pages/docs/omega', directory: true }],
      'omega.lock.json'
    );
    assert.deepEqual(diff.removed, [
      'src/pages/docs/omega/guides/unsourced-hand-edit.mdx',
      'src/pages/docs/omega/integrations/python.mdx'
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('every non-site-owned Omega page carries generated upstream source provenance', () => {
  const siteOwnedSet = new Set(policy.siteOwnedPages);
  const unsourced = [];
  for (const file of walkMdx(OMEGA_PAGES_DIR)) {
    const slug = path.relative(OMEGA_PAGES_DIR, file).replace(/\\/g, '/').replace(/\.mdx$/, '');
    if (siteOwnedSet.has(slug)) continue;
    const raw = readFileSync(file, 'utf8');
    const fm = /^---\n([\s\S]*?)\n---/.exec(raw)?.[1] ?? '';
    if (!/^sourceRepo:\s+"future-agi\/omega"/m.test(fm) || !/^sourcePath:\s+"[^"]+"/m.test(fm)) {
      unsourced.push(slug);
    }
  }
  assert.deepEqual(unsourced, [], `non-site-owned Omega pages without upstream provenance: ${unsourced.join(', ')}`);
});

test('site notes append the exact hosted and Python redirect landing notices once', () => {
  for (const [slug, heading, body] of [
    ['deploy/index', policy.texts['hosted-client-heading'], policy.texts['hosted-client-body']],
    ['integrations/index', 'Python', policy.texts['python-notice']]
  ]) {
    const out = applySiteNotes(slug, 'Intro.', stats());
    assert.ok(out.includes(`## ${heading}\n\n${body}`));
    assert.equal(applySiteNotes(slug, out, stats()), out);
  }
});

test('all twelve retired routes use the existing site redirect mechanism', async () => {
  const source = readFileSync(new URL('../../../src/lib/redirects.ts', import.meta.url), 'utf8');
  assert.match(source, /import .*omegaRedirects.*from '.\/omega-redirects.mjs'/);
  assert.match(source, /\.\.\.omegaRedirects/);
  const { omegaRedirects: redirectMap } = await import('../../../src/lib/omega-redirects.mjs');
  assert.equal(Object.keys(policy.redirects).length, 12);
  for (const [slug, target] of Object.entries(policy.redirects)) assert.equal(redirectMap['/docs/omega/' + slug], target);
});
