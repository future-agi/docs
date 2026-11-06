// Run singly with node --test. Fixtures only; no build, providers or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import net from 'node:net';
import * as policy from './excluded-routes.mjs';
import { excludeRoutes } from '../plugins/exclude-routes.mjs';
import { servedNpmNamesGuard } from '../../scripts/tools/served-npm-names-astro.mjs';
import { loader, listingOutputs } from './__fixtures__/hidden-routes-loader.mjs';

net.Socket.prototype.connect = () => { throw new Error('network forbidden'); };
globalThis.fetch = () => { throw new Error('network forbidden'); };
const root = fileURLToPath(new URL('../../', import.meta.url));
const hold = JSON.parse(fs.readFileSync(new URL('../data/excluded-routes.json', import.meta.url)));
const commit = '8c6bf9827443647d34ed9923e1616c89430d9ffd';
const sha = 'a'.repeat(64);
const fixtureHold = { pages: ['/docs/omega', '/docs/omega/chat', '/docs/omega/memory'], subtrees: ['/reference/typescript/omega-memory'] };
const config = () => ({ schemaVersion: 1, rule: 'isolated fixture partition', groups: {
  omega: { pages: ['/docs/omega'], subtrees: [], receipt: null },
  'omega-agents': { pages: ['/docs/omega/chat'], subtrees: [], receipt: null },
  memory: { pages: ['/docs/omega/memory'], subtrees: ['/reference/typescript/omega-memory'], receipt: null },
} });
const sourceFiles = {
  'src/data/reference/omega-index.json': '{"packages": []}\n',
  'src/data/reference/usages.json': '{"usages": {}}\n',
  'src/pages/docs/omega/index.mdx': '---\ntitle: Omega\n---\nCorrected framework.',
  'src/pages/docs/omega/chat/index.mdx': '---\ntitle: Agents\n---\nCorrected agents.',
  'src/pages/docs/omega/memory/index.mdx': '---\ntitle: Memory\n---\nCorrected memory.',
  'src/data/reference/typescript/omega-memory.json': JSON.stringify({ source: { id: 'omega', commit }, package: { id: 'typescript:omega-memory', slug: 'omega-memory', language: 'typescript', name: '@future-agi/omega-memory' }, modules: [], symbols: [] }),
};
const memoryFiles = ['src/pages/docs/omega/memory/index.mdx', 'src/data/reference/typescript/omega-memory.json',
  'src/data/reference/omega-index.json', 'src/data/reference/usages.json'];
// Independent digest oracle: sorted UTF-8 relative path + NUL + decimal byte
// length + NUL + raw bytes + NUL. Length framing binds binary content exactly.
function digest(files, read = (p) => Buffer.from(sourceFiles[p])) {
  const hash = createHash('sha256');
  for (const file of [...files].sort()) {
    const bytes = read(file);
    hash.update(file + '\0' + bytes.length + '\0').update(bytes).update('\0');
  }
  return hash.digest('hex');
}
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(root, '.receipt-fixture-'));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  for (const [name, text] of Object.entries({ ...sourceFiles, 'omega.lock.json': JSON.stringify({ commit, dirty: false }) })) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}
function releaseMemory(value = config()) {
  value.groups.memory.receipt = { locator: `/release-evidence/owner-publication#sha256=${sha}`, producer: { commit, sha256: digest(memoryFiles) } };
  return value;
}
function resolve(config, sourceRoot) {
  assert.equal(typeof policy.resolveExclusions, 'function', 'candidate must implement receipt-keyed decisions');
  return policy.resolveExclusions(fixtureHold, config, sourceRoot);
}

const withdrawn = '/reference/python/omega-agents';
const committedRelease = JSON.parse(fs.readFileSync(new URL('../data/excluded-routes-release.json', import.meta.url)));

test('withdrawn Omega Python subtree is held under every output alias', () => {
  assert.ok(hold.subtrees.includes(withdrawn));
  assert.deepEqual(committedRelease.groups.withdrawn, { pages: [], subtrees: [withdrawn], receipt: null });
  for (const suffix of ['', '/', '.html', '.md', '/index.html/', '/Agent', '/-/readme', '/-/all/2', '/llms.txt']) {
    assert.equal(policy.isExcludedRoute(withdrawn + suffix), true, suffix);
  }
});

