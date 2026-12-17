import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { renderHub } from './component-test-helper.mjs';
import { displayedStrings, rulesView } from './rules-view.mjs';
import { randomizeRules } from './test-fixture.mjs';
import { isHiddenRoute } from '../hidden-routes.mjs';
import { catalogue } from './catalogue.mjs';
import { entryPagePlan } from './registry.mjs';
const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const noHiddenLinks = (html) => {
  for (const [, href] of html.matchAll(/href="(\/[^\"]*)"/g)) assert.equal(isHiddenRoute(href), false, href);
};
const snapshot = JSON.parse(readFileSync(new URL('../../../scripts/hub/fixtures/registry-export.json', import.meta.url), 'utf8'));
const entry = () => structuredClone(snapshot.entries.find((e) => e.ref === 'future-agi/first-agent'));
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const component = (name, props) => renderHub(`../../components/hub/${name}.astro`, props);
const data = (registry = snapshot) => ({ hub: { connected: true, registry }, rules: rulesView(registry.rules) });

test('null disclosure has no confirmation badge; a recorded disclosure does', async () => {
  const empty = await component('DisclosurePanel', { disclosure: null });
  assert.ok(empty.includes('No disclosure is recorded for this version.')); assert.ok(!empty.includes('Confirmed in review'));
  const present = await component('DisclosurePanel', { disclosure: { network: 'None.' } });
  assert.ok(present.includes('Confirmed in review')); assert.ok(present.includes('None.'));
});

test('CLI capability gates add, run, remix, install, live run and prerequisites', async () => {
  const e = entry(); e.latest.capabilities.cli = false;
  const props = { entry: e, manifest: { install: { plugin: '.' } }, appUrl: 'https://app.example/hub/team/entry', registryUrl: snapshot.registry };
  const use = await component('UseThis', props);
  assert.doesNotMatch(use, /omega hub (?:add|run|new)|git clone|omega plugins|built Omega checkout/);
  assert.match(use, /Open in Future AGI/);
  const keys = await component('KeysNeeded', props); assert.doesNotMatch(keys, /omega hub run/);
  e.latest.capabilities.cli = true;
  const enabled = await component('UseThis', props);
  assert.match(enabled, /omega hub run hub:future-agi\/first-agent@1\.0\.0/);
  assert.match(enabled, /--registry/); assert.match(enabled, /omega plugins verify PLUGIN_ID/);
  assert.doesNotMatch(enabled, /Until Omega is on npm|git clone|OMEGA_HOME|pnpm install/);
  noHiddenLinks(enabled);
  assert.equal(enabled.includes('/docs/omega/get-started/installation'), !isHiddenRoute('/docs/omega/get-started/installation'));
  assert.equal(enabled.includes('No <code>omega</code> yet?'), !isHiddenRoute('/docs/omega/get-started/installation'));
  assert.ok(enabled.includes('<code>omega hub run</code> needs a built Omega checkout; <code>omega hub add</code> works without one.'));
  const mcpManifest = { id: e.id ?? 'x', install: { mcp: { name: 'notes', command: ['node', 'notes-server.mjs'] } } };
  const mcp = await component('UseThis', { ...props, manifest: mcpManifest });
  assert.ok(mcp.includes('copies the files and registers nothing.'));
  assert.ok(mcp.includes('From a built Omega checkout, the MCP server is registered.'));
  assert.ok(!mcp.includes('works without one.'));
  for (const preferred of [{ plugin: '.' }, { skillpack: '.' }]) {
    const mixed = await component('UseThis', { ...props, manifest: { ...mcpManifest, install: { ...mcpManifest.install, ...preferred } } });
    assert.ok(mixed.includes('works without one.'));
    assert.ok(!mixed.includes('copies the files and registers nothing.'));
  }
  const disabledMcp = await component('UseThis', { ...props, entry: { ...e, latest: { ...e.latest, capabilities: { cli: false } } }, manifest: mcpManifest });
  assert.doesNotMatch(disabledMcp, /built Omega checkout|copies the files and registers nothing|omega mcp get/);
  const live = await component('KeysNeeded', props);
  assert.match(live, /omega hub run hub:future-agi\/first-agent@1\.0\.0/); assert.match(live, /--live/); assert.match(live, /--registry/);
});

