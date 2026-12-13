import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { writeData } from '../../../scripts/hub/lib/snapshot.mjs';
import { assertProductionData, exportProblem, fixtureBuild, nonPublicHost, productionBuild, productionDataProblem, publicUrlProblem, registryUnset } from './production.mjs';
import { loadRegistry } from './registry.mjs';
import { fixtureDataDir, readFixture } from './test-fixture.mjs';

const PUBLIC = { registry: 'https://hub.futureagi.com/omega-hub/v1', app: 'https://app.futureagi.com/dashboard/hub' };
const quiet = { warn: () => {} };
/** A data directory as a live production read writes it: the fixture's entries, public addresses, no marker. */
async function liveDataDir(patch = {}, source = { kind: 'registry', url: PUBLIC.registry }) {
  const dir = await fixtureDataDir();
  const snapshot = { ...(await readFixture()), ...PUBLIC, ...patch };
  delete snapshot.fixture;
  if ('fixture' in patch) snapshot.fixture = patch.fixture;
  const out = path.join(path.dirname(dir), 'live');
  await writeData(snapshot, out, { source });
  return out;
}

test('the production and fixture flags read 1, true, yes or on; anything else is off', () => {
  for (const value of ['1', 'true', 'TRUE', 'yes', 'on', ' 1 ']) {
    assert.equal(productionBuild({ OMEGA_HUB_PRODUCTION: value }), true, value);
    assert.equal(fixtureBuild({ OMEGA_HUB_FIXTURE: value }), true, value);
  }
  for (const value of [undefined, '', '0', 'false', 'off', 'no', 'production']) {
    assert.equal(productionBuild({ OMEGA_HUB_PRODUCTION: value }), false, String(value));
    assert.equal(fixtureBuild({ OMEGA_HUB_FIXTURE: value }), false, String(value));
  }
});

test('a public registry is https on a public host: loopback, private, reserved and single-label hosts are not', () => {
  for (const url of ['https://hub.futureagi.com/omega-hub/v1', 'https://app.futureagi.com/dashboard/hub', 'https://8.8.8.8/x', 'https://[2001:4860::8888]/x']) {
    assert.equal(publicUrlProblem(url), null, url);
  }
  const refused = {
    'http://hub.futureagi.com/omega-hub/v1': /not https/,
    'http://127.0.0.1:8740/omega-hub/v1': /not https/,
    'https://127.0.0.1:8740/omega-hub/v1': /loopback or private/,
    'https://127.1.2.3/x': /loopback or private/,
    'https://0.0.0.0/x': /loopback or private/,
    'https://10.0.0.8/x': /loopback or private/,
    'https://172.20.0.1/x': /loopback or private/,
    'https://192.168.1.10/x': /loopback or private/,
    'https://169.254.169.254/x': /loopback or private/,
    'https://100.64.0.1/x': /loopback or private/,
    'https://[::1]/x': /loopback or private/,
    'https://[::]/x': /loopback or private/,
    'https://[fd00::1]/x': /loopback or private/,
    'https://[fe80::1]/x': /loopback or private/,
    'https://[::ffff:127.0.0.1]/x': /loopback or private/,
    'https://localhost/x': /not a public host name/,
    'https://registry/x': /not a public host name/,
    'https://hub.localhost/x': /reserved name/,
    'https://registry.example.com/x': /reserved name/,
    'https://example.org/x': /reserved name/,
    'https://hub.internal/x': /reserved name/,
    'https://box.local/x': /reserved name/,
    'https://hub.test/x': /reserved name/,
    'https://user:secret@hub.futureagi.com/x': /carries credentials/,
    'hub.futureagi.com': /is not a URL/,
    '': /is not a URL/
  };
  for (const [url, why] of Object.entries(refused)) assert.match(String(publicUrlProblem(url)), why, url);
  assert.equal(nonPublicHost('hub.futureagi.com.'), null, 'a trailing dot is the same host');
});

test('an export is production data only when it is not the fixture and both its addresses are public', async () => {
  const fixture = await readFixture();
  assert.match(exportProblem(fixture), /test fixture/);
  assert.equal(exportProblem({ ...fixture, fixture: undefined, ...PUBLIC }), null);
  assert.match(exportProblem({ ...fixture, fixture: undefined }), /registry address .* reserved name/, 'example.com hosts');
  // The shape of the local integration demo snapshot (566a7644): a live read of a registry on this machine.
  assert.match(exportProblem({ ...PUBLIC, registry: 'http://127.0.0.1:8740/omega-hub/v1' }), /registry address .* not https/);
  assert.match(exportProblem({ ...PUBLIC, app: 'http://127.0.0.1:8742/dashboard/hub' }), /app address .* not https/);
  assert.match(exportProblem({ registry: PUBLIC.registry }), /app address .* is not a URL/);
});

