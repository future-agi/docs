/**
 * Tests for the site notes on the Hub guide (lib/site-notes.mjs): the three sentences about a "staged
 * rollout" and "early access" are rewritten by the sync, and the checked-in page is what the sync writes.
 *
 *   node --test scripts/omega/lib/        (or: npm run test:omega)
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { newStats } from './convert.mjs';
import { applySiteNotes } from './site-notes.mjs';

const SLUG = 'how-to/tools/use-the-omega-hub';
const PAGE = new URL('../../../src/pages/docs/omega/how-to/tools/use-the-omega-hub.mdx', import.meta.url);

// The Omega source's wording (docs/public-docs/how-to/tools/use-the-omega-hub.md), as the converter hands it over.
const SOURCE = [
  "While the Hub is in its staged rollout, [sign in first](#if-something-goes-wrong). Your token goes only to the registry you chose.",
  "| `The Omega Hub at ... is not open to everyone yet` | The Hub is in its staged rollout and the request carried no Hub token | Create a token in the app's Hub settings, run `omega hub login --registry <url> --token-stdin`, then run the command again |",
  "| `... has not admitted your organisation yet` | Your token's organisation is not in the Hub's current rollout stage | Ask your Future AGI contact for early access |"
].join('\n');

test('the Hub guide notes drop the staged-rollout and early-access wording and keep the CLI messages', () => {
  const stats = newStats();
  const out = applySiteNotes(SLUG, SOURCE, stats);
  assert.deepEqual(stats.siteNotes, { applied: [SLUG, SLUG, SLUG], missing: [] });
  assert.doesNotMatch(out, /staged rollout|early access|rollout stage/i);
  assert.ok(out.includes('`The Omega Hub at ... is not open to everyone yet`'));
  assert.ok(out.includes('`... has not admitted your organisation yet`'));
  assert.ok(out.includes('[sign in first](#if-something-goes-wrong). Your token goes only to the registry you chose.'));
  assert.ok(out.includes("Create a token in the app's Hub settings (Coming soon in Future AGI), run `omega hub login"));
});

test('a Hub guide whose source changed fails loudly: each note reports the missing text', () => {
  const stats = newStats();
  applySiteNotes(SLUG, 'The Omega page was rewritten.', stats);
  assert.deepEqual(stats.siteNotes, { applied: [], missing: [SLUG, SLUG, SLUG] });
});

test('the notes touch only the Hub guide', () => {
  const stats = newStats();
  assert.equal(applySiteNotes('how-to/tools/other', SOURCE, stats), SOURCE);
  assert.deepEqual(stats.siteNotes, { applied: [], missing: [] });
});

test('the checked-in Hub guide is the sync output: every note already applied, none of the old wording left', () => {
  const page = readFileSync(PAGE, 'utf8');
  assert.doesNotMatch(page, /staged rollout|early access|rollout stage/i);
  const stats = newStats();
  assert.equal(applySiteNotes(SLUG, page, stats), page, 'applying the notes again changes nothing');
  assert.equal(stats.siteNotes.applied.length, 0);
  assert.equal(stats.siteNotes.missing.length, 3, 'the old text is gone, so a second run finds no anchor: the page was already rewritten');
  assert.ok(page.includes('Until the Hub is open to everyone, it answers only the organisations it has admitted, signed in with a Hub token, so [sign in first](#if-something-goes-wrong).'));
  assert.ok(page.includes('| Ask your Future AGI contact to have it admitted |'));
});