test('rendered add, run, live and publish copies use bare safe registry URLs and pinned versions', async () => {
  const registry = 'https://catalog.example/omega-hub/v1';
  const e = entry(); e.latest.version = '2.3.4';
  e.latest.models.live = [{ model: 'vendor:model' }];
  const props = { entry: e, manifest: {}, appUrl: null, registryUrl: registry };
  const use = await component('UseThis', props);
  const live = await component('KeysNeeded', props);
  const submit = await renderHub('../../pages/hub/submit.astro', {}, data({ ...snapshot, registry }));
  // Assert actual Copy-button payloads, not only command-helper output or surrounding prose.
  assert.ok(use.includes(`data-copy="omega hub add hub:${e.ref}@2.3.4 --registry ${registry}"`));
  assert.ok(use.includes(`data-copy="omega hub run hub:${e.ref}@2.3.4 --registry ${registry}"`));
  assert.ok(live.includes(`data-copy="omega hub run hub:${e.ref}@2.3.4 --live vendor:model --registry ${registry}"`));
  assert.ok(submit.includes(`data-copy="omega hub login --registry ${registry}\nomega hub publish ./my-entry --wait --registry ${registry}"`));
  assert.ok(submit.includes(`data-copy="omega hub login --token-stdin --registry ${registry}"`));
  assert.ok(submit.includes(`data-copy="omega hub status --registry ${registry}"`));
});

test('hosted rendered templates omit the registry override and pin the selected version', async () => {
  const registry = 'https://api.futureagi.com/omega-hub/v1';
  const e = entry(); e.latest.version = '2.3.4';
  e.latest.models.live = [{ model: 'vendor:model' }];
  const props = { entry: e, manifest: { install: { mcp: { name: 'notes' } } }, appUrl: null, registryUrl: registry };
  const use = await component('UseThis', props);
  const live = await component('KeysNeeded', props);
  const submit = await renderHub('../../pages/hub/submit.astro', {}, data({ ...snapshot, registry }));
  for (const html of [use, live, submit]) assert.ok(!html.includes('--registry'));
  for (const command of [
    `omega hub add hub:${e.ref}@2.3.4`,
    `omega hub add hub:${e.ref}@2.3.4 --install`,
    `omega hub run hub:${e.ref}@2.3.4`,
    `omega hub new my-first-agent --from hub:${e.ref}@2.3.4`,
  ]) assert.ok(use.includes(`data-copy="${command}"`), command);
  assert.ok(live.includes(`data-copy="omega hub run hub:${e.ref}@2.3.4 --live vendor:model"`));
  assert.ok(submit.includes('data-copy="omega hub login\nomega hub publish ./my-entry --wait"'));
  assert.ok(submit.includes('data-copy="omega hub login --token-stdin"'));
  assert.ok(submit.includes('data-copy="omega hub status"'));
});

test('entry key pills follow keys, and README precedes the rail in document order', async () => {
  const e = entry(); e.noKeyNeeded = true;
  const html = await component('EntryView', { entry: e, detail: { readme: '## Read this first\n\n[source](main.mjs)' }, registry: snapshot, rules: rulesView(snapshot.rules), discord: 'https://discord.example' });
  assert.ok(html.includes('Keyless run on a scripted model'));
  assert.ok(!html.includes('>Runs without a key<')); assert.ok(!html.includes('>No key needed<'));
  assert.ok(html.indexOf('hub-entry-main') < html.indexOf('hub-rail'));
  assert.ok(html.includes(`/versions/${e.latest.version}/files/main.mjs`));
  e.latest.keys = [];
  const noKey = await component('EntryView', { entry: e, detail: null, registry: snapshot, rules: rulesView(snapshot.rules), discord: 'https://discord.example' });
  assert.ok(noKey.includes('>No key needed<')); assert.ok(!noKey.includes('Keyless run on'));
});

