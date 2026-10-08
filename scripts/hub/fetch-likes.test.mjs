import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildLikes, run } from './fetch-likes.mjs';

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

test('follows pagination', async () => {
  const files = await setup();
  const pages = [
    { data: { repository: { discussions: { pageInfo: { hasNextPage: true, endCursor: 'c1' }, nodes: [] } } } },
    { data: { repository: { discussions: { pageInfo: { hasNextPage: false }, nodes: [node(9, 'cafe-chat-page', [{ createdAt: '2026-10-07T00:00:00Z', user: { login: 'ann' } }])] } } } }
  ];
  let calls = 0;
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => pages[calls++] });
  const likes = await run({ token: 't', fetchImpl, now, ...files });
  assert.equal(calls, 2);
  assert.equal(likes.entries['cafe-chat-page'].likes, 1);
});

test('an HTTP failure or GraphQL error becomes "unavailable", never a thrown build error', async () => {
  const files = await setup();
  await run({ token: 't', fetchImpl: async () => ({ ok: false, status: 403 }), ...files });
  assert.match(JSON.parse(await readFile(files.out, 'utf8')).unavailable, /403/);
  await run({ token: 't', fetchImpl: async () => ({ ok: true, json: async () => ({ errors: [{ message: 'Resource not accessible' }] }) }), ...files });
  assert.match(JSON.parse(await readFile(files.out, 'utf8')).unavailable, /not accessible/);
});
