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

test('"needs no key at all" is the CLI meaning: no live model and no service key', async () => {
  const { runsKeyless } = await import('./sort.mjs');
  assert.equal(runsKeyless(e('a')), true);
  assert.equal(runsKeyless(e('b', { models: { keyless: 'scripted', live: [{ model: 'm', keys: ['K'] }] } })), false);
  assert.equal(runsKeyless(e('c', { keys: [{ name: 'S', for: 'service' }] })), false);
});
test('search finds model ids and key names', () => {
  const x = e('x', { models: { keyless: 'scripted', live: [{ model: 'vertex:gemini-3.5-flash', keys: ['OMEGA_VERTEX_CREDS'] }] } });
  assert.equal(filterEntries([x, e('y')], { q: 'gemini' }).length, 1);
  assert.equal(filterEntries([x, e('y')], { q: 'vertex' }).length, 1);
});
test('timeline splits one big event into steady lines', () => {
  const frames = timeline([[0.7, 'o', 'a\nb\nc\nd\n']]);
  assert.equal(frames.length, 4);
  assert.ok(frames.every((f, i) => i === 0 || f.at > frames[i - 1].at));
  assert.equal(frames.map((f) => f.text).join(''), 'a\nb\nc\nd\n');
});
test('the commands run from a built checkout: omega is defined first', async () => {
  const { PREREQUISITES, describeRequires, installFollowUp } = await import('./commands.mjs');
  assert.ok(PREREQUISITES.some((line) => /^omega\(\) \{ node ".*packages\/cli\/dist\/index\.js"/.test(line)));
  assert.deepEqual(describeRequires({ node: '>=22.13', playwright: true }).map((r) => r.text), ['Node 22.13 or later', 'Playwright Chromium']);
  assert.match(installFollowUp({ id: 'p', install: { mcp: { name: 'notes' } } }).commands[0], /omega mcp get notes/);
  assert.equal(installFollowUp({ id: 'p', install: null }), null);
});
test('README rendering: entities decoded once, unsafe URLs removed', async () => {
  const { renderMarkdown, safeUrl } = await import('./render.mjs');
  const html = await renderMarkdown('[a](javascript:alert(1)) [b](https://x.y) ![i](data:image/png;base64,AA)\n\n```bash\necho "<handle>" && x\n```\n');
  assert.doesNotMatch(html, /javascript:|data:image/);
  assert.match(html, /href="https:\/\/x\.y"/);
  assert.doesNotMatch(html, /&amp;#x3C;|&#x26;#x3C;/);
  assert.equal(safeUrl(' JaVa\nscript:alert(1)'), false);
  assert.equal(safeUrl('/hub/x'), true);
});