test('failed Evidence step has a flag icon, not a passing check; counts have an accessible zero label', async () => {
  const e = entry(); e.latest.checkSummary.steps = { unpack: 'fail' }; e.installs30d = 0;
  const html = await component('Evidence', { entry: e, rules: snapshot.rules, reviewMeans: [] });
  assert.match(html, /class="is-fail"[\s\S]*Failed/);
  const source = read('../../components/hub/Evidence.astro'); assert.ok(source.includes("step.status === 'pass' ? 'check' : 'flag'"));
  const card = await component('HubCard', { entry: e }); assert.ok(card.includes('No installs in the last 30 days')); assert.match(card, /aria-hidden="true">—/);
  const cast = await component('CastPlayer', { label: 'example', cast: '{"version":2,"width":80,"height":24}\n[0,"o","hello"]\n' });
  assert.match(cast, /data-play/); assert.doesNotMatch(cast, /aria-pressed/);
});

test('submit renders rules-selected contacts, correct paths, registry commands and dispatch-only freshness', async () => {
  const d = data();
  const html = await renderHub('../../pages/hub/submit.astro', {}, d);
  assert.ok(html.includes('author.github')); assert.ok(html.includes('hub/my-entry/omega.hub.json'));
  noHiddenLinks(html);
  assert.equal(html.includes('/docs/omega/get-started/installation'), !isHiddenRoute('/docs/omega/get-started/installation'));
  if (isHiddenRoute('/docs/omega/get-started/installation')) assert.ok(html.includes('root of your built Omega checkout.'));
  assert.match(html, /root of your built Omega checkout/);
  assert.ok(html.includes('omega hub publish ./my-entry --wait --registry'));
  assert.ok(html.includes('data-copy="cd hub"'));
  assert.ok(html.indexOf('data-copy="cd hub"') < html.indexOf('data-copy="omega hub login'));
  assert.ok(html.includes('<code>omega hub check</code> and <code>omega hub publish</code> need a built Omega source checkout.'));
  assert.doesNotMatch(html, /git clone|OMEGA_HOME/);
  assert.ok(html.includes('omega hub login --registry')); assert.ok(html.includes('omega hub status --registry'));
  assert.ok(html.includes('latest successful build'));
  assert.doesNotMatch(html, /Usually minutes|refreshes every hour|within 30 days|mailto:security@/);
  assert.ok(html.includes(d.rules.contacts.securityNote));
  assert.equal(html.split(d.rules.contacts.securityNote).length - 1, 1);
  d.rules.contacts.securityNote = ''; d.rules.contacts.security = 'reports@example.org';
  const contact = await renderHub('../../pages/hub/submit.astro', {}, d);
  assert.ok(contact.includes('mailto:reports@example.org')); assert.ok(!contact.includes('security@futureagi.com'));
});

test('randomized rules still render without an email action contradicted by the security note', async () => {
  const registry = { ...snapshot, rules: randomizeRules(snapshot.rules) };
  const d = data(registry);
  const html = await renderHub('../../pages/hub/submit.astro', {}, d);
  for (const text of displayedStrings(d.rules)) assert.ok(html.includes(text), text);
  assert.ok(!html.includes(`mailto:${d.rules.contacts.security}`));
});

test('connected-empty registry has its own initial state, distinct from missing data', async () => {
  const registry = { ...snapshot, entries: [], publishers: [], tombstones: [], redirects: [] };
  const html = await renderHub('../../pages/hub/index.astro', {}, data(registry));
  assert.ok(html.includes('No entries are listed in this registry.')); assert.ok(html.includes('href="/hub/submit"'));
  assert.ok(!html.includes('Clear filters')); assert.ok(!html.includes('id="hub-index"'));
  assert.equal(catalogueCards(html).length, catalogue.entries.length, 'an empty registry hides no repository entry');
  const absent = await renderHub('../../pages/hub/index.astro', {}, { hub: { connected: false, registry: null }, rules: null });
  assert.ok(!absent.includes('No entries are listed in this registry.'));
  assert.ok(!/not connected/i.test(absent));
});