test('withdrawn rejects every non-null receipt before source binding, naming the owner ruling', () => {
  const held = { ...fixtureHold, subtrees: [...fixtureHold.subtrees, withdrawn] };
  for (const receipt of [false, 0, '', undefined, {}, releaseMemory().groups.memory.receipt]) {
    const cfg = config();
    cfg.groups.withdrawn = { pages: [], subtrees: [withdrawn], receipt };
    assert.throws(() => policy.resolveExclusions(held, cfg, root), /withdrawn.*null.*owner ruling.*2026-10-31/i);
  }
});

test('releasing omega-agents never releases withdrawn Python and partition stays exact', (t) => {
  const dir = fixture(t), cfg = config();
  const held = { ...fixtureHold, subtrees: [...fixtureHold.subtrees, withdrawn] };
  cfg.groups.withdrawn = { pages: [], subtrees: [withdrawn], receipt: null };
  cfg.groups['omega-agents'].receipt = {
    locator: `/release-evidence/owner-publication#sha256=${sha}`,
    producer: { commit, sha256: digest(['src/pages/docs/omega/chat/index.mdx', 'src/data/reference/omega-index.json', 'src/data/reference/usages.json']) },
  };
  const decision = policy.resolveExclusions(held, cfg, dir);
  assert.equal(decision.isExcludedRoute('/docs/omega/chat'), false);
  for (const route of [withdrawn, withdrawn + '/Agent', withdrawn + '/-/readme', withdrawn + '/llms.txt']) assert.equal(decision.isExcludedRoute(route), true, route);
  for (const mutate of [
    (c) => c.groups['omega-agents'].subtrees.push(withdrawn),
    (c) => c.groups.withdrawn.subtrees.pop(),
    (c) => c.groups.withdrawn.subtrees.push('/reference/python/not-held'),
  ]) {
    const invalid = structuredClone(cfg); mutate(invalid);
    assert.throws(() => policy.resolveExclusions(held, invalid, dir), /duplicate|missing|unknown/);
  }
  const nested = withdrawn + '/Agent';
  const overlap = structuredClone(cfg); overlap.groups['omega-agents'].pages.push(nested);
  assert.throws(() => policy.resolveExclusions({ ...held, pages: [...held.pages, nested] }, overlap, dir), /overlapping release partition groups/);
});

test('all-null committed policy (RL 2310cv): only withdrawn Python is excluded; lifted aliases serve', () => {
  assert.deepEqual(policy.excludedRoutes.pages, hold.pages);
  assert.deepEqual(policy.excludedRoutes.subtrees, hold.subtrees);
  assert.deepEqual(hold.pages, []);
  assert.deepEqual(hold.subtrees, [withdrawn]);
  for (const name of ['omega', 'omega-agents', 'memory']) {
    assert.deepEqual(committedRelease.groups[name], { pages: [], subtrees: [], receipt: null }, name);
  }
  const sample = [
    ['/docs/omega', false], ['/docs/omega/', false], ['/docs/omega/index.html/', false],
    ['/docs/omega.md?download=1#top', false], ['/docs/omega?x=1', false],
    ['/docs/omega/chat', false], ['/docs/omega/memory/index.html', false],
    ['/docs/omega/get-started/installation', false],
    ['/reference/typescript/omega-memory/Item.md?x=1', false],
    ['/reference/typescript/%6fmega-memory/Item', false],
    ['/reference/typescript/omega-agent-server', false], ['/reference/cli/omega-agents', false],
    [withdrawn, true], [withdrawn + '.md?x=1', true], [withdrawn + '/Agent/index.html', true],
    ['/reference/python/%6fmega-agents/Agent', true], ['https://docs.futureagi.com' + withdrawn + '/', true],
    [withdrawn + '-extra', false],
    ['/docs/omega/how-to/tools/install-a-plugin', false], ['/docs/omega/not-held', false],
    ['/docs/omega-extra', false], ['https://external.invalid' + withdrawn, false], ['', false],
  ];
  for (const [url, expected] of sample) assert.equal(policy.isExcludedRoute(url), expected, url);
});

