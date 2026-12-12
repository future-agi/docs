import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fetchAll, run } from './fetch-contributors.mjs';

const person = (login, contributions, type = 'User') => ({ login, contributions, type });
const answer = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

async function setup(config) {
  const dir = await mkdtemp(path.join(tmpdir(), 'cm-'));
  const configPath = path.join(dir, 'config.json');
  if (config) await writeFile(configPath, JSON.stringify(config));
  return { out: path.join(dir, 'out.json'), configPath };
}

test('private repository: no request, an unavailable file', async () => {
  const paths = await setup({ public: false });
  let calls = 0;
  const result = await run({ ...paths, token: 't', env: {}, fetchImpl: async () => { calls += 1; return answer([]); } });
  assert.equal(result, null);
  assert.equal(calls, 0);
  assert.match(JSON.parse(await readFile(paths.out, 'utf8')).unavailable, /not public/);
});

test('public but no token: unavailable, never a made-up list', async () => {
  const paths = await setup({ public: true });
  assert.equal(await run({ ...paths, token: '', env: {}, fetchImpl: async () => { throw new Error('no'); } }), null);
  assert.equal(JSON.parse(await readFile(paths.out, 'utf8')).unavailable, 'no GITHUB_TOKEN');
});

test('public with a token: bots out, ranked, counted from the answer', async () => {
  const paths = await setup({ public: true });
  const body = await run({ ...paths, token: 't', env: {}, now: Date.parse('2026-10-11T00:00:00Z'), fetchImpl: async () => answer([person('a', 2), person('ci[bot]', 90, 'Bot'), person('b', 5)]) });
  assert.deepEqual(body.people.map((p) => p.login), ['b', 'a']);
  assert.equal(body.fetchedAt, '2026-10-11T00:00:00.000Z');
});

test('env override opens the fetch even when the config is private', async () => {
  const paths = await setup({ public: false });
  const body = await run({ ...paths, token: 't', env: { PUBLIC_HUB_DISCUSSIONS: 'on' }, fetchImpl: async () => answer([person('a', 1)]) });
  assert.equal(body.people.length, 1);
});

test('a GitHub error becomes unavailable, exit stays clean', async () => {
  const paths = await setup({ public: true });
  assert.equal(await run({ ...paths, token: 't', env: {}, fetchImpl: async () => answer({}, false, 403) }), null);
  assert.match(JSON.parse(await readFile(paths.out, 'utf8')).unavailable, /403/);
});

test('paging follows full pages until a short one', async () => {
  const pages = [Array.from({ length: 100 }, (_, i) => person(`u${i}`, 1)), [person('last', 1)]];
  let n = 0;
  const all = await fetchAll({ token: 't', repo: 'a/b', fetchImpl: async () => answer(pages[n++]) });
  assert.equal(all.length, 101);
  assert.equal(n, 2);
});
