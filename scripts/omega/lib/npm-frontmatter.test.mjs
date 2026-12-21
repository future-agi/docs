import assert from 'node:assert/strict';
import test from 'node:test';
import { distribution, mapPackageNames, mapPackageNamesDeep, npmNames } from './npm-names.mjs';
import { firstProse, metaDescription } from './page-meta.mjs';

const phrase = (name) => `the ${name} package, which is not published to npm in this release`;
const page = (description, meta, body = '@omega/managed-client runs again.') => [
  '---', 'title: "@omega/managed-client"', `description: ${JSON.stringify(description)}`,
  ...(meta === null ? [] : [`metaDescription: ${JSON.stringify(meta)}`]), '---', '', body
].join('\n');

test('frontmatter descriptions are first prose mentions, with an independent search preview', () => {
  const input = page('Use @omega/managed-client. Then @omega/managed-client runs.', 'Try @omega/managed-client. Then @omega/managed-client runs.');
  const expected = page(`Use ${phrase('managed-client')}. Then managed-client runs.`, `Try ${phrase('managed-client')}. Then managed-client runs.`, 'managed-client runs again.')
    .replace('title: "@omega/managed-client"', 'title: "managed-client"');
  assert.equal(mapPackageNames(input), expected);
  assert.equal(mapPackageNames(expected), expected, 'repeated composition is stable');
});

test('a disclosure in one frontmatter field never suppresses the other preview', () => {
  const input = page('@omega/managed-client is not published separately', 'Use @omega/managed-client.');
  const expected = page('managed-client is not published separately', `Use ${phrase('managed-client')}.`, 'managed-client runs again.')
    .replace('title: "@omega/managed-client"', 'title: "managed-client"');
  assert.equal(mapPackageNames(input), expected);
});

test('metaDescription alone does not consume the first visible page mention', () => {
  const input = page('A desktop integration.', 'Use @omega/managed-client.');
  const out = mapPackageNames(input);
  assert.ok(out.includes(`metaDescription: "Use ${phrase('managed-client')}."`));
  assert.ok(out.endsWith(`${phrase('managed-client')} runs again.`));
});

test('metadata that is not a description never consumes the first prose mention', () => {
  const input = '---\ntitle: "@omega/managed-client"\nsourcePath: "@omega/managed-client"\ndescription: "Use @omega/managed-client."\n---\n\n@omega/managed-client runs.';
  const out = mapPackageNames(input);
  assert.ok(out.includes('sourcePath: "managed-client"'));
  assert.ok(out.includes(`description: "Use ${phrase('managed-client')}."`));
  assert.ok(out.endsWith('managed-client runs.'));
});

test('bare preview names are manifest-driven for every unshipped package, including new ones', () => {
  const unshipped = ['managed-client', 'realtime-soniox-provider', 'managed-runtime', 'new-unshipped'];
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
  const name = 'realtime-soniox-provider';
  const workspaceDirs = new Map([[`@omega/${name}`, 'packages/desktop']]);
  const source = '`@omega/realtime-soniox-provider` runs the desktop as a Linux container with no network and drives it only through `docker exec`. Every action passes a policy before it runs and lands in a numbered session record.';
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
  const input = '---\ntitle: >\n  @omega/managed-client\ndescription: >-\n  Use @omega/managed-client.\n  Then @omega/managed-client runs.\nmetaDescription: |\n  Try @omega/managed-client.\n---\n\nUse @omega/managed-client.';
  const expected = `---\ntitle: >\n  managed-client\ndescription: >-\n  Use ${phrase('managed-client')}.\n  Then managed-client runs.\nmetaDescription: |\n  Try ${phrase('managed-client')}.\n---\n\nUse managed-client.`;
  assert.equal(mapPackageNames(input), expected);
});

test('bare preview matching preserves paths, compound names, and published coordinates', () => {
  const workspaceDirs = new Map([['@omega/realtime-soniox-provider', 'packages/soniox'], ['@omega/managed-client', 'packages/ui'], ['@omega/core', 'packages/engine']]);
  const description = 'See packages/managed-client, omega-realtime-soniox-provider/v1, https://example.com/managed-client and @future-agi/omega-core. Run omega managed-client list. Do not change unmanaged-client or managed-client-ui. Use realtime-soniox-provider.';
  const out = mapPackageNames(page(description, null, ''), { workspaceDirs });
  assert.ok(out.includes(`description: ${JSON.stringify(description.replace('Use realtime-soniox-provider.', `Use ${phrase('realtime-soniox-provider')}.`))}`));
});
