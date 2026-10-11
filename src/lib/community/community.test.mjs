import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONFIG, httpsUrl, normalizeConfig, resolveDiscussionsOn, upcomingEvents } from './config.mjs';
import { latestChanges } from './changelog.mjs';
import { filterContributors, parseContributors } from './contributors.mjs';
import { buildDoors, resolveDoor } from './doors.mjs';
import { makeLinker } from './links.mjs';
import { pickShowcase } from './showcase.mjs';
import { copy } from './copy.mjs';
import { kindLabel, kindPlural } from '../hub/kinds.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

test('config: absent or junk input falls back to the default, nothing renders', () => {
  for (const raw of [undefined, null, 'x', 5, {}]) {
    const c = normalizeConfig(raw);
    assert.equal(c.public, false);
    assert.equal(c.chat, null);
    assert.deepEqual([c.social, c.events, c.programs], [[], [], []]);
    assert.equal(c.roadmap, null);
    assert.equal(c.officeHours, null);
    assert.equal(c.newsletter, null);
    assert.equal(c.conduct.email, DEFAULT_CONFIG.conduct.email);
  }
});

test('config: https only, placeholder words and bad dates are dropped', () => {
  assert.equal(httpsUrl('https://discord.gg/x'), 'https://discord.gg/x');
  for (const bad of ['http://a.com', 'javascript:alert(1)', 'https://example.com/x', 'not a url', 'https://a.com/tbd', 5, null]) assert.equal(httpsUrl(bad), null);
  const c = normalizeConfig({
    chat: { name: 'Discord', url: 'http://insecure.test' },
    social: [{ name: 'X', url: 'https://x.com/a' }, { name: 'Bad', url: 'ftp://a' }],
    events: [{ title: 'Launch', date: '2026-11-01', where: 'Online', url: 'https://a.com/e' }, { title: 'Nodate', date: 'soon', where: 'Online', url: 'https://a.com/e' }, { title: 'TBD talk', date: '2026-11-02', where: 'TBD', url: 'https://a.com/e' }],
    programs: [{ name: 'P', summary: 'coming soon', url: 'https://a.com/p' }],
    officeHours: { cadence: 'Fridays', url: 'https://a.com/o' }
  });
  assert.equal(c.chat, null);
  assert.deepEqual(c.social.map((s) => s.name), ['X']);
  assert.deepEqual(c.events.map((e) => e.title), ['Launch']);
  assert.deepEqual(c.programs, []);
  assert.equal(c.officeHours.cadence, 'Fridays');
});

test('config: a valid chat shows and only public === true opens GitHub', () => {
  const c = normalizeConfig({ public: 'yes', chat: { name: 'Discord', url: 'https://discord.gg/abc' } });
  assert.equal(c.public, false);
  assert.deepEqual(c.chat, { name: 'Discord', url: 'https://discord.gg/abc' });
});

test('events: past dates are dropped, today stays, soonest first', () => {
  const events = ['2026-10-01', '2026-10-11', '2026-12-01', '2026-11-01'].map((date) => ({ title: date, date, where: 'x', url: 'https://a.com' }));
  const now = Date.parse('2026-10-11T18:00:00Z');
  assert.deepEqual(upcomingEvents(events, now).map((e) => e.date), ['2026-10-11', '2026-11-01', '2026-12-01']);
  assert.deepEqual(upcomingEvents([], now), []);
});

test('discussions switch: env overrides, else the config decides', () => {
  const closed = normalizeConfig({});
  const open = normalizeConfig({ public: true });
  assert.equal(resolveDiscussionsOn(closed, undefined), false);
  assert.equal(resolveDiscussionsOn(open, undefined), true);
  assert.equal(resolveDiscussionsOn(closed, 'on'), true);
  assert.equal(resolveDiscussionsOn(open, 'off'), false);
});

test('changelog: newest Highlights week and its first three bold leads', () => {
  const source = readFileSync(path.join(here, 'fixtures/changelog.md'), 'utf8');
  assert.deepEqual(latestChanges(source), {
    week: '2026-09-21',
    titles: ['Options documented field by field', 'A handoff that needs approval is no longer routed by app.run', 'Third change']
  });
  assert.equal(latestChanges(source, 1).titles.length, 1);
});

test('changelog: a shape it does not know returns null', () => {
  for (const bad of ['', undefined, null, '## Highlights\n\nnothing', '## Highlights\n### Week of soon\n- **x**', '### Week of 2026-09-21\n- **x**']) assert.equal(latestChanges(bad), null);
});

test('contributors: bots, anonymous and duplicates are removed; ranked by commits', () => {
  const people = filterContributors([
    { login: 'ann', contributions: 3, type: 'User' }, { login: 'dependabot[bot]', contributions: 99, type: 'Bot' },
    { login: 'github-actions[bot]', contributions: 50, type: 'User' }, { name: 'anon', type: 'Anonymous', contributions: 7 },
    { login: 'Bo', contributions: 9, type: 'User' }, { login: 'ANN', contributions: 1, type: 'User' }, { login: 'bad login!', contributions: 1 }, null
  ]);
  assert.deepEqual(people.map((p) => p.login), ['Bo', 'ann']);
  assert.deepEqual(filterContributors(undefined), []);
});

test('contributors: an unavailable or empty file means no wall', () => {
  assert.equal(parseContributors(undefined), null);
  assert.equal(parseContributors({ unavailable: 'no GITHUB_TOKEN' }), null);
  assert.equal(parseContributors({ people: [] }), null);
  assert.equal(parseContributors({ people: [{ login: 'a', contributions: 1 }], fetchedAt: '2026-10-11T00:00:00Z' }).people.length, 1);
});

