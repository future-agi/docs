import assert from 'node:assert/strict';
import test from 'node:test';
import { browse, facets, isNewThisWeek, picksOf, searchScore, sortEntries, sortPublishers, trendingScore } from './rank.mjs';
import { loadRegistry } from './registry.mjs';
import { fixtureDataDir } from './test-fixture.mjs';

const e = (name, over = {}) => ({
  ref: `p/${name}`, publisher: 'p', name, title: name.toUpperCase(), tagline: `about ${name}`, kind: 'agent', tags: [], tier: 'community',
  vendors: [], noKeyNeeded: false, likes: 0, likes7d: 0, installs30d: 0, installs7d: 0, ranked: true,
  firstPublishedAt: '2026-10-01', latest: { approvedAt: '2026-10-01T00:00:00Z' }, ...over
});
// a: most installed; b: trending (likes weigh 3); c: newest and most liked; u: unranked and best on every count.
const list = [
  e('aaa', { installs30d: 900, installs7d: 10, likes: 2, likes7d: 0, firstPublishedAt: '2026-09-01' }),
  e('bbb', { installs30d: 100, installs7d: 5, likes: 8, likes7d: 4, firstPublishedAt: '2026-09-15' }),
  e('ccc', { installs30d: 50, installs7d: 1, likes: 30, likes7d: 1, firstPublishedAt: '2026-10-10' }),
  e('uuu', { installs30d: 9999, installs7d: 999, likes: 999, likes7d: 999, firstPublishedAt: '2026-10-13', ranked: false, tags: ['notes'] })
];
const ids = (rows) => rows.map((row) => row.name);

test('trending = installs in 7 days + 3 x likes in 7 days, with the weights from the rules', () => {
  assert.equal(trendingScore(list[1]), 5 + 3 * 4);
  assert.equal(trendingScore(list[1], { installs7d: 1, likes7d: 0 }), 5);
  assert.deepEqual(ids(sortEntries(list, 'trending')), ['bbb', 'aaa', 'ccc']);
  assert.deepEqual(ids(sortEntries(list, 'trending', { installs7d: 1, likes7d: 0 })), ['aaa', 'bbb', 'ccc']);
});

test('new, most liked and most installed order as SPEC 7.3 says; an unranked entry is absent from all four', () => {
  assert.deepEqual(ids(sortEntries(list, 'new')), ['ccc', 'bbb', 'aaa']);
  assert.deepEqual(ids(sortEntries(list, 'likes')), ['ccc', 'bbb', 'aaa']);
  assert.deepEqual(ids(sortEntries(list, 'installs')), ['aaa', 'bbb', 'ccc']);
  for (const sort of ['trending', 'new', 'likes', 'installs']) assert.ok(!ids(browse(list, { sort })).includes('uuu'), sort);
});

test('ties go to the newest approval', () => {
  const tied = [e('old', { latest: { approvedAt: '2026-10-01T00:00:00Z' } }), e('neu', { latest: { approvedAt: '2026-10-05T00:00:00Z' } })];
  assert.deepEqual(ids(sortEntries(tied, 'likes')), ['neu', 'old']);
  assert.deepEqual(ids(sortEntries(tied, 'trending')), ['neu', 'old']);
});

test('a search lists unranked matches after every ranked match', () => {
  const rows = [...list, e('nnn', { tags: ['notes'], likes: 1 })];
  assert.deepEqual(ids(browse(rows, { q: 'notes', sort: 'likes' })), ['nnn', 'uuu']);
  assert.deepEqual(ids(browse(rows, { q: 'uuu' })), ['uuu']);
  assert.deepEqual(ids(browse(rows, {})), ['bbb', 'aaa', 'ccc', 'nnn']);
});

test('filters: kind, tier, vendor, tags, no key needed, new this week; every query word must match', () => {
  const rows = [e('one', { kind: 'mcp', tier: 'official', vendors: ['openai'], tags: ['x', 'y'], noKeyNeeded: true, firstPublishedAt: '2026-10-12' }), e('two')];
  assert.deepEqual(ids(browse(rows, { kind: 'mcp' })), ['one']);
  assert.deepEqual(ids(browse(rows, { tier: 'official' })), ['one']);
  assert.deepEqual(ids(browse(rows, { vendor: 'openai' })), ['one']);
  assert.deepEqual(ids(browse(rows, { tags: ['x', 'y'] })), ['one']);
  assert.deepEqual(ids(browse(rows, { noKey: true })), ['one']);
  assert.deepEqual(ids(browse(rows, { fresh: true }, { generatedAt: '2026-10-14T09:00:00Z' })), ['one']);
  assert.equal(searchScore(rows[0], 'one openai'), 4);
  assert.equal(searchScore(rows[0], 'one nothing'), 0);
});

test('new this week is measured from the export, not the build clock', () => {
  assert.equal(isNewThisWeek({ firstPublishedAt: '2026-10-08' }, '2026-10-14T09:00:00Z'), true);
  assert.equal(isNewThisWeek({ firstPublishedAt: '2026-10-07' }, '2026-10-14T09:00:00Z'), false);
  assert.equal(isNewThisWeek({ firstPublishedAt: '2026-10-08' }, null), false);
});

test('facets count ranked entries only; picks are ranked, newest week first, at most 6', () => {
  const f = facets(list);
  assert.deepEqual(f.kinds, [{ value: 'agent', count: 3 }]);
  assert.deepEqual(f.tags, []);
  const picked = Array.from({ length: 8 }, (_, i) => e(`pk${i}`, { pick: { week: `2026-10-0${i % 2 ? 5 : 1}`, why: 'w' } }));
  picked.push(e('pku', { ranked: false, pick: { week: '2026-10-12', why: 'w' } }));
  const picks = picksOf(picked);
  assert.equal(picks.length, 6);
  assert.ok(picks.every((p) => p.ranked) && picks[0].pick.week === '2026-10-05');
});

test('publishers sort by installs over 30 days, then entries, then handle', () => {
  const rows = [{ handle: 'b', installs30d: 5, entryCount: 1 }, { handle: 'a', installs30d: 5, entryCount: 1 }, { handle: 'c', installs30d: 50, entryCount: 0 }];
  assert.deepEqual(sortPublishers(rows).map((p) => p.handle), ['c', 'a', 'b']);
});

test('the fixture: its unranked entry is in no sort, and appears for a search', async () => {
  const { registry } = loadRegistry(await fixtureDataDir(), { warn: () => {} });
  const weights = registry.rules.trending.weights;
  for (const sort of ['trending', 'new', 'likes', 'installs']) {
    assert.deepEqual(sortEntries(registry.entries, sort, weights).map((x) => x.ref).sort(), ['acme-labs/csv-answers', 'future-agi/first-agent'], sort);
  }
  assert.deepEqual(sortEntries(registry.entries, 'trending', weights).map((x) => x.ref), ['acme-labs/csv-answers', 'future-agi/first-agent']);
  assert.deepEqual(sortEntries(registry.entries, 'new', weights).map((x) => x.ref), ['future-agi/first-agent', 'acme-labs/csv-answers']);
  assert.deepEqual(browse(registry.entries, { q: 'notes' }, { weights }).map((x) => x.ref), ['sam-dev/notes-tools']);
});
