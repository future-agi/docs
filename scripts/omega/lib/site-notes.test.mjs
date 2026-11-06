import assert from 'node:assert/strict';
import test from 'node:test';
import { applySiteNotes } from './site-notes.mjs';

const newStats = () => ({ siteNotes: { applied: [], missing: [] } });
const siteText = 'The whole site, the Omega pages and the Future AGI platform pages together, is available to coding agents as ' +
  '[/llms.txt](/llms.txt) (an index of every page) and [/llms-full.txt](/llms-full.txt) (the full text).';

test('index note replaces the current Omega Markdown claim with the whole-site endpoints', () => {
  const stats = newStats();
  const suffix = ' [Use these docs from a coding agent](/docs/omega/get-started/coding-agents) sets up coding agents.';
  const text = '## For coding agents\n\nEvery page is served as Markdown, with `llms.txt`.' + suffix;
  assert.equal(applySiteNotes('index', text, stats), '## For coding agents\n\n' + siteText + suffix);
  assert.deepEqual(stats.siteNotes, { applied: ['index'], missing: [] });
});

test('a missing index anchor is recorded rather than silently publishing a stale claim', () => {
  for (const text of ['The source wording changed.', 'Every page is also served as Markdown, with `llms.txt`.']) {
    const stats = newStats();
    assert.equal(applySiteNotes('index', text, stats), text);
    assert.deepEqual(stats.siteNotes, { applied: [], missing: ['index'] });
  }
});

test('coding-agents keeps its existing note and source-builder distinction', () => {
  const stats = newStats();
  const text = 'Intro.\n\n## What an agent can read\n\nThe source files.';
  const out = applySiteNotes('get-started/coding-agents', text, stats);
  assert.ok(out.includes(siteText));
  assert.ok(out.includes('The files below are the ones the Omega site builder writes in your own checkout.'));
  assert.ok(out.endsWith('## What an agent can read\n\nThe source files.'));
  assert.deepEqual(stats.siteNotes, { applied: ['get-started/coding-agents'], missing: [] });
});

test('site notes leave unrelated pages unchanged', () => {
  const stats = newStats();
  const text = 'Every page is served as Markdown, with `llms.txt`.';
  assert.equal(applySiteNotes('other', text, stats), text);
  assert.deepEqual(stats.siteNotes, { applied: [], missing: [] });
});