const catalogueCards = (html) => [...html.matchAll(/<li class="hub-card hub-cat-card" id="([a-z0-9-]+)" data-catalogue="\1"/g)].map((m) => m[1]);
const absentData = { hub: { connected: false, registry: null }, rules: null };

function setPublicRepoUrl(t, value) {
  const previous = process.env.PUBLIC_OMEGA_REPO_URL;
  t.after(() => {
    if (previous === undefined) delete process.env.PUBLIC_OMEGA_REPO_URL;
    else process.env.PUBLIC_OMEGA_REPO_URL = previous;
  });
  if (value === undefined) delete process.env.PUBLIC_OMEGA_REPO_URL;
  else process.env.PUBLIC_OMEGA_REPO_URL = value;
}

test('with no public repository /hub lists all 27 entries with their manifest words and plain Source: Coming soon', async (t) => {
  setPublicRepoUrl(t, undefined);
  const html = await renderHub('../../pages/hub/index.astro', {}, absentData);
  assert.equal(catalogue.entries.length, 27);
  assert.deepEqual(catalogueCards(html), catalogue.entries.map((e) => e.id));
  for (const entry of catalogue.entries) {
    const card = html.slice(html.indexOf(`id="${entry.id}" data-catalogue`), html.indexOf('</li>', html.indexOf(`id="${entry.id}" data-catalogue`)));
    assert.match(card, /<span>source link not available<\/span>/, `${entry.id}: source placeholder`);
    assert.doesNotMatch(card, /<a\b|href=|target=|rel=|opens in a new tab/, `${entry.id}: no source link`);
    assert.ok(card.includes('<div class="hub-card-link">'), `${entry.id}: non-interactive card`);
    assert.ok(card.includes(escapeHtml(entry.title)), `${entry.id}: title`);
    assert.ok(card.includes(escapeHtml(entry.tagline)), `${entry.id}: tagline`);
    assert.match(card, /Open in Future AGI<span class="sr-only">:<\/span><\/span> <span class="hub-pill is-warn">Not available in this deployment<\/span>/, `${entry.id}: Coming soon`);
    assert.doesNotMatch(card, /class="hub-num"|hub-tier|installs in the last|> likes</, `${entry.id}: no registry facts`);
  }
  assert.ok(html.includes('In the omega repository'));
  assert.ok(html.includes('<code>hub/</code> folder of the omega repository (<span>source link not available</span>)'));
  assert.equal(html.split('source link not available').length - 1, catalogue.entries.length + 1);
  assert.doesNotMatch(html, /github\.com\/future-agi\/omega|\/tree\/|and links to its source/);
  assert.ok(!html.includes(catalogue.commit.slice(0, 8)));
  assert.ok(html.includes('Publishing to the Omega Hub registry is not available in this deployment.'));
  // The review sentence describes registry listings, so a page with none does not say it.
  assert.ok(!html.includes('approved by a Future AGI maintainer before it is listed'));
  for (const hiding of [/not connected/i, /sample data/i, /staged rollout/i, /early access/i]) assert.doesNotMatch(html, hiding);
  assert.ok(!html.includes('id="hub-index"'), 'no registry browse script data without a registry');
});

