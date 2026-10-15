/**
 * Tests for the pages this site does not publish (lib/excluded.mjs).
 *
 *   node --test scripts/omega/lib/        (or: npm run test:omega)
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { EXCLUDED, applyExclusions, excludedLinks, isExcluded } from './excluded.mjs';

test('every excluded page names its reason, its Omega source and at least one edit', () => {
  for (const entry of EXCLUDED) {
    assert.ok(isExcluded(entry.slug));
    assert.match(entry.href, /^\/docs\/omega\//);
    assert.match(entry.source, /^docs\//);
    assert.ok(entry.reason.length > 20);
    for (const edit of entry.edits) assert.ok(edit.replace.includes(entry.href), `${edit.slug}: an edit removes a link to ${entry.href}`);
  }
  assert.equal(isExcluded('get-started/quickstart'), false);
});

test('the internal use-case tracker is not published, and the links to it go', () => {
  assert.ok(isExcluded('get-started/use-cases'));
  const stats = {};
  const index = 'Intro.\n\n<CardGroup cols={2}>\n\n<Card title={"Why Omega"} href={"/docs/omega/get-started/why-omega"} />\n\n' +
    '<Card title={"What you can build"} href={"/docs/omega/get-started/use-cases"} />\n\n</CardGroup>\n';
  const out = applyExclusions('index', index, stats);
  assert.equal(excludedLinks(out).length, 0);
  assert.match(out, /Why Omega/);
  assert.deepEqual(stats.exclusions, { applied: ['index'], missing: [] });
});

test('an edit whose text is gone is reported, not skipped silently', () => {
  const stats = {};
  const out = applyExclusions('tutorials/index', 'The Omega page was rewritten.\n', stats);
  assert.equal(out, 'The Omega page was rewritten.\n');
  assert.deepEqual(stats.exclusions.missing, ['tutorials/index (for get-started/use-cases)']);
});

test('excludedLinks finds a link, a card href and a deep link, but not a longer slug', () => {
  assert.deepEqual(excludedLinks('See [x](/docs/omega/get-started/use-cases).'), ['/docs/omega/get-started/use-cases']);
  assert.deepEqual(excludedLinks('<Card href={"/docs/omega/get-started/use-cases"} />'), ['/docs/omega/get-started/use-cases']);
  assert.deepEqual(excludedLinks('[x](/docs/omega/get-started/use-cases#coding)'), ['/docs/omega/get-started/use-cases']);
  assert.deepEqual(excludedLinks('[x](/docs/omega/get-started/use-cases-2)'), []);
});