test('doors: while private no door links to GitHub and none is dead', () => {
  const config = normalizeConfig({});
  const known = (href) => ['/docs/omega/help/get-help', '/docs/omega/contributing', '/docs/omega/contributing/security', '/docs/omega/help/changelog'].includes(href);
  for (const door of buildDoors(config)) {
    const to = resolveDoor(door, { on: false, known });
    if (to) { assert.ok(!to.href.startsWith('https://github.com'), door.id); assert.ok(to.href.startsWith('/'), door.id); }
  }
  const ask = resolveDoor(buildDoors(config).find((d) => d.id === 'ask'), { on: false, known });
  assert.equal(ask.gated, true);
  assert.equal(ask.href, '/docs/omega/help/get-help');
  const share = resolveDoor(buildDoors(config).find((d) => d.id === 'share'), { on: false, known });
  assert.equal(share.href, '/hub/submit');
  assert.equal(resolveDoor(buildDoors(config).find((d) => d.id === 'docs'), { on: false, known: () => false }), null);
});

test('doors: once public the GitHub doors point at the configured categories', () => {
  const config = normalizeConfig({ public: true, discussions: { qa: 'help' } });
  const doors = buildDoors(config);
  const to = (id) => resolveDoor(doors.find((d) => d.id === id), { on: true, known: () => false });
  assert.equal(to('ask').href, 'https://github.com/future-agi/omega/discussions/categories/help');
  assert.equal(to('ask').external, true);
  assert.equal(to('bug').href, 'https://github.com/future-agi/omega/issues/new?template=bug_report.yml');
  assert.equal(to('idea').href, 'https://github.com/future-agi/omega/discussions/categories/ideas');
  assert.equal(to('security'), null);
});

test('linker: docs page, else GitHub file when public, else nothing', () => {
  const known = (h) => h === '/docs/omega/contributing/governance';
  const closed = makeLinker({ on: false, known, repoUrl: 'https://github.com/future-agi/omega' });
  const open = makeLinker({ on: true, known: () => false, repoUrl: 'https://github.com/future-agi/omega' });
  assert.equal(closed.pick(['/docs/omega/contributing/governance'], 'GOVERNANCE.md').href, '/docs/omega/contributing/governance');
  assert.equal(closed.pick(['/docs/omega/contributing/code-of-conduct'], 'CODE_OF_CONDUCT.md'), null);
  assert.equal(closed.github('pulls'), undefined);
  assert.equal(open.pick([], 'LICENSE').href, 'https://github.com/future-agi/omega/blob/dev/LICENSE');
  assert.equal(open.github('pulls'), 'https://github.com/future-agi/omega/pulls');
});

test('showcase: picks first, then newest, no repeats, capped', () => {
  const e = (id, added, featured = null) => ({ id, added, featured });
  const list = [e('a', '2026-01-01'), e('b', '2026-03-01'), e('c', '2026-02-01', { week: '2026-02-02', why: 'x' }), e('d', '2026-04-01')];
  assert.deepEqual(pickShowcase(list, 3).map((x) => x.id), ['c', 'd', 'b']);
  assert.equal(pickShowcase(list, 10).length, 4);
  assert.deepEqual(pickShowcase([], 6), []);
});

test('kind labels: MCP stays an acronym', () => {
  assert.equal(kindLabel('mcp'), 'MCP server');
  assert.equal(kindPlural('mcp'), 'MCP servers');
  assert.equal(kindLabel('app'), 'App');
  assert.equal(kindPlural('workflow'), 'Workflows');
  assert.equal(kindLabel('widget'), 'Widget');
});

test('copy: prelaunch wording exists only when GitHub is closed', () => {
  assert.match(copy(false).submitWhere, /opens to the public soon/);
  assert.equal(copy(true).submitWhere, null);
  assert.equal(copy(true).submitRules, null);
  assert.equal(copy(false).makersLead(false), 'Sorted by number of entries.');
  assert.equal(copy(true).makersLead(true), 'Sorted by thumbs up in the last 30 days.');
});

/** Drops balanced {expressions}; what is left is markup text and tags. */
function dropExpressions(source) {
  let depth = 0;
  let out = '';
  for (const ch of source) {
    if (ch === '{') depth += 1;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0) out += ch;
  }
  return out;
}

/** Text a reader sees in an .astro template: no frontmatter, style, script, expressions or tags. */
function visibleText(source) {
  const markup = source.replace(/^---[\s\S]*?\n---/, '').replace(/<(style|script)[\s\S]*?<\/\1>/g, '');
  return dropExpressions(markup).replace(/<[^>]*>/g, ' ');
}

test('no literal digits in community templates (numbers come from data)', () => {
  const root = path.join(here, '..', '..');
  const files = [path.join(root, 'pages', 'community.astro'), ...readdirSync(path.join(root, 'components', 'community')).map((f) => path.join(root, 'components', 'community', f))];
  for (const file of files) {
    const text = visibleText(readFileSync(file, 'utf8'));
    assert.doesNotMatch(text, /\d/, `${path.basename(file)} has a literal digit in visible text: ${text.match(/.{0,30}\d.{0,30}/)?.[0]}`);
  }
});

test('no literal digits in the copy and track text either, except commands', () => {
  const words = JSON.stringify(copy(false)) + JSON.stringify(copy(true));
  assert.doesNotMatch(words, /\d/);
});