test('loaded data passes the production gate only as a live read of a public registry', async () => {
  assert.equal(productionDataProblem(loadRegistry(await liveDataDir(), quiet)), null);
  assert.match(productionDataProblem(loadRegistry(path.join(await fixtureDataDir(), 'nothing'), quiet)), /no registry data/);
  assert.match(productionDataProblem(loadRegistry(await fixtureDataDir(), quiet)), /test fixture/);
  assert.match(productionDataProblem(loadRegistry(await liveDataDir({}, { kind: 'file' }), quiet)), /not read from a registry \(source: file\)/);
  assert.match(productionDataProblem(loadRegistry(await liveDataDir({}, { kind: 'registry', url: 'http://127.0.0.1:8740/omega-hub/v1' }), quiet)), /registry that is not public/);
  assert.match(productionDataProblem(loadRegistry(await liveDataDir({ app: 'http://127.0.0.1:8742/dashboard/hub' }), quiet)), /app address/);
  assert.match(productionDataProblem(loadRegistry(await liveDataDir({ fixture: true }), quiet)), /test fixture/);
});

test('assertProductionData throws only in a production build, and names the fix', async () => {
  const fixture = loadRegistry(await fixtureDataDir(), quiet);
  const none = loadRegistry(path.join(await fixtureDataDir(), 'nothing'), quiet);
  for (const env of [{}, { OMEGA_HUB_PRODUCTION: '' }, { OMEGA_HUB_PRODUCTION: '0' }]) {
    assert.equal(assertProductionData(fixture, env), fixture, 'a local build keeps the fixture (labelled as sample data)');
    assert.equal(assertProductionData(none, env), none, 'a local build keeps "not connected"');
  }
  for (const [loaded, env] of [[fixture, {}], [fixture, { OMEGA_HUB_REGISTRY: PUBLIC.registry }], [none, { OMEGA_HUB_REGISTRY: PUBLIC.registry }], [none, { OMEGA_HUB_REGISTRY: 'http://127.0.0.1:8740/omega-hub/v1' }]]) {
    assert.throws(() => assertProductionData(loaded, { OMEGA_HUB_PRODUCTION: '1', ...env }), /OMEGA_HUB_PRODUCTION is set and .*fetch-registry\.mjs --production/);
  }
  const live = loadRegistry(await liveDataDir(), quiet);
  assert.equal(assertProductionData(live, { OMEGA_HUB_PRODUCTION: '1' }), live);
  assert.equal(assertProductionData(live, { OMEGA_HUB_PRODUCTION: '1', OMEGA_HUB_REGISTRY: PUBLIC.registry }), live);
});

test('a production build with no registry configured and no data is the Coming-soon state, not a failure', async () => {
  const none = loadRegistry(path.join(await fixtureDataDir(), 'nothing'), quiet);
  assert.equal(none.connected, false);
  for (const env of [{ OMEGA_HUB_PRODUCTION: '1' }, { OMEGA_HUB_PRODUCTION: '1', OMEGA_HUB_REGISTRY: '' }, { OMEGA_HUB_PRODUCTION: 'true', OMEGA_HUB_REGISTRY: '   ' }]) {
    assert.equal(assertProductionData(none, env), none, JSON.stringify(env));
  }
  assert.equal(registryUnset({}), true); assert.equal(registryUnset({ OMEGA_HUB_REGISTRY: ' ' }), true); assert.equal(registryUnset({ OMEGA_HUB_REGISTRY: PUBLIC.registry }), false);
  // Nothing else is let through: the fixture, a saved file and a registry on this machine still stop the build.
  const fixture = loadRegistry(await fixtureDataDir(), quiet);
  assert.throws(() => assertProductionData(fixture, { OMEGA_HUB_PRODUCTION: '1', OMEGA_HUB_REGISTRY: '' }), /test fixture/);
  const saved = loadRegistry(await liveDataDir({}, { kind: 'file' }), quiet);
  assert.throws(() => assertProductionData(saved, { OMEGA_HUB_PRODUCTION: '1', OMEGA_HUB_REGISTRY: '' }), /not read from a registry/);
  const demo = loadRegistry(await liveDataDir({}, { kind: 'registry', url: 'http://127.0.0.1:8740/omega-hub/v1' }), quiet);
  assert.throws(() => assertProductionData(demo, { OMEGA_HUB_PRODUCTION: '1', OMEGA_HUB_REGISTRY: '' }), /registry that is not public/);
});