test('valid receipt: matching actual source bytes release exactly one product', (t) => {
  const dir = fixture(t), cfg = releaseMemory();
  for (const locator of [cfg.groups.memory.receipt.locator, `https://docs.futureagi.com/receipts/publication#sha256=${sha}`, `https://docs.futureagi.com#sha256=${sha}`]) {
    cfg.groups.memory.receipt.locator = locator;
    const decision = resolve(cfg, dir);
    assert.deepEqual(decision.excludedRoutes.pages, fixtureHold.pages.slice(0, 2));
    assert.deepEqual(decision.excludedRoutes.subtrees, []);
    for (const url of ['/docs/omega/memory', '/docs/omega/memory/', '/docs/omega/memory.md?x=1', '/reference/typescript/omega-memory/Item']) assert.equal(decision.isExcludedRoute(url), false, url);
    assert.equal(decision.isExcludedRoute('/docs/omega'), true);
    assert.equal(decision.isExcludedRoute('/docs/omega/chat'), true);
    assert.equal(decision.isExcludedRoute('/docs/other'), false);
  }
});

test('invalid receipt locators fail closed, including encoded placeholders', (t) => {
  const dir = fixture(t);
  resolve(releaseMemory(), dir); // A valid control must work before any negative assertion.
  const invalid = [
    'TODO', 'TBD', 'placeholder', `/receipts/TODO#sha256=${sha}`,
    `http://docs.futureagi.com/receipt#sha256=${sha}`, `https://example.com/receipt#sha256=${sha}`,
    `https://receipts.example.org/receipt#sha256=${sha}`, `https://example.net/receipt#sha256=${sha}`,
    `https://docs.futureagi.com/%70laceholder#sha256=${sha}`, `/receipts/%54BD#sha256=${sha}`,
    `/receipt#sha256=${'A'.repeat(64)}`, '/receipt#sha256=abcd', `/receipt#sha256=${sha}junk`,
    `/receipt#sha256=${sha}\n`, `//docs.futureagi.com/receipt#sha256=${sha}`, `relative#sha256=${sha}`,
    `https://user:pass@docs.futureagi.com/receipt#sha256=${sha}`, null, {},
    ...['FIXME', 'changeme', 'replace_me', 'your_receipt', '<url>', '<version>', '<package>', '<date>', '<name>', '<token>', '<key>', '0.0.0', 'x.y.z']
      .flatMap((value) => [`/receipts/${value}#sha256=${sha}`, `/receipts/${encodeURIComponent(value)}#sha256=${sha}`]),
    `/receipts/%46IXME#sha256=${sha}`, `/receipts/%63hangeme#sha256=${sha}`,
    `/receipts/%72eplace_me#sha256=${sha}`, `/receipts/%79our_receipt#sha256=${sha}`,
    ...['docs.futureagi.com:443', 'docs.futureagi.com:8443', 'docs.futureagi.com:',
      'localhost', 'receipt.localhost', 'localhost.', '127.0.0.1', '127.1', '2130706433',
      '0.0.0.0', '192.0.2.1', '[::1]', '[2001:db8::1]', '[::ffff:127.0.0.1]',
      'receipts.local', 'receipts.local.', 'receipts.test', 'receipts.invalid']
      .map((host) => `https://${host}/receipt#sha256=${sha}`),
  ];
  for (const locator of invalid) {
    const cfg = releaseMemory(); cfg.groups.memory.receipt.locator = locator;
    assert.throws(() => resolve(cfg, dir), /receipt|locator/i, JSON.stringify(locator));
  }
});