test('a configured public repository links every catalogue card and the hub folder to main', async (t) => {
  const base = 'https://github.com/example/public-omega';
  setPublicRepoUrl(t, `${base}/`);
  for (const d of [absentData, data()]) {
    const html = await renderHub('../../pages/hub/index.astro', {}, d);
    const section = html.match(/<section class="hub-catalogue"[\s\S]*?<\/section>/)[0];
    const ids = catalogueCards(section);
    const expected = [`${base}/tree/main/${catalogue.path}`, ...catalogue.entries.filter((entry) => ids.includes(entry.id)).map((entry) => `${base}/tree/main/${entry.source}`)];
    assert.deepEqual([...section.matchAll(/href="([^"]+)"/g)].map((match) => match[1]), expected);
    assert.ok(section.includes(`<a href="${base}/tree/main/hub" target="_blank" rel="noopener noreferrer"><code>hub/</code> folder</a>`));
    for (const entry of catalogue.entries.filter((entry) => ids.includes(entry.id))) {
      assert.ok(section.includes(`<a class="hub-card-link" href="${base}/tree/main/${entry.source}" target="_blank" rel="noopener noreferrer">`));
      assert.ok(section.includes(escapeHtml(entry.title)));
      assert.ok(section.includes(escapeHtml(entry.tagline)));
    }
    assert.match(section, /View source<span class="sr-only"> \(opens in a new tab\)<\/span>/);
    assert.doesNotMatch(section, /source link not available|github\.com\/future-agi\/omega|\/tree\/[a-f0-9]{7,40}\//);
    assert.ok(!section.includes(catalogue.commit.slice(0, 8)));
  }
});

test('an unset repository also keeps source links out of a connected catalogue', async (t) => {
  setPublicRepoUrl(t, undefined);
  const html = await renderHub('../../pages/hub/index.astro', {}, data());
  const section = html.match(/<section class="hub-catalogue"[\s\S]*?<\/section>/)[0];
  assert.equal(section.split('source link not available').length - 1, catalogueCards(section).length + 1);
  assert.doesNotMatch(section, /<a\b|href=|opens in a new tab/);
});

test('with registry data /hub keeps the registry listing and adds only the repository entries the registry has no page for', async () => {
  const html = await renderHub('../../pages/hub/index.astro', {}, data());
  assert.ok(html.includes('approved by a Future AGI maintainer before it is listed'));
  assert.ok(html.includes('id="hub-index"'));
  assert.match(html, /data-card data-ref="future-agi\/first-agent"/);
  const known = new Set(entryPagePlan(snapshot).map((page) => page.ref));
  const expected = catalogue.entries.filter((e) => !known.has(`future-agi/${e.id}`)).map((e) => e.id);
  assert.ok(expected.length < catalogue.entries.length && !expected.includes('first-agent'));
  assert.deepEqual(catalogueCards(html), expected);
  assert.ok(html.includes('More in the omega repository')); assert.ok(html.includes('with no listing in this registry'));
  assert.ok(!html.includes('Publishing to the Omega Hub registry is not available in this deployment.'));
  const all = { ...snapshot, entries: [], tombstones: [], redirects: catalogue.entries.map((e) => ({ from: `future-agi/${e.id}`, to: 'future-agi/first-agent' })) };
  const none = await renderHub('../../pages/hub/index.astro', {}, data(all));
  assert.deepEqual(catalogueCards(none), []); assert.ok(!none.includes('More in the omega repository'));
});

test('registry-only pages say the registry is Coming soon and point to /hub when the build has no registry data', async () => {
  for (const page of ['../../pages/hub/submit.astro', '../../pages/hub/publishers/index.astro']) {
    const html = await renderHub(page, {}, absentData);
    assert.match(html, /The Omega Hub registry is not available in this deployment/, page);
    assert.ok(html.includes('href="/hub"'), page);
    assert.doesNotMatch(html, /not connected|OMEGA_HUB_REGISTRY|fetch-registry/i, page);
  }
});

const SOON = /<span class="hub-pill is-warn">Not available in this deployment<\/span>/g;
const soonCount = (html) => (html.match(SOON) ?? []).length;

test('Hub hero publishing and publisher actions are Coming soon without a registry, and links with one', async () => {
  const hero = (html) => html.match(/<section class="hub-hero">([\s\S]*?)<\/section>/)[1];
  const absent = hero(await renderHub('../../pages/hub/index.astro', {}, absentData));
  for (const label of ['Publish yours', 'Publishers']) {
    assert.ok(absent.includes(`<span class="hub-soon">${label} <span class="hub-pill is-warn">Not available in this deployment</span></span>`), label);
  }
  assert.equal(soonCount(absent), 2);
  assert.doesNotMatch(absent, /href="\/hub\/(?:submit|publishers)"/);
  assert.match(absent, /href="https:\/\/discord\.example\/invite"[^>]*>Discuss on Discord<\/a>/);
  // An empty but connected registry still supports publishing and publisher profiles.
  for (const registry of [snapshot, { ...snapshot, entries: [], publishers: [], tombstones: [], redirects: [] }]) {
    const connected = hero(await renderHub('../../pages/hub/index.astro', {}, data(registry)));
    assert.ok(connected.includes('<a class="hub-btn is-primary" href="/hub/submit">Publish yours</a>'));
    assert.ok(connected.includes('<a class="hub-btn" href="/hub/publishers">Publishers</a>'));
    assert.equal(soonCount(connected), 0);
  }
});

test('publishers lead describes approved listings only with a connected registry', async () => {
  const absent = await renderHub('../../pages/hub/publishers/index.astro', {}, absentData);
  assert.ok(absent.includes('<p class="hub-lead">Publisher profiles need the Omega Hub registry, which is not available in this deployment.</p>'));
  assert.doesNotMatch(absent, /Everyone with an entry on the Hub|Every version they list was approved/);
  const connected = await renderHub('../../pages/hub/publishers/index.astro', {}, data());
  assert.ok(connected.includes('<p class="hub-lead">Everyone with an entry on the Hub, most installed first. Every version they list was approved by a Future AGI maintainer.</p>'));
  assert.doesNotMatch(connected, /not available in this deployment/i);
});

test('submit description and lead say publishing is not available in this deployment until rules are available', async () => {
  const description = (html) => html.match(/data-description="([^"]*)"/)[1];
  const lead = (html) => html.match(/<p class="hub-lead">([\s\S]*?)<\/p>/)[1];
  for (const d of [absentData, { ...data(), rules: null }]) {
    const html = await renderHub('../../pages/hub/submit.astro', {}, d);
    for (const text of [description(html), lead(html)]) {
      assert.equal(text, 'Publishing to the Omega Hub is not available in this deployment.');
    }
    assert.doesNotMatch(html, /How publishing to the Omega Hub works|Nothing is listed until a person approves it|class="hub-pipeline"/);
  }
  const connected = await renderHub('../../pages/hub/submit.astro', {}, data());
  assert.match(description(connected), /^How publishing to the Omega Hub works: automated checks, then a Future AGI maintainer/);
  assert.match(lead(connected), /^Nothing is listed until a person approves it\. Every upload, and every new version, goes through automated checks and then a Future AGI maintainer/);
  assert.doesNotMatch(description(connected), /not available in this deployment/i);
  assert.doesNotMatch(lead(connected), /not available in this deployment/i);
});

test('app actions link when the registry names its Future AGI app, and say Coming soon when it does not', async () => {
  const withApp = await component('EntryView', { entry: entry(), detail: null, registry: snapshot, rules: rulesView(snapshot.rules), discord: 'https://discord.example' });
  assert.match(withApp, /href="https:\/\/app\.example\.com\/dashboard\/hub\/future-agi\/first-agent"[^>]*>Like on Future AGI</);
  assert.match(withApp, />Open in Future AGI </); assert.match(withApp, />Report</);
  assert.equal(soonCount(withApp), 0, 'a registry that names its app shows no Coming soon');
  const registry = { ...snapshot }; delete registry.app;
  const html = await component('EntryView', { entry: entry(), detail: null, registry, rules: rulesView(snapshot.rules), discord: 'https://discord.example' });
  assert.match(html, /Like on Future AGI <span class="hub-pill is-warn">Not available in this deployment<\/span>/);
  assert.match(html, /Open in Future AGI <span class="hub-pill is-warn">Not available in this deployment<\/span>/);
  assert.match(html, /Report in Future AGI <span class="hub-pill is-warn">Not available in this deployment<\/span>/);
  assert.doesNotMatch(html, /app\.example\.com/, 'no link into an app the registry does not name');
  assert.equal(soonCount(html), 3);
  const e = entry(); e.latest.capabilities.cli = false;
  const noCli = await component('UseThis', { entry: e, manifest: {}, appUrl: null, registryUrl: snapshot.registry });
  assert.match(noCli, /Opening it in Future AGI: <span class="hub-pill is-warn">Not available in this deployment<\/span>/);
  const submitWith = await renderHub('../../pages/hub/submit.astro', {}, data());
  assert.match(submitWith, /href="https:\/\/app\.example\.com\/dashboard\/hub\/settings"/); assert.match(submitWith, /href="https:\/\/app\.example\.com\/dashboard\/hub\/publish"/);
  assert.equal(soonCount(submitWith), 0);
  const submit = await renderHub('../../pages/hub/submit.astro', {}, data(registry));
  assert.doesNotMatch(submit, /app\.example\.com/);
  for (const part of ['Upload in Future AGI: ', 'Hub settings of Future AGI ', 'Publish page in Future AGI ', 'you sign in first) ']) assert.ok(submit.includes(`${part}<span class="hub-pill is-warn">Not available in this deployment</span>`), part);
  assert.equal(soonCount(submit), 4);
});

test('tag overflow, zero no-key facet, vendors and historical picks are represented truthfully', async () => {
  const e = entry(); e.tags = Array.from({ length: 14 }, (_, i) => `tag-${String(i).padStart(2, '0')}`); e.noKeyNeeded = true;
  e.pick = { week: '2025-01-01', why: 'Selected example' };
  const html = await renderHub('../../pages/hub/index.astro', {}, data({ ...snapshot, entries: [e] }));
  assert.ok(html.includes('More tags')); assert.ok(html.includes('data-tag="tag-13"'));
  assert.ok(html.includes('hub-clear-inline')); assert.ok(!html.includes('data-toggle="noKey"'));
  assert.ok(html.includes('Maintainer picks')); assert.ok(!html.includes('Maintainer picks this week'));
  assert.ok(html.includes('>OpenAI '));
  const source = read('../../pages/hub/index.astro');
  assert.ok(source.includes('orderCards(grid, cards, list)')); assert.doesNotMatch(source, /style\.order/);
  assert.ok(source.includes('moreTags.open = true')); assert.ok(source.includes('Tags: ${state.tags.join'));
});

test('docs token contrast and focus contracts, copy status region and menu return wiring', () => {
  const css = read('../../styles/hub.css'); assert.ok(!css.includes('--hub-accent'));
  assert.match(css, /\.hub a\.hub-card-link, \.hub div\.hub-card-link \{ display: flex;/);
  assert.match(css, /\.hub \.hub-cat-card \.hub-card-link \{ height: auto; flex: 1; \}/);
  assert.match(css, /focus-visible \{ outline: 2px solid var\(--color-text-muted\)/);
  assert.match(css, /\.hub-chip small \{ color: var\(--color-text-muted\)/);
  assert.match(css, /\.hub-tabs \[role=tab\] small \{[^}]*color: var\(--color-text-muted\)/);
  assert.match(css, /li\.is-fail \.hub-icon \{ color: var\(--color-error\)/);
  assert.match(read('../../layouts/HubLayout.astro'), /role="status" aria-live="polite" id="hub-announce"/);
  assert.match(read('../../pages/hub/[publisher]/[name].astro'), /setTimeout\(\(\) => closeMenu\(menu\), 900\)/);
  const missing = read('../../pages/404.astro'); assert.ok(missing.includes('hubMissingLinks(location.pathname')); assert.ok(missing.includes('may be newer, removed, or the address may be incorrect')); assert.ok(missing.includes('hub-404-sep'));
});
