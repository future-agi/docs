import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { appEntryUrl, avatarHref, entryPagePlan, loadRegistry, parseRef, publisherIndex } from './registry.mjs';
import { LEGACY_IDS, legacyRedirects } from './legacy.mjs';
import { fixtureDataDir } from './test-fixture.mjs';

const quiet = { warn: () => {} };

test('the registry fixture produces 3 entry pages, a tombstone page and a redirect page', async () => {
  const hub = loadRegistry(await fixtureDataDir(), quiet);
  assert.equal(hub.connected, true);
  const plan = entryPagePlan(hub.registry);
  assert.deepEqual(plan.filter((p) => p.kind === 'entry').map((p) => p.ref), ['acme-labs/csv-answers', 'future-agi/first-agent', 'sam-dev/notes-tools']);
  assert.deepEqual(plan.filter((p) => p.kind === 'tombstone').map((p) => [p.ref, p.tombstone.category]), [['someone/thing', 'security issue']]);
  assert.deepEqual(plan.filter((p) => p.kind === 'redirect').map((p) => [p.ref, p.to]), [['acme-labs/old-csv', '/hub/acme-labs/csv-answers']]);
});

test('each entry page has its README, files with text, versions and cast', async () => {
  const hub = loadRegistry(await fixtureDataDir(), quiet);
  const detail = hub.detail('future-agi/first-agent');
  assert.match(detail.readme, /^# Your first agent in one file/);
  assert.ok(detail.files.some((file) => file.path === 'main.mjs' && file.content.includes('runAgent')));
  assert.equal(detail.versions[0].version, '1.0.0');
  assert.match(detail.cast, /"version":2/);
  assert.equal(hub.detail('acme-labs/csv-answers').versions.find((v) => v.version === '1.0.0').status, 'yanked');
  assert.equal(hub.detail('nobody/nothing'), null);
  assert.equal(hub.detail('../../etc'), null);
});

test('a redirect never shadows a live entry or a tombstone', () => {
  const registry = {
    entries: [{ ref: 'aa/bbb', publisher: 'aa', name: 'bbb', latest: {} }],
    tombstones: [{ ref: 'aa/bbb', category: 'x' }, { ref: 'aa/ccc', category: 'x' }, { ref: 'not a ref', category: 'x' }],
    redirects: [{ from: 'aa/bbb', to: 'aa/ddd' }, { from: 'aa/ccc', to: 'aa/bbb' }, { from: 'aa/eee', to: 'aa/bbb' }, { from: 'aa/fff', to: 'http://elsewhere' }]
  };
  assert.deepEqual(entryPagePlan(registry).map((p) => `${p.kind}:${p.ref}`), ['entry:aa/bbb', 'tombstone:aa/ccc', 'redirect:aa/eee']);
});

test('no data, or data of another schema, means "not connected" and never throws', async () => {
  const empty = await mkdtemp(path.join(tmpdir(), 'hub-empty-'));
  assert.equal(loadRegistry(empty, quiet).connected, false);
  assert.deepEqual(entryPagePlan(null), []);
  const other = await mkdtemp(path.join(tmpdir(), 'hub-other-'));
  await writeFile(path.join(other, 'registry.json'), JSON.stringify({ schema: 'omega-hub-catalog/v1', entries: [] }));
  const loaded = loadRegistry(other, quiet);
  assert.equal(loaded.connected, false);
  assert.match(loaded.reason, /omega-hub-catalog\/v1/);
  const broken = await mkdtemp(path.join(tmpdir(), 'hub-broken-'));
  await mkdir(broken, { recursive: true });
  await writeFile(path.join(broken, 'registry.json'), '{');
  assert.equal(loadRegistry(broken, quiet).connected, false);
});

test('entries whose reference is not publisher/name are skipped, not built', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'hub-refs-'));
  const entry = (ref, publisher, name) => ({ ref, publisher, name, latest: { version: '1.0.0' } });
  await writeFile(path.join(dir, 'registry.json'), JSON.stringify({ schema: 'omega-hub-registry/v1', entries: [entry('ok/thing', 'ok', 'thing'), entry('../x/y', '..', 'y'), entry('a/b c', 'a', 'b c'), entry('a/mismatch', 'b', 'mismatch')] }));
  assert.deepEqual(loadRegistry(dir, quiet).registry.entries.map((e) => e.ref), ['ok/thing']);
});

test('references, app links and avatars', () => {
  assert.deepEqual(parseRef('future-agi/first-agent@1.0.0'), { publisher: 'future-agi', name: 'first-agent', version: '1.0.0', ref: 'future-agi/first-agent' });
  assert.equal(parseRef('first-agent'), null);
  assert.equal(parseRef('a/b@1.0'), null);
  assert.equal(appEntryUrl({ app: 'https://app.futureagi.com/dashboard/hub/' }, 'a/bb'), 'https://app.futureagi.com/dashboard/hub/a/bb');
  assert.equal(appEntryUrl({ app: 'javascript:alert(1)' }, 'a/bb'), null);
  assert.equal(avatarHref({ handle: 'acme', avatar: 'png' }), '/hub/publishers/acme/avatar.png');
  assert.equal(avatarHref({ handle: 'acme', avatar: null }), null);
  assert.equal(avatarHref({ handle: 'acme', avatarUrl: 'https://avatars.example/acme' }), null);
});

test('publishers carry their listed entries', async () => {
  const hub = loadRegistry(await fixtureDataDir(), quiet);
  const index = publisherIndex(hub.registry);
  assert.deepEqual([...index.keys()].sort(), ['acme-labs', 'future-agi', 'sam-dev']);
  assert.deepEqual(index.get('future-agi').entries.map((e) => e.ref), ['future-agi/first-agent']);
});

test('the 27 old /hub/<id> URLs redirect to future-agi/<id>, or to /hub when the registry lacks it', () => {
  assert.equal(LEGACY_IDS.length, 27);
  const map = Object.fromEntries(legacyRedirects(new Set(['future-agi/first-agent'])).map((r) => [r.id, r.to]));
  assert.equal(map['first-agent'], '/hub/future-agi/first-agent');
  assert.equal(map['notes-plugin'], '/hub');
  assert.ok(!LEGACY_IDS.some((id) => ['submit', 'publishers', 'makers'].includes(id)));
});