test('receipt binding fails on changed page bytes, shard bytes or producer commit', (t) => {
  const dir = fixture(t), cfg = releaseMemory();
  resolve(cfg, dir);
  for (const name of memoryFiles) {
    const file = path.join(dir, name), original = fs.readFileSync(file);
    fs.appendFileSync(file, '\n');
    assert.throws(() => resolve(cfg, dir), /digest|sha256|binding/i, name);
    fs.writeFileSync(file, original);
  }
  cfg.groups.memory.receipt.producer.commit = 'b'.repeat(40);
  assert.throws(() => resolve(cfg, dir), /commit/i);
  cfg.groups.memory.receipt.producer.commit = commit;
  cfg.groups.memory.receipt.producer.sha256 = 'b'.repeat(64);
  assert.throws(() => resolve(cfg, dir), /digest|sha256|binding/i);
});

test('partition rejects duplicate, missing, unknown and overlapping routes before receipts', () => {
  resolve(config(), root); // Missing implementation must not masquerade as rejection.
  const cases = [
    (c) => c.groups.omega.pages.push('/docs/omega/memory'),
    (c) => c.groups.memory.pages.pop(),
    (c) => c.groups.memory.pages.push('/docs/not-held'),
    (c) => c.groups.memory.subtrees.push('/reference/typescript/not-held'),
    (c) => c.groups.memory.subtrees.pop(),
    (c) => c.groups.memory.pages.push('/docs/omega/memory'),
    (c) => { delete c.groups.memory.receipt; },
  ];
  for (const mutate of cases) { const cfg = config(); mutate(cfg); assert.throws(() => resolve(cfg, root), /partition|duplicate|missing|unknown|receipt/i); }
  // Distinct hold entries: only the cross-group subtree overlap can reject this.
  const nested = '/reference/typescript/omega-memory/Item';
  const overlapHold = { pages: ['/docs/omega', nested], subtrees: ['/reference/typescript/omega-memory'] };
  const overlap = config();
  overlap.groups.omega.subtrees = [...overlapHold.subtrees];
  overlap.groups['omega-agents'].pages = [];
  overlap.groups.memory = { pages: [nested], subtrees: [], receipt: null };
  assert.throws(() => policy.resolveExclusions(overlapHold, overlap, root), /overlapping release partition groups/);
});

test('released links, navigation, search, llms and sitemap use the same decision', async (t) => {
  const dir = fixture(t), cfg = releaseMemory(), decision = resolve(cfg, dir);
  const pages = [...fixtureHold.pages, '/docs/omega/how-to/tools/install-a-plugin'];
  const content = '---\ntitle: Corrected fixture\ndescription: Corrected producer output\n---\n## Details\nCorrected documentation.';
  const load = loader([], {}, content, fixtureHold, pages, decision);
  const outputs = await listingOutputs(load);
  for (const key of ['pages', 'navigation', 'search-data.json', 'llms.txt', 'llms-full.txt']) {
    assert.ok(outputs[key].includes('/docs/omega/memory'), key + ' includes released route');
    if (key.endsWith('.txt')) {
      assert.doesNotMatch(outputs[key], /(?:\(\/docs\/omega\/chat\)|docs\.futureagi\.com\/docs\/omega\/chat)(?![\w/-])/, key + ' omits unquoted held route');
    } else {
      assert.ok(!outputs[key].includes('"/docs/omega/chat"'), key + ' omits held route');
    }
  }
  // Search must defend its own boundary even if an upstream menu supplies held
  // routes. The ordinary menu is already filtered, masking a removed search guard.
  const searchLoad = loader([], {
    'src/lib/navigation.ts': `export const allMenuPages = () => ${JSON.stringify(pages.map((href) => ({ href, title: 'Fixture' })))};`,
  }, content, fixtureHold, pages, decision);
  const search = await (await searchLoad('src/pages/search-data.json.ts').GET()).text();
  assert.ok(search.includes('"/docs/omega/memory"'), 'search boundary includes released route');
  assert.ok(!search.includes('"/docs/omega/chat"'), 'search boundary omits held route');
  const hidden = load('src/lib/hidden-routes.mjs');
  for (const route of pages) assert.equal(hidden.isHiddenRoute(route), decision.isExcludedRoute(route), route);
  // Evaluate the ACTUAL sitemap filter expression without starting Astro.
  const astro = fs.readFileSync(path.join(root, 'astro.config.mjs'), 'utf8');
  const body = astro.match(/filter: \(page\) => \{([\s\S]*?)\n      \},/)[1];
  const sitemap = new Function('isHiddenRoute', 'notInSitemap', `return (page) => {${body}}`)(hidden.isHiddenRoute, new Set());
  assert.equal(sitemap('https://docs.futureagi.com/docs/omega/memory'), true);
  assert.equal(sitemap('https://docs.futureagi.com/docs/omega/chat'), false);
  assert.equal(sitemap('https://docs.futureagi.com/reference/typescript/omega-memory'), true);
  const tree = { type: 'root', children: fixtureHold.pages.map((href) => ({ type: 'element', tagName: 'a', properties: { href }, children: [{ type: 'text', value: href }] })) };
  load('src/plugins/rehype-hidden-links.mjs').rehypeHiddenLinks()(tree, { path: path.join(root, 'src/pages/docs/fixture.mdx') });
  assert.equal(tree.children.filter((node) => node.tagName === 'a').length, 1);
  assert.equal(tree.children.find((node) => node.tagName === 'a').properties.href, '/docs/omega/memory');
});

