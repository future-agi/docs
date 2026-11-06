import assert from 'node:assert/strict';
import test from 'node:test';
import { applySiteNotes } from './site-notes.mjs';

const newStats = () => ({ siteNotes: { applied: [], missing: [] } });
const siteText = 'The whole site, the Omega pages and the Future AGI platform pages together, is available to coding agents as ' +
  '[/llms.txt](/llms.txt) (an index of every page) and [/llms-full.txt](/llms-full.txt) (the full text).';

for (const [version, anchor] of [
  ['current', 'Every page is served as Markdown, with `llms.txt`.'],
  ['pinned', 'Every page is also served as Markdown, with `llms.txt`.']
]) {
  test(`index note replaces the ${version} Omega Markdown claim with the whole-site endpoints`, () => {
    const stats = newStats();
    const suffix = ' [Use these docs from a coding agent](/docs/omega/get-started/coding-agents) sets up coding agents.';
    const text = '## For coding agents\n\n' + anchor + suffix;
    assert.equal(applySiteNotes('index', text, stats), '## For coding agents\n\n' + siteText + suffix);
    assert.deepEqual(stats.siteNotes, { applied: ['index'], missing: [] });
  });
}

test('a missing index anchor is recorded rather than silently publishing a stale claim', () => {
  for (const text of ['The source wording changed.', 'Every page is now served as Markdown, with `llms.txt`.', 'Every page is served as HTML, with `llms.txt`.']) {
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

import { sitePolicy } from './site-policy.mjs';

test('Hub capture normalization, disclosure and final troubleshooting row are explicit', () => {
  const input = ['## Check that it works', '', '```text', '$ omega hub add cafe-chat-page',
    'It imports @future-agi/omega-core. Run from your checkout.', '```', '', '## Limits', '',
    '- The CLI and shipped libraries are available on npm, but these checkout-backed Hub entries use workspace imports.', '',
    '| `It imports @future-agi/omega-core, which ... cannot resolve` | Missing packages | Use the checkout |'].join('\n');
  const options = { workspaceDirs: new Map([['@omega/core', 'packages/core']]) };
  const out = applySiteNotes('how-to/tools/use-the-omega-hub', input, newStats(), options);
  assert.ok(out.includes(sitePolicy.texts['spot3.served-notice'] + '\n\n```text'));
  assert.match(out, /It imports packages\/core/);
  assert.doesNotMatch(out, /@omega\/|It imports @future-agi/);
  assert.ok(out.includes(sitePolicy.texts['spot3.row211']));
  assert.ok(out.includes(sitePolicy.texts['spot3.hub-npm-limit'].replace('../../get-started/installation.md', '/docs/omega/get-started/installation')));
  assert.equal(applySiteNotes('how-to/tools/use-the-omega-hub', out, newStats(), options), out);
});

import { restoreHubCapture } from './hub-site.mjs';

test('a shortened pinned Hub excerpt is restored from the actual pinned capture', () => {
  const short = '```text\n$ omega hub add cafe-chat-page\nNext: run it\n```';
  const original = '```text\n$ omega hub add cafe-chat-page\nIt imports @omega/core.\nNext: run it\n```';
  assert.equal(restoreHubCapture('Before\n' + short + '\nAfter', original), 'Before\n' + original + '\nAfter');
  assert.throws(() => restoreHubCapture(short, ''), /must be unique/);
});

test('Hub current prepublication limit is replaced without inventing a new capture', () => {
  const input = ['```text', '$ omega hub add cafe-chat-page', 'It imports @omega/core.', '```', '',
    '- The CLI and shipped libraries are not on npm in this release (**Coming soon**), but these checkout-backed Hub entries use workspace imports.', '',
    sitePolicy.texts['spot3.row211']].join('\n');
  const stats = newStats();
  const out = applySiteNotes('how-to/tools/use-the-omega-hub', input, stats, { workspaceDirs: new Map([['@omega/core', 'packages/core']]) });
  assert.deepEqual(stats.siteNotes.missing, []);
  assert.ok(out.includes(sitePolicy.texts['spot3.hub-npm-limit'].replace('../../get-started/installation.md', '/docs/omega/get-started/installation')));
});
