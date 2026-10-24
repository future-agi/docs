/**
 * Tests for the pages this site does not publish (lib/excluded.mjs).
 *
 *   node --test scripts/omega/lib/        (or: npm run test:omega)
 *
 * The live list is empty, so the mechanism is tested on a fixture entry passed in explicitly.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { EXCLUDED, applyExclusions, excludedLinks, excludedSlugs, isExcluded } from './excluded.mjs';

const FIXTURE = [
  {
    slug: 'get-started/tracker',
    href: '/docs/omega/get-started/tracker',
    source: 'docs/public-docs/get-started/tracker.md',
    reason: 'A fixture: an internal tracker page that this site would not publish.',
    edits: [
      { slug: 'index', replace: '<Card title={"Tracker"} href={"/docs/omega/get-started/tracker"} />\n\n', with: '' },
      { slug: 'tutorials/index', replace: 'See [the tracker](/docs/omega/get-started/tracker).\n\n', with: '' }
    ]
  }
];

test('every live entry names its reason, its Omega source and at least one edit that removes a link to it', () => {
  for (const entry of EXCLUDED) {
    assert.ok(isExcluded(entry.slug));
    assert.match(entry.href, /^\/docs\/omega\//);
    assert.match(entry.source, /^docs\//);
    assert.ok(entry.reason.length > 20);
    assert.ok(entry.edits.length > 0);
    for (const edit of entry.edits) assert.ok(edit.replace.includes(entry.href), `${edit.slug}: an edit removes a link to ${entry.href}`);
  }
});

test('the use-case page is published again: it is reader documentation on the release line', () => {
  assert.equal(isExcluded('get-started/use-cases'), false);
  assert.equal(excludedSlugs().size, 0);
  assert.deepEqual(excludedLinks('See [x](/docs/omega/get-started/use-cases).'), []);
  const stats = {};
  assert.equal(applyExclusions('index', 'Unchanged.\n', stats), 'Unchanged.\n');
  assert.deepEqual(stats.exclusions, { applied: [], missing: [] });
});

test('an excluded page is not published, and the links to it go', () => {
  assert.ok(isExcluded('get-started/tracker', FIXTURE));
  assert.equal(isExcluded('get-started/quickstart', FIXTURE), false);
  assert.deepEqual([...excludedSlugs(FIXTURE)], ['get-started/tracker']);
  const stats = {};
  const index = 'Intro.\n\n<CardGroup cols={2}>\n\n<Card title={"Why Omega"} href={"/docs/omega/get-started/why-omega"} />\n\n' +
    '<Card title={"Tracker"} href={"/docs/omega/get-started/tracker"} />\n\n</CardGroup>\n';
  const out = applyExclusions('index', index, stats, FIXTURE);
  assert.equal(excludedLinks(out, FIXTURE).length, 0);
  assert.match(out, /Why Omega/);
  assert.deepEqual(stats.exclusions, { applied: ['index'], missing: [] });
});

test('an edit whose text is gone is reported, not skipped silently', () => {
  const stats = {};
  const out = applyExclusions('tutorials/index', 'The Omega page was rewritten.\n', stats, FIXTURE);
  assert.equal(out, 'The Omega page was rewritten.\n');
  assert.deepEqual(stats.exclusions.missing, ['tutorials/index (for get-started/tracker)']);
});

test('an edit whose text appears twice is reported, not applied to one of them', () => {
  const stats = {};
  const twice = 'See [the tracker](/docs/omega/get-started/tracker).\n\nSee [the tracker](/docs/omega/get-started/tracker).\n\n';
  assert.equal(applyExclusions('tutorials/index', twice, stats, FIXTURE), twice);
  assert.deepEqual(stats.exclusions.missing, ['tutorials/index (for get-started/tracker)']);
});

test('excludedLinks finds a link, a card href and a deep link, but not a longer slug', () => {
  assert.deepEqual(excludedLinks('See [x](/docs/omega/get-started/tracker).', FIXTURE), ['/docs/omega/get-started/tracker']);
  assert.deepEqual(excludedLinks('<Card href={"/docs/omega/get-started/tracker"} />', FIXTURE), ['/docs/omega/get-started/tracker']);
  assert.deepEqual(excludedLinks('[x](/docs/omega/get-started/tracker#coding)', FIXTURE), ['/docs/omega/get-started/tracker']);
  assert.deepEqual(excludedLinks('[x](/docs/omega/get-started/tracker-2)', FIXTURE), []);
});
