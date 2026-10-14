import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { main } from './fetch-registry.mjs';
import { cutText, entryDoc, imageType } from './lib/snapshot.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/registry-export.json', import.meta.url));
const fixture = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
const temp = async (name) => path.join(await mkdtemp(path.join(tmpdir(), 'hub-fetch-')), name);
const run = async (argv, env = {}) => {
  const lines = [];
  const code = await main(argv, { env, log: (line) => lines.push(line), error: (line) => lines.push(line) });
  return { code, out: lines.join('\n') };
};
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** A loopback registry that serves the fixture through the public read endpoints of SPEC §9.2. */
async function registryServer(snapshot = fixture(), { avatar = PNG } = {}) {
  const requests = [];
  const exported = { ...snapshot };
  delete exported.details; delete exported.$comment;
  const server = createServer((req, res) => {
    requests.push(req.url);
    const send = (status, body, type = 'application/json') => { res.writeHead(status, { 'content-type': type }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
    const url = new URL(req.url, 'http://x');
    const at = url.pathname.replace(/^\/omega-hub\/v1/, '');
    if (at === '/export') return send(200, exported);
    if (at === '/publishers/acme-labs/avatar') return send(200, avatar, 'image/png');
    const match = /^\/entries\/([^/]+)\/([^/]+)\/versions(?:\/([^/]+)(\/cast|\/files\/(.+))?)?$/.exec(at);
    const detail = match && snapshot.details[`${match[1]}/${match[2]}`];
    if (!detail) return send(404, { error: { code: 'OMEGA_HUB_NOT_FOUND' } });
    if (!match[3]) return send(200, detail.versions);
    if (match[4] === '/cast') return detail.cast ? send(200, detail.cast, 'text/plain') : send(404, {});
    if (match[5]) { const text = detail.files[decodeURIComponent(match[5])]; return text === undefined ? send(404, {}) : send(200, text, 'text/plain'); }
    return send(200, detail.version);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  exported.publishers = exported.publishers.map((p) => (p.handle === 'acme-labs' ? { ...p, avatarUrl: `http://127.0.0.1:${server.address().port}/omega-hub/v1/publishers/acme-labs/avatar` } : p));
  return { base: `http://127.0.0.1:${server.address().port}/omega-hub/v1`, requests, close: () => new Promise((resolve) => server.close(resolve)) };
}

test('--from-file writes the registry, one file per entry and nothing else, with no network', async () => {
  const out = await temp('data');
  const { code, out: said } = await run(['--from-file', FIXTURE, '--out', out]);
  assert.equal(code, 0, said);
  const registry = readJson(path.join(out, 'registry.json'));
  assert.equal(registry.schema, 'omega-hub-registry/v1');
  assert.equal(registry.details, undefined);
  assert.ok(registry.publishers.every((p) => p.avatar === null && !('avatarUrl' in p)));
  for (const ref of ['acme-labs/csv-answers', 'future-agi/first-agent', 'sam-dev/notes-tools']) {
    const doc = readJson(path.join(out, 'entries', `${ref}.json`));
    assert.equal(doc.schema, 'omega-hub-docs-entry/v1');
    assert.ok(doc.readme.length > 0 && doc.files.every((f) => typeof f.content === 'string'), ref);
  }
  assert.ok(!existsSync(path.join(out, 'avatars')));
});

test('a second write replaces the directory whole: an entry gone from the registry is gone from the data', async () => {
  const out = await temp('data');
  await run(['--from-file', FIXTURE, '--out', out]);
  const smaller = fixture();
  smaller.entries = smaller.entries.filter((e) => e.ref !== 'sam-dev/notes-tools');
  const file = await temp('smaller.json');
  await writeFile(file, JSON.stringify(smaller));
  assert.equal((await run(['--from-file', file, '--out', out])).code, 0);
  assert.ok(!existsSync(path.join(out, 'entries', 'sam-dev', 'notes-tools.json')));
  assert.equal(readJson(path.join(out, 'registry.json')).entries.length, 2);
});

test('a broken snapshot fails --from-file and leaves the existing data alone', async () => {
  const out = await temp('data');
  await run(['--from-file', FIXTURE, '--out', out]);
  const bad = await temp('bad.json');
  await writeFile(bad, JSON.stringify({ schema: 'omega-hub-catalog/v1' }));
  const { code, out: said } = await run(['--from-file', bad, '--out', out]);
  assert.equal(code, 1);
  assert.match(said, /not a registry export/);
  assert.equal(readJson(path.join(out, 'registry.json')).entries.length, 3);
});

test('with no registry configured, or none answering, the data is kept and the build is not failed', async () => {
  const out = await temp('data');
  await run(['--from-file', FIXTURE, '--out', out]);
  let result = await run(['--out', out], { OMEGA_HUB_REGISTRY: '' });
  assert.equal(result.code, 0);
  assert.match(result.out, /OMEGA_HUB_REGISTRY is not set; keeping what is there\. .* holds 3 entries/);
  result = await run(['--out', out, '--registry', 'http://127.0.0.1:9/omega-hub/v1']);
  assert.equal(result.code, 0);
  assert.match(result.out, /could not be read .*keeping what is there/);
  assert.equal(readJson(path.join(out, 'registry.json')).entries.length, 3);
  const empty = await temp('none');
  result = await run(['--out', empty], {});
  assert.equal(result.code, 0);
  assert.match(result.out, /not connected/);
});

test('fetching a registry over loopback writes the same pages as the saved snapshot, plus the avatar', async () => {
  const server = await registryServer();
  try {
    const out = await temp('data');
    const saved = await temp('saved.json');
    const { code, out: said } = await run(['--out', out, '--save', saved], { OMEGA_HUB_REGISTRY: server.base });
    assert.equal(code, 0, said);
    assert.match(said, /wrote 3 entries, 3 publishers, 1 avatars/);
    assert.ok(server.requests.includes('/omega-hub/v1/entries/future-agi/first-agent/versions/1.0.0/files/main.mjs'));
    assert.ok(server.requests.includes('/omega-hub/v1/entries/sam-dev/notes-tools/versions/0.2.0'));
    assert.ok(!server.requests.some((url) => url.includes('/bundle')), 'the docs build never downloads bundles (they would count as installs)');
    assert.deepEqual(readFileSync(path.join(out, 'avatars', 'acme-labs.png')), PNG);
    assert.equal(readJson(path.join(out, 'registry.json')).publishers.find((p) => p.handle === 'acme-labs').avatar, 'png');
    const viaFile = await temp('data2');
    assert.equal((await run(['--from-file', saved, '--out', viaFile])).code, 0);
    for (const ref of ['acme-labs/csv-answers', 'future-agi/first-agent', 'sam-dev/notes-tools']) {
      assert.deepEqual(readJson(path.join(viaFile, 'entries', `${ref}.json`)), readJson(path.join(out, 'entries', `${ref}.json`)));
      assert.deepEqual(readJson(path.join(out, 'entries', `${ref}.json`)), readJson(path.join(viaFile, 'entries', `${ref}.json`)));
    }
    const fromFixture = await temp('data3');
    await run(['--from-file', FIXTURE, '--out', fromFixture]);
    assert.deepEqual(readJson(path.join(out, 'entries', 'future-agi', 'first-agent.json')), readJson(path.join(fromFixture, 'entries', 'future-agi', 'first-agent.json')));
  } finally { await server.close(); }
});

test('an avatar that is not a PNG or JPEG is not written', async () => {
  const server = await registryServer(fixture(), { avatar: Buffer.from('<svg onload="x()"/>') });
  try {
    const out = await temp('data');
    assert.equal((await run(['--out', out], { OMEGA_HUB_REGISTRY: server.base })).code, 0);
    assert.ok(!existsSync(path.join(out, 'avatars')));
    assert.equal(readJson(path.join(out, 'registry.json')).publishers.find((p) => p.handle === 'acme-labs').avatar, null);
  } finally { await server.close(); }
});

test('a failed entry read aborts the fetch and keeps the old data', async () => {
  const snapshot = fixture();
  delete snapshot.details['sam-dev/notes-tools'];
  const server = await registryServer(snapshot);
  try {
    const out = await temp('data');
    await run(['--from-file', FIXTURE, '--out', out]);
    const before = await readFile(path.join(out, 'registry.json'), 'utf8');
    const { code, out: said } = await run(['--out', out], { OMEGA_HUB_REGISTRY: server.base });
    assert.equal(code, 0);
    assert.match(said, /HTTP 404.*keeping what is there/);
    assert.equal(await readFile(path.join(out, 'registry.json'), 'utf8'), before);
  } finally { await server.close(); }
});

test('--check exits 1 only when the registry is newer and differs', async () => {
  const server = await registryServer();
  try {
    const out = await temp('data');
    assert.equal((await run(['--check', '--out', out], { OMEGA_HUB_REGISTRY: server.base })).code, 1, 'no data is older than any registry');
    await run(['--from-file', FIXTURE, '--out', out]);
    assert.equal((await run(['--check', '--out', out], { OMEGA_HUB_REGISTRY: server.base })).code, 0);
    const local = path.join(out, 'registry.json');
    const doc = readJson(local);
    await writeFile(local, JSON.stringify({ ...doc, generatedAt: '2026-10-13T00:00:00Z' }));
    assert.equal((await run(['--check', '--out', out], { OMEGA_HUB_REGISTRY: server.base })).code, 0, 'an older timestamp with the same content is up to date');
    await writeFile(local, JSON.stringify({ ...doc, generatedAt: '2026-10-13T00:00:00Z', entries: doc.entries.map((e) => ({ ...e, likes: e.likes + 1 })) }));
    const stale = await run(['--check', '--out', out], { OMEGA_HUB_REGISTRY: server.base });
    assert.equal(stale.code, 1);
    assert.match(stale.out, /older than the registry/);
    assert.equal((await run(['--check', '--out', out], {})).code, 0, 'no registry configured: nothing to compare');
  } finally { await server.close(); }
});

test('snapshot helpers: text cut at a character boundary, image types by magic bytes, an entry with no details', () => {
  assert.deepEqual(cutText('ab', 8), { text: 'ab', truncated: false });
  const cut = cutText('a€€', 3);
  assert.equal(cut.text, 'a');
  assert.equal(cut.truncated, true);
  assert.equal(imageType(PNG), 'png');
  assert.equal(imageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(imageType(Buffer.from('GIF89a')), null);
  const doc = entryDoc({ ref: 'a/bb', latest: { version: '1.0.0' }, versions: [{ version: '1.0.0', publishedAt: 'x', yanked: 'why' }] }, undefined);
  assert.deepEqual(doc.versions, [{ version: '1.0.0', status: 'yanked', publishedAt: 'x', notes: null, yankedReason: 'why', digest: null, rulesVersion: null }]);
  assert.equal(doc.readme, '');
  assert.deepEqual(doc.files, []);
});

test('unknown arguments are a usage error', async () => {
  assert.equal((await run(['--nope'])).code, 2);
  assert.equal((await run(['--out'])).code, 2);
});
