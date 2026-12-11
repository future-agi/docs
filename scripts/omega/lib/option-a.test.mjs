import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { compareOutput } from './output.mjs';
import { applySiteNotes } from './site-notes.mjs';

const policy = JSON.parse(readFileSync(new URL('../../../src/data/omega-site-policy.json', import.meta.url), 'utf8'));
const stats = () => ({ siteNotes: { applied: [], missing: [] } });

test('sync retains all five site-owned guides when upstream stops generating them', async () => {
  assert.deepEqual(policy.siteOwnedPages, ['components/dynamic-context', 'components/omega-agents-context', 'components/studio', 'components/studio-presets-and-datasets', 'memory/context-lifecycle']);
  const root = await mkdtemp(path.join(os.tmpdir(), 'omega-keep-test-'));
  try {
    for (const slug of [...policy.siteOwnedPages, 'integrations/python']) {
      const file = path.join(root, 'repo/src/pages/docs/omega', slug + '.mdx');
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, '# Example\n');
    }
    const diff = await compareOutput(path.join(root, 'stage'), path.join(root, 'repo'), [{ path: 'src/pages/docs/omega', directory: true }], 'omega.lock.json');
    assert.deepEqual(diff.removed, ['src/pages/docs/omega/integrations/python.mdx']);
  } finally { await rm(root, { recursive: true, force: true }); }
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
