import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import net from 'node:net';
import { producerBinding } from './excluded-routes-source.mjs';
import { resolveExclusions } from './excluded-routes-release.mjs';

net.Socket.prototype.connect = () => { throw new Error('network forbidden'); };
globalThis.fetch = () => { throw new Error('network forbidden'); };
const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const hold = read('src/data/excluded-routes.json');
const release = read('src/data/excluded-routes-release.json');
const commit = read('omega.lock.json').commit;
const group = { pages: ['/docs/omega/memory'], subtrees: ['/reference/typescript/omega-memory'], receipt: null };
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(root, '.receipt-source-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const put = (name, text) => { fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), text); };
  put('omega.lock.json', JSON.stringify({ commit }));
  put('src/data/reference/omega-index.json', '{"packages": []}\n');
  put('src/data/reference/usages.json', '{"usages": {}}\n');
  put('src/pages/docs/omega/memory.mdx', 'Corrected producer.\n');
  put('src/data/reference/typescript/omega-memory.json', JSON.stringify({ source: { id: 'omega', commit }, package: { language: 'typescript', slug: 'omega-memory' } }));
  return { dir, put };
}

test('committed partition is complete, all-null, and follows navigation/path membership', () => {
  assert.deepEqual(Object.keys(release.groups), ['omega', 'omega-agents', 'memory', 'withdrawn']);
  assert.equal(hold.pages.length, 556); assert.equal(hold.subtrees.length, 37);
  const source = fs.readFileSync(path.join(root, 'src/lib/omega-navigation.ts'), 'utf8');
  const nav = JSON.parse(source.slice(source.indexOf('filterNavigation(') + 'filterNavigation('.length, source.lastIndexOf(')')));
  function hrefs(value) {
    if (Array.isArray(value)) return value.flatMap(hrefs);
    if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, v]) => key === 'href' ? [v] : hrefs(v));
    return [];
  }
  const memory = new Set(nav.filter((s) => s.tab === 'Memory').flatMap(hrefs));
  const agents = new Set(nav.filter((s) => s.tab === 'Terminal agent').flatMap(hrefs));
  const assigned = new Map();
  for (const [name, group] of Object.entries(release.groups)) {
    assert.equal(group.receipt, null);
    for (const route of [...group.pages, ...group.subtrees]) {
      assert.equal(assigned.has(route), false, route);
      assigned.set(route, name);
      const expected = route === '/reference/python/omega-agents' ? 'withdrawn' :
        memory.has(route) || /(?:^|[/_-])memory(?:$|[/_-])|persistent-mind/.test(route) ? 'memory' :
        agents.has(route) || /\/docs\/omega\/chat(?:\/|$)|omega-agents|terminal-agent|agent-harness|\/components\/work-agent$|\/reference\/typescript\/omega-agent-server$/.test(route) ? 'omega-agents' : 'omega';
      assert.equal(name, expected, route);
    }
  }
  assert.deepEqual([...assigned.keys()].sort(), [...hold.pages, ...hold.subtrees].sort());
  assert.deepEqual(resolveExclusions(hold, release, root).excludedRoutes, hold);
});

