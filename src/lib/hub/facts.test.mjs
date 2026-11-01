import assert from 'node:assert/strict';
import test from 'node:test';
import { countText, derivedFrom, disclosureOf, evidenceOf, formatCount, liveChecks, remixesOf, shortDate, shortDigest, sparkline, tierLabel, tombstoneText, unrankedText } from './facts.mjs';
import { loadRegistry } from './registry.mjs';
import { jsonForScript } from './safe-json.mjs';
import { addCommand, describeRequires, hubRef, installFollowUp, liveCommand, remixCommand, runCommand } from './commands.mjs';
import { fixtureDataDir } from './test-fixture.mjs';

const fixture = async () => loadRegistry(await fixtureDataDir(), { warn: () => {} }).registry;
const byRef = (registry, ref) => registry.entries.find((entry) => entry.ref === ref);

test('"—" when a count is 0 or missing; never an invented number', () => {
  assert.equal(countText(0), '—');
  assert.equal(countText(undefined), '—');
  assert.equal(countText(Number.NaN), '—');
  assert.equal(countText(7), '7');
  assert.equal(formatCount(1234), '1.2k');
  assert.equal(formatCount(56_789), '56k');
  assert.equal(formatCount(2_500_000), '2.5M');
  assert.equal(sparkline(new Array(30).fill(0)), null);
  assert.equal(sparkline([0, 2, 1]).points.split(' ').length, 3);
});

test('the fixture: an unranked entry with no installs reads "—"; the others carry their counts', async () => {
  const registry = await fixture();
  const notes = byRef(registry, 'sam-dev/notes-tools');
  assert.equal(countText(notes.installs30d), '—');
  assert.equal(countText(notes.opens30d), '—');
  assert.equal(unrankedText(notes), 'Not ranked: quality');
  assert.equal(unrankedText(byRef(registry, 'future-agi/first-agent')), null);
  assert.equal(countText(byRef(registry, 'future-agi/first-agent').installs30d), '117');
});

test("the fixture's confirmed disclosure renders as a summary and five labelled lines", async () => {
  const registry = await fixture();
  const view = disclosureOf(byRef(registry, 'acme-labs/csv-answers').latest.disclosure);
  assert.match(view.summary, /^Derived from future-agi\/first-agent\./);
  assert.deepEqual(view.parts.map((p) => p.label), ['Network', 'Files', 'Shell', 'Keeps running', 'Credentials']);
  assert.match(view.parts.find((p) => p.key === 'shell').text, /wc -l/);
  assert.equal(disclosureOf(null), null);
});

test('"Derived from" and one level of remixes come from remixOf', async () => {
  const registry = await fixture();
  const listed = new Set(registry.entries.map((entry) => entry.ref));
  assert.deepEqual(derivedFrom(byRef(registry, 'acme-labs/csv-answers'), listed), { ref: 'future-agi/first-agent', version: '1.0.0', href: '/hub/future-agi/first-agent' });
  assert.equal(derivedFrom(byRef(registry, 'future-agi/first-agent'), listed), null);
  assert.deepEqual(remixesOf(registry.entries, 'future-agi/first-agent').map((entry) => entry.ref), ['acme-labs/csv-answers']);
  assert.equal(derivedFrom({ remixOf: 'gone/away@1.0.0' }, listed).href, null);
});

test('evidence: the reviewed version and digest, then each check titled from the rules', async () => {
  const registry = await fixture();
  const e = evidenceOf(byRef(registry, 'acme-labs/csv-answers'), registry.rules);
  assert.equal(e.approved, 'Oct 13, 2026');
  assert.equal(e.version, '1.0.1');
  assert.match(e.digest, /^sha256:[0-9a-f]{8}$/);
  assert.equal(e.commit, null);
  assert.equal(e.omega, '881b05b');
  assert.equal(e.networkOff, true);
  assert.equal(e.flagsReviewed, 1);
  assert.deepEqual(e.steps.slice(0, 2).map((s) => s.title), ['Unpack', 'Manifest and format']);
  assert.equal(e.steps.find((s) => s.id === 'static-scan').statusText, 'Flagged, reviewed');
  assert.equal(evidenceOf(byRef(registry, 'future-agi/first-agent'), registry.rules).commit, '881b05b');
});

test('"Checked live" stamps are shown for Official entries only', async () => {
  const registry = await fixture();
  const official = byRef(registry, 'future-agi/first-agent');
  assert.deepEqual(liveChecks(official), [{ model: 'openai:gpt-4o-mini', date: 'Oct 9, 2026' }]);
  assert.deepEqual(liveChecks({ ...official, tier: 'verified' }), []);
});

test('tiers, dates, digests, tombstones', () => {
  assert.equal(tierLabel('official'), 'Official');
  assert.equal(tierLabel('verified'), 'Verified publisher');
  assert.equal(tierLabel('community'), 'Community reviewed');
  assert.equal(tierLabel('anything-else'), 'Community reviewed');
  assert.equal(shortDate('2026-01-05T00:00:00Z'), 'Jan 5, 2026');
  assert.equal(shortDate(null), '');
  assert.equal(shortDigest('sha256:ABCDEF0123456789'), 'sha256:abcdef01');
  assert.equal(tombstoneText({ category: 'security issue', at: '2026-10-13T16:00:00Z' }), 'Removed by Future AGI: security issue · Oct 13, 2026');
  assert.equal(tombstoneText({ category: "publisher's request", at: null }), "Removed at the publisher's request");
});

test('inline JSON cannot end its script element', () => {
  const text = jsonForScript({ readme: '</script><script>alert(1)</script> & \u2028' });
  assert.doesNotMatch(text, /<|>|&|\u2028/);
  assert.equal(JSON.parse(text).readme, '</script><script>alert(1)</script> & \u2028');
});

test('commands use the registry reference hub:publisher/name', () => {
  assert.equal(hubRef('future-agi/first-agent', '1.0.0'), 'hub:future-agi/first-agent@1.0.0');
  const registry = 'https://registry.example/v1';
  assert.equal(addCommand('future-agi/first-agent', '1.0.0', registry), `omega hub add hub:future-agi/first-agent@1.0.0 --registry ${registry}`);
  assert.equal(runCommand('future-agi/first-agent', '1.0.0', registry), `omega hub run hub:future-agi/first-agent@1.0.0 --registry ${registry}`);
  assert.equal(liveCommand('a/bb', '1.0.0', 'openai:gpt-4o-mini', registry), `omega hub run hub:a/bb@1.0.0 --live openai:gpt-4o-mini --registry ${registry}`);
  assert.equal(remixCommand('future-agi/first-agent', '1.0.0', registry), `omega hub new my-first-agent --from hub:future-agi/first-agent@1.0.0 --registry ${registry}`);
  assert.deepEqual(describeRequires({ node: '>=22.13', playwright: true, bins: ['omega'] }), ['Node 22.13 or later', 'Playwright Chromium', 'omega on your PATH']);
  assert.match(installFollowUp({ id: 'p', install: { mcp: { name: 'notes' } } }).commands[0], /omega mcp get notes/);
  assert.equal(installFollowUp({ id: 'p', install: null }), null);
});
