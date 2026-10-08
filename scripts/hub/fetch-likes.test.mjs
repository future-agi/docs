import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildLikes, run } from './fetch-likes.mjs';
import fixture from './fixtures/discussions-page.json' with { type: 'json' };

const now = Date.parse('2026-10-08T00:00:00Z');
const node = (number, id, reactions, category = 'Hub') => ({ number, url: `https://github.com/future-agi/omega/discussions/${number}`, body: `x\n<!-- omega-hub:id=${id} -->`, category: { name: category }, comments: { totalCount: 2 }, reactions: { nodes: reactions } });
const r = (login, createdAt) => ({ login, createdAt, user: { login } });

test('counts distinct reactors, excludes the author, windows 7 and 30 days', () => {
  const likes = buildLikes({
    now,
    authors: { 'cafe-chat-page': 'future-agi' },
    discussions: [node(7, 'cafe-chat-page', [r('ann', '2026-10-07T00:00:00Z'), r('ann', '2026-10-06T00:00:00Z'), r('bo', '2026-09-20T00:00:00Z'), r('cy', '2026-07-01T00:00:00Z'), r('future-agi', '2026-10-07T00:00:00Z')].map((x) => ({ createdAt: x.createdAt, user: x.user })))]
  });
  assert.deepEqual(likes.entries['cafe-chat-page'], { discussion: 7, url: 'https://github.com/future-agi/omega/discussions/7', likes: 3, likes7d: 1, likes30d: 2, comments: 2 });
});

test('ignores other categories, unknown ids and bodies without a marker', () => {
  const likes = buildLikes({ now, authors: { 'a-b-c': 'x' }, discussions: [node(1, 'a-b-c', [], 'Q&A'), node(2, 'zzz-unknown', []), { number: 3, body: 'plain', category: { name: 'Hub' } }] });
  assert.deepEqual(likes.entries, {});
});

async function setup() {
  const dir = await mkdtemp(path.join(tmpdir(), 'likes-'));
  const catalogPath = path.join(dir, 'catalog.json');
  await writeFile(catalogPath, JSON.stringify({ entries: [{ id: 'cafe-chat-page', author: { github: 'future-agi' } }] }));
  return { catalogPath, out: path.join(dir, 'likes.json') };
}

test('no token writes "unavailable" and no numbers', async () => {
  const files = await setup();
  assert.equal(await run({ token: '', ...files }), null);
  assert.deepEqual(JSON.parse(await readFile(files.out, 'utf8')), { schema: 'omega-hub-likes/v1', unavailable: 'no GITHUB_TOKEN' });
});

const cats = { data: { repository: { discussionCategories: { nodes: [{ id: 'CAT1', name: 'Hub' }] } } } };
const ok = (data) => ({ ok: true, status: 200, json: async () => data });

test('asks only for the Hub category and follows discussion pages', async () => {
  const files = await setup();
  const pages = [
    { data: { repository: { discussions: { pageInfo: { hasNextPage: true, endCursor: 'c1' }, nodes: [] } } } },
    { data: { repository: { discussions: { pageInfo: { hasNextPage: false }, nodes: [node(9, 'cafe-chat-page', [{ createdAt: '2026-10-07T00:00:00Z', user: { login: 'ann' } }])] } } } }
  ];
  const sent = [];
  let n = 0;
  const fetchImpl = async (_url, init) => { const body = JSON.parse(init.body); sent.push(body); return ok(/discussionCategories\(/.test(body.query) && !body.variables.categoryId ? cats : pages[n++]); };
  const likes = await run({ token: 't', fetchImpl, now, ...files });
  assert.equal(n, 2);
  assert.equal(likes.entries['cafe-chat-page'].likes, 1);
  assert.ok(sent.slice(1).every((body) => body.variables.categoryId === 'CAT1'));
});

test('more than 100 thumbs-up are read by cursor, not capped', async () => {
  const files = await setup();
  const first = { ...node(4, 'cafe-chat-page', Array.from({ length: 100 }, (_, i) => ({ createdAt: '2026-10-07T00:00:00Z', user: { login: `u${i}` } }))), id: 'D4' };
  first.reactions.pageInfo = { hasNextPage: true, endCursor: 'r1' };
  const rest = { data: { node: { reactions: { totalCount: 130, pageInfo: { hasNextPage: false }, nodes: Array.from({ length: 30 }, (_, i) => ({ createdAt: '2026-10-07T00:00:00Z', user: { login: `v${i}` } })) } } } };
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    if (body.variables.id) return ok(rest);
    if (!body.variables.categoryId) return ok(cats);
    return ok({ data: { repository: { discussions: { pageInfo: { hasNextPage: false }, nodes: [first] } } } });
  };
  const likes = await run({ token: 't', fetchImpl, now, ...files });
  assert.equal(likes.entries['cafe-chat-page'].likes, 130);
});

test('a missing Hub category becomes "unavailable"', async () => {
  const files = await setup();
  await run({ token: 't', fetchImpl: async () => ok({ data: { repository: { discussionCategories: { nodes: [] } } } }), ...files });
  assert.match(JSON.parse(await readFile(files.out, 'utf8')).unavailable, /category was not found/);
});

test('an HTTP failure or GraphQL error becomes "unavailable", never a thrown build error', async () => {
  const files = await setup();
  await run({ token: 't', fetchImpl: async () => ({ ok: false, status: 403 }), ...files });
  assert.match(JSON.parse(await readFile(files.out, 'utf8')).unavailable, /403/);
  await run({ token: 't', fetchImpl: async () => ({ ok: true, json: async () => ({ errors: [{ message: 'Resource not accessible' }] }) }), ...files });
  assert.match(JSON.parse(await readFile(files.out, 'utf8')).unavailable, /not accessible/);
});

test('the documented response shape builds a likes record', () => {
  const likes = buildLikes({ now, authors: { 'cafe-chat-page': 'future-agi' }, discussions: fixture.data.repository.discussions.nodes });
  assert.equal(likes.entries['cafe-chat-page'].likes, 2);
  assert.equal(likes.entries['cafe-chat-page'].likes7d, 1);
  assert.match(likes.fetchedAt, /^2026-10-08/);
});
