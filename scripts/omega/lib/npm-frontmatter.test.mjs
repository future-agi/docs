import assert from 'node:assert/strict';
import test from 'node:test';
import { distribution, mapPackageNames, mapPackageNamesDeep, npmNames } from './npm-names.mjs';
import { firstProse, metaDescription } from './page-meta.mjs';

const phrase = (name) => `the ${name} package, which is not published to npm in this release`;
const page = (description, meta, body = '@omega/studio runs again.') => [
  '---', 'title: "@omega/studio"', `description: ${JSON.stringify(description)}`,
  ...(meta === null ? [] : [`metaDescription: ${JSON.stringify(meta)}`]), '---', '', body
].join('\n');

test('frontmatter descriptions are first prose mentions, with an independent search preview', () => {
  const input = page('Use @omega/studio. Then @omega/studio runs.', 'Try @omega/studio. Then @omega/studio runs.');
  const expected = page(`Use ${phrase('studio')}. Then studio runs.`, `Try ${phrase('studio')}. Then studio runs.`, 'studio runs again.')
    .replace('title: "@omega/studio"', 'title: "studio"');
  assert.equal(mapPackageNames(input), expected);
  assert.equal(mapPackageNames(expected), expected, 'repeated composition is stable');
});

test('a disclosure in one frontmatter field never suppresses the other preview', () => {
  const input = page('@omega/studio is not published separately', 'Use @omega/studio.');
  const expected = page('studio is not published separately', `Use ${phrase('studio')}.`, 'studio runs again.')
    .replace('title: "@omega/studio"', 'title: "studio"');
  assert.equal(mapPackageNames(input), expected);
});

test('metaDescription alone does not consume the first visible page mention', () => {
  const input = page('A desktop integration.', 'Use @omega/studio.');
  const out = mapPackageNames(input);
  assert.ok(out.includes(`metaDescription: "Use ${phrase('studio')}."`));
  assert.ok(out.endsWith(`${phrase('studio')} runs again.`));
});

test('metadata that is not a description never consumes the first prose mention', () => {
  const input = '---\ntitle: "@omega/studio"\nsourcePath: "@omega/studio"\ndescription: "Use @omega/studio."\n---\n\n@omega/studio runs.';
  const out = mapPackageNames(input);
  assert.ok(out.includes('sourcePath: "studio"'));
  assert.ok(out.includes(`description: "Use ${phrase('studio')}."`));
  assert.ok(out.endsWith('studio runs.'));
});

test('bare preview names are manifest-driven for every unshipped package, including new ones', () => {
  const unshipped = ['hub', 'studio', 'agent-server', 'managed-runtime', 'computer-use-provider', 'new-unshipped'];
  const workspaceDirs = new Map(unshipped.map((name, i) => [`@omega/${name}`, `packages/component-${i}`]));
  for (const name of unshipped) {
    assert.equal(npmNames.has(`@omega/${name}`), false);
    const input = page(`Use ${name}. Then ${name} runs.`, `Try ${name}.`, `Use @omega/${name}.`);
    const out = mapPackageNames(input, { workspaceDirs });
    assert.ok(out.includes(`description: "Use ${phrase(name)}. Then ${name} runs."`), name);
    assert.ok(out.includes(`metaDescription: "Try ${phrase(name)}."`), name);
    assert.ok(out.endsWith(`Use ${name}.`), name);
    assert.equal(mapPackageNames(out, { workspaceDirs }), out, `${name} remains stable`);
    const next = { ...distribution, ship: { ...distribution.ship, libraries: [...distribution.ship.libraries, `@omega/${name}`] } };
    const published = mapPackageNames(page(`Use @omega/${name}.`, `Try @omega/${name}.`, ''), { workspaceDirs, distribution: next });
    assert.ok(published.includes(`description: "Use @future-agi/omega-${name}."`));
    assert.doesNotMatch(published, /not published/);
  }
});

test('the generated plain-text preview discloses an inline-code package at its first mention', () => {
  const name = 'computer-use-provider';
  const workspaceDirs = new Map([[`@omega/${name}`, 'packages/desktop']]);
  const source = '`@omega/computer-use-provider` runs the desktop as a Linux container with no network and drives it only through `docker exec`. Every action passes a policy before it runs and lands in a numbered session record.';
  const mapped = mapPackageNamesDeep({ title: 'Computer use', twin: source }, { workspaceDirs });
  // As in sync.mjs, the Markdown is mapped before the description loses code formatting.
  const description = firstProse(mapped.twin);
  const input = page(description, metaDescription(description), mapped.twin);
  const out = mapPackageNames(input, { workspaceDirs });
  const expected = description.replace(name, 'The ' + phrase(name).slice(4) + ',');
  assert.ok(out.includes(`description: ${JSON.stringify(expected)}`));
  assert.ok(out.includes(`metaDescription: ${JSON.stringify(metaDescription(description).replace(name, 'The ' + phrase(name).slice(4) + ','))}`));
  assert.ok(out.endsWith(mapped.twin), 'inline-code body remains a bare reference');
  assert.equal(mapPackageNames(out, { workspaceDirs }), out);
});

test('folded description prose shares page state but not metaDescription state', () => {
  const input = '---\ntitle: >\n  @omega/studio\ndescription: >-\n  Use @omega/studio.\n  Then @omega/studio runs.\nmetaDescription: |\n  Try @omega/studio.\n---\n\nUse @omega/studio.';
  const expected = `---\ntitle: >\n  studio\ndescription: >-\n  Use ${phrase('studio')}.\n  Then studio runs.\nmetaDescription: |\n  Try ${phrase('studio')}.\n---\n\nUse studio.`;
  assert.equal(mapPackageNames(input), expected);
});

test('bare preview matching preserves paths, compound names, and published coordinates', () => {
  const workspaceDirs = new Map([['@omega/hub', 'packages/catalog'], ['@omega/studio', 'packages/ui'], ['@omega/core', 'packages/engine']]);
  const description = 'See packages/studio, omega-hub/v1, https://example.com/hub and @future-agi/omega-core. Run omega hub list or omega studio. Do not change github or studio-ui. Use hub.';
  const out = mapPackageNames(page(description, null, ''), { workspaceDirs });
  assert.ok(out.includes(`description: ${JSON.stringify(description.replace('Use hub.', `Use ${phrase('hub')}.`))}`));
});