test('all-null listing bytes match the candidate A unconditional decision', async () => {
  // This oracle is candidate A's original unconditional predicate, not the new resolver.
  const original = (href, base = '/') => {
    if (!href) return false;
    try {
      const u = new URL(href, new URL(base, 'https://docs.futureagi.com'));
      if (u.origin !== 'https://docs.futureagi.com') return false;
      const p = decodeURIComponent(u.pathname).replace(/\/+$/, '').replace(/\.(?:html|md)$/, '').replace(/\/index$/, '') || '/';
      return hold.pages.includes(p) || hold.subtrees.some((s) => p === s || p.startsWith(s + '/'));
    } catch { return false; }
  };
  const baseline = { excludedRoutes: hold, hasExcludedRoutes: true, isExcludedRoute: original };
  const pages = [...hold.pages, '/docs/omega/how-to/tools/install-a-plugin'];
  const before = await listingOutputs(loader([], {}, undefined, hold, pages, baseline));
  const after = await listingOutputs(loader([], {}, undefined, hold, pages, policy.exclusionDecision));
  assert.deepEqual(after, before, 'exact bytes for every listing endpoint and navigation export');
  for (const route of [...hold.pages, ...hold.subtrees]) for (const suffix of ['', '/', '/index.html/', '.md?x=1#top', '?x=1']) {
    assert.equal(policy.isExcludedRoute(route + suffix), original(route + suffix), route + suffix);
  }
});

test('build boundaries recheck producer bytes instead of trusting an earlier decision', async (t) => {
  const dir = fixture(t), decision = resolve(releaseMemory(), dir);
  const hooks = excludeRoutes(decision).hooks;
  hooks['astro:build:start']();
  fs.appendFileSync(path.join(dir, memoryFiles[0]), '\nchanged after initial import');
  assert.throws(() => hooks['astro:build:start'](), /digest mismatch/);
  await assert.rejects(() => hooks['astro:build:generated']({ dir: pathToFileURL(dir + '/') }), /digest mismatch/);
});

test('released output is kept by pruning but still rejected by the existing scope guard', async (t) => {
  const dir = fixture(t), decision = resolve(releaseMemory(), dir);
  const out = path.join(dir, 'out');
  const kept = 'docs/omega/memory/index.html', removed = 'docs/omega/chat/index.html';
  for (const file of [kept, removed]) { fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true }); fs.writeFileSync(path.join(out, file), '@omega/memory'); }
  await excludeRoutes(decision).hooks['astro:build:generated']({ dir: pathToFileURL(out + '/') });
  assert.equal(fs.existsSync(path.join(out, kept)), true);
  assert.equal(fs.existsSync(path.join(out, removed)), false);
  assert.throws(() => servedNpmNamesGuard().hooks['astro:build:done']({ dir: pathToFileURL(out + '/') }), /third-party-held Omega npm names/);
  fs.writeFileSync(path.join(out, kept), '@future-agi/omega-memory');
  assert.doesNotThrow(() => servedNpmNamesGuard().hooks['astro:build:done']({ dir: pathToFileURL(out + '/') }));
});