test('every real group source resolves, digest is order-independent, and individual releases preserve all other holds', () => {
  for (const [name, group] of Object.entries(release.groups)) {
    if (name === 'withdrawn') {
      const cfg = structuredClone(release);
      cfg.groups.withdrawn.receipt = { locator: '/release-evidence/owner-approved#sha256=' + 'a'.repeat(64), producer: producerBinding(group, root) };
      assert.throws(() => resolveExclusions(hold, cfg, root), /withdrawn.*null.*owner ruling/);
      continue;
    }
    const actual = producerBinding(group, root);
    assert.equal(actual.commit, commit);
    assert.match(actual.sha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(producerBinding({ pages: [...group.pages].reverse(), subtrees: [...group.subtrees].reverse() }, root), actual);
    const cfg = structuredClone(release);
    // Fixture-only receipt: never written to the committed policy or published.
    cfg.groups[name].receipt = { locator: '/release-evidence/owner-approved#sha256=' + 'a'.repeat(64), producer: actual };
    const decision = resolveExclusions(hold, cfg, root);
    for (const kind of ['pages', 'subtrees']) {
      assert.deepEqual(decision.excludedRoutes[kind], hold[kind].filter((route) => !group[kind].includes(route)));
    }
  }
});

test('source digest independently matches length-framed raw files, not parsed or normalized content', (t) => {
  const { dir } = fixture(t);
  const files = ['src/data/reference/omega-index.json', 'src/data/reference/typescript/omega-memory.json',
    'src/data/reference/usages.json', 'src/pages/docs/omega/memory.mdx'].sort();
  const expected = createHash('sha256');
  for (const name of files) {
    const bytes = fs.readFileSync(path.join(dir, name));
    expected.update(name + '\0' + bytes.length + '\0').update(bytes).update('\0');
  }
  assert.deepEqual(producerBinding(group, dir), { commit, sha256: expected.digest('hex') });
  const original = producerBinding(group, dir);
  fs.appendFileSync(path.join(dir, files[0]), '\n');
  assert.notEqual(producerBinding(group, dir).sha256, original.sha256, 'semantically equal JSON still changes bytes');
});

test('either shared reference input changing bytes invalidates every released product, even without a subtree', (t) => {
  const { dir } = fixture(t);
  const fixtureHold = { pages: group.pages, subtrees: [] };
  for (const name of ['omega', 'omega-agents', 'memory']) {
    const cfg = { schemaVersion: 1, rule: 'isolated shared-input fixture', groups: Object.fromEntries(
      ['omega', 'omega-agents', 'memory'].map((product) => [product, { pages: [], subtrees: [], receipt: null }]),
    ) };
    cfg.groups[name].pages = [...fixtureHold.pages];
    cfg.groups[name].receipt = { locator: '/release-evidence/owner-approved#sha256=' + 'a'.repeat(64),
      producer: producerBinding(cfg.groups[name], dir) };
    assert.equal(resolveExclusions(fixtureHold, cfg, dir).isExcludedRoute(group.pages[0]), false);
    for (const file of ['src/data/reference/omega-index.json', 'src/data/reference/usages.json']) {
      const absolute = path.join(dir, file), original = fs.readFileSync(absolute);
      try {
        fs.appendFileSync(absolute, '\n');
        assert.throws(() => resolveExclusions(fixtureHold, cfg, dir), /receipt producer digest mismatch/, `${name}: ${file}`);
      } finally { fs.writeFileSync(absolute, original); }
      assert.doesNotThrow(() => resolveExclusions(fixtureHold, cfg, dir));
    }
  }
});

test('producer binding refuses missing/ambiguous source, symlinks, dirty lock and mismatched shard provenance', (t) => {
  const { dir, put } = fixture(t);
  const page = 'src/pages/docs/omega/memory.mdx';
  producerBinding(group, dir);
  fs.renameSync(path.join(dir, page), path.join(dir, page + '.saved'));
  assert.throws(() => producerBinding(group, dir), /exactly once/);
  fs.renameSync(path.join(dir, page + '.saved'), path.join(dir, page));
  put('src/pages/docs/omega/memory/index.mdx', 'ambiguous');
  assert.throws(() => producerBinding(group, dir), /exactly once/);
  fs.unlinkSync(path.join(dir, 'src/pages/docs/omega/memory/index.mdx'));
  fs.renameSync(path.join(dir, page), path.join(dir, page + '.saved'));
  fs.symlinkSync('memory.mdx.saved', path.join(dir, page));
  assert.throws(() => producerBinding(group, dir), /symlink/);
  fs.unlinkSync(path.join(dir, page));
  fs.renameSync(path.join(dir, page + '.saved'), path.join(dir, page));
  put('omega.lock.json', JSON.stringify({ commit, dirty: true }));
  assert.throws(() => producerBinding(group, dir), /clean regeneration/);
  put('omega.lock.json', JSON.stringify({ commit }));
  const shard = 'src/data/reference/typescript/omega-memory.json';
  put(shard, JSON.stringify({ source: { id: 'omega', commit: 'b'.repeat(40) }, package: { language: 'typescript', slug: 'omega-memory' } }));
  assert.throws(() => producerBinding(group, dir), /commit mismatch/);
  put(shard, JSON.stringify({ source: { id: 'omega', commit }, package: { language: 'typescript', slug: 'omega-other' } }));
  assert.throws(() => producerBinding(group, dir), /identity mismatch/);
});

test('reference data override cannot substitute unbound bytes for a released group', () => {
  const cfg = structuredClone(release);
  cfg.groups.memory.receipt = { locator: '/release-evidence/owner-approved#sha256=' + 'a'.repeat(64), producer: producerBinding(cfg.groups.memory, root) };
  const previous = process.env.REFERENCE_DATA_DIR;
  try {
    process.env.REFERENCE_DATA_DIR = 'unbound-reference-fixture';
    assert.throws(() => resolveExclusions(hold, cfg, root), /committed reference source directory/);
    // Null receipts don't change candidate A's behavior for reference fixtures.
    assert.deepEqual(resolveExclusions(hold, release, root).excludedRoutes.pages, hold.pages);
  } finally {
    if (previous === undefined) delete process.env.REFERENCE_DATA_DIR;
    else process.env.REFERENCE_DATA_DIR = previous;
  }
});
