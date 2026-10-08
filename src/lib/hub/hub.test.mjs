import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAnsi, stripAnsi } from './ansi.mjs';
import { duration, lastLines, parseCast, timeline } from './cast.mjs';
import { addCommand, agentPrompt, badgeMarkdown, envLines, liveCommand, remixCommands } from './commands.mjs';
import { discussionUrl, GITHUB_CATEGORY_URL, likeInfo } from './likes.mjs';
import { makers } from './makers.mjs';
import { availableSorts, defaultSort, featuredEntries, filterEntries, isNew, kindCounts, rankBySearch, sortEntries, stats, topTags } from './sort.mjs';

const e = (id, over = {}) => ({ id, title: id.toUpperCase(), tagline: `about ${id}`, kind: 'app', tags: ['web'], added: '2026-10-01', difficulty: 'starter', author: { github: 'future-agi', kind: 'maintainer' }, models: { keyless: 'scripted', live: [] }, keys: [], featured: null, ...over });
const likes = { schema: 'omega-hub-likes/v1', entries: { a: { likes: 5, likes7d: 0, likes30d: 2, url: 'u/a' }, b: { likes: 3, likes7d: 3, likes30d: 3 }, c: { likes: 3, likes7d: 3, likes30d: 3 } } };
const list = [e('a', { added: '2026-09-01' }), e('b', { added: '2026-09-02' }), e('c', { added: '2026-09-03' })];

test('trending: 7-day likes, then total, then newest', () => {
  assert.deepEqual(sortEntries(list, 'trending', likes).map((x) => x.id), ['c', 'b', 'a']);
});
test('most liked: total, then newest', () => assert.deepEqual(sortEntries(list, 'liked', likes).map((x) => x.id), ['a', 'c', 'b']));
test('new and A-Z; likes sorts fall back to new without data', () => {
  assert.deepEqual(sortEntries(list, 'new').map((x) => x.id), ['c', 'b', 'a']);
  assert.deepEqual(sortEntries(list, 'trending', null).map((x) => x.id), ['c', 'b', 'a']);
  assert.deepEqual(sortEntries(list, 'az').map((x) => x.id), ['a', 'b', 'c']);
});
test('without likes only New and A-Z exist and New is the default', () => {
  assert.deepEqual(availableSorts(null).map((s) => s.id), ['new', 'az']);
  assert.equal(defaultSort(null), 'new');
  assert.equal(defaultSort(likes), 'trending');
});
test('no likes record means no number', () => {
  assert.equal(likeInfo(null, 'a'), null);
  assert.equal(likeInfo({ schema: 'omega-hub-likes/v1', unavailable: 'x' }, 'a'), null);
  assert.equal(discussionUrl(null, 'a'), GITHUB_CATEGORY_URL);
  assert.equal(discussionUrl(likes, 'a'), 'u/a');
});
test('filter by query, kind, tag, difficulty; every word must match', () => {
  const entries = [e('cafe-chat', { tags: ['web', 'chat'] }), e('saga', { kind: 'workflow', tags: ['saga'], difficulty: 'advanced' })];
  assert.deepEqual(filterEntries(entries, { q: 'chat' }).map((x) => x.id), ['cafe-chat']);
  assert.deepEqual(filterEntries(entries, { kind: 'workflow' }).map((x) => x.id), ['saga']);
  assert.deepEqual(filterEntries(entries, { tags: ['web', 'chat'] }).map((x) => x.id), ['cafe-chat']);
  assert.deepEqual(filterEntries(entries, { difficulty: 'advanced' }).map((x) => x.id), ['saga']);
  assert.deepEqual(filterEntries(entries, { q: 'chat saga' }), []);
  assert.deepEqual(rankBySearch([e('x', { tagline: 'chat' }), e('chat')], 'chat').map((x) => x.id), ['chat', 'x']);
});
test('counts, tags, stats, new, featured', () => {
  const entries = [e('a', { tags: ['x', 'y'] }), e('b', { kind: 'skill', tags: ['x'], author: { github: 'ann', kind: 'community' }, featured: { week: '2026-09-28', why: 'w' } })];
  assert.deepEqual(kindCounts(entries), { app: 1, skill: 1 });
  assert.deepEqual(topTags(entries, 1), [{ tag: 'x', count: 2 }]);
  assert.deepEqual(stats(entries), { entries: 2, keyless: 2, makers: 2 });
  assert.equal(isNew(e('a', { added: '2026-10-01' }), Date.parse('2026-10-08T00:00:00Z')), true);
  assert.equal(isNew(e('a', { added: '2026-08-01' }), Date.parse('2026-10-08T00:00:00Z')), false);
  assert.deepEqual(featuredEntries(entries).map((x) => x.id), ['b']);
});
test('makers: community by 30-day likes, maintainers grouped last', () => {
  const entries = [e('a'), e('b', { author: { github: 'ann', kind: 'community' } }), e('c', { author: { github: 'bo', kind: 'community' } })];
  const out = makers(entries, { schema: 'omega-hub-likes/v1', entries: { b: { likes: 1, likes30d: 1 }, c: { likes: 4, likes30d: 4 } } });
  assert.deepEqual(out.community.map((m) => m.github), ['bo', 'ann']);
  assert.deepEqual(out.maintainers.map((m) => m.github), ['future-agi']);
  assert.equal(makers(entries).community[0].github, 'ann');
});
test('ansi', () => {
  assert.deepEqual(parseAnsi('a\x1b[1;32mb\x1b[0mc'), [{ text: 'a' }, { text: 'b', bold: true, fg: 'green' }, { text: 'c' }]);
  assert.equal(stripAnsi('\x1b[31mred\x1b[0m'), 'red');
});
test('cast parse, last lines, timeline', () => {
  const { events } = parseCast('{"version":2,"width":80,"height":5}\n[0.1,"o","one\\r\\ntwo\\r\\n"]\n[0.3,"o","three\\r\\n"]\n[0.4,"i","x"]');
  assert.equal(events.length, 2);
  assert.equal(duration(events), 0.3);
  assert.deepEqual(lastLines(events.map((x) => x[2]).join(''), 2), ['two', 'three']);
  const frames = timeline(events);
  assert.ok(frames[1].at > frames[0].at && frames[frames.length - 1].at >= 2.5);
  assert.throws(() => parseCast('{"version":1}'));
});
test('commands', () => {
  assert.equal(addCommand('x-y-z'), 'omega hub add x-y-z');
  assert.equal(liveCommand('x-y-z', 'openai:gpt-4o-mini'), 'omega hub run x-y-z --live openai:gpt-4o-mini');
  assert.deepEqual(remixCommands('abc'), ['omega hub new my-abc --from abc', 'omega hub check my-abc --record']);
  assert.match(badgeMarkdown('abc'), /docs\.futureagi\.com\/hub\/abc\)$/);
  assert.equal(envLines([{ name: 'A_KEY', for: 'live' }, { name: 'B_KEY', for: 'service' }]), 'A_KEY=\nB_KEY=');
  assert.match(agentPrompt(e('abc', { models: { keyless: 'scripted', live: [{ model: 'm:x', keys: ['K1'] }] } })), /K1/);
});
