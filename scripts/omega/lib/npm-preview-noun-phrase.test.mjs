import assert from 'node:assert/strict';
import test from 'node:test';
import { mapPackageNames, npmNames, readWorkspaceDirs } from './npm-names.mjs';

// Read the source manifests when running the producer suite. Keep the current
// unpublished set as standalone fixtures, plus a future package to avoid a name-specific fix.
const workspaceDirs = process.env.OMEGA_REPO ? readWorkspaceDirs(process.env.OMEGA_REPO) : new Map([
  ['@omega/agent-server', 'packages/agent-server'],
  ['@omega/computer-use-provider', 'packages/computer-use-provider'],
  ['@omega/hub', 'packages/hub'],
  ['@omega/managed-client', 'packages/managed-client'],
  ['@omega/studio', 'packages/ui']
]);
workspaceDirs.set('@omega/future-preview-component', 'packages/future-preview-component');
const unpublished = [...workspaceDirs.keys()].filter((name) => !npmNames.has(name));
const page = (description, meta = description, body = '') => [
  '---', `description: ${JSON.stringify(description)}`,
  `metaDescription: ${JSON.stringify(meta)}`, '---', body
].join('\n');
const disclosure = ', which is not published to npm in this release';

for (const scoped of unpublished) {
  const name = scoped.slice('@omega/'.length);
  test(`${name}: reviewer noun-phrase reproducer in both preview fields`, () => {
    const input = page(`The ${name} package runs the desktop.`);
    const expected = page(`The ${name} package${disclosure}, runs the desktop.`);
    const out = mapPackageNames(input, { workspaceDirs });
    assert.equal(out, expected);
    assert.equal(mapPackageNames(out, { workspaceDirs }), out, 'recomposition is stable');
  });

  test(`${name}: existing determiners and package nouns are retained once`, () => {
    for (const token of [name, scoped]) {
      for (const [before, after] of [
        [`The ${token} runs.`, `The ${name} package${disclosure}, runs.`],
        [`${token} package runs.`, `The ${name} package${disclosure}, runs.`],
        [`Use the ${token} package.`, `Use the ${name} package${disclosure}.`],
        [`A ${token} package runs.`, `A ${name} package${disclosure}, runs.`],
        [`This ${token} package runs.`, `This ${name} package${disclosure}, runs.`],
        [`Use our ${token} package.`, `Use our ${name} package${disclosure}.`]
      ]) {
        const out = mapPackageNames(page(before), { workspaceDirs });
        assert.equal(out, page(after), before);
        assert.equal(mapPackageNames(out, { workspaceDirs }), out, `${before}: stable`);
      }
    }
  });

  test(`${name}: repeated and already disclosed preview mentions keep their noun phrases`, () => {
    const input = page(`The ${name} package runs. The ${name} package stops.`,
      `The ${name} package is not published separately.`, `Use ${scoped}.`);
    const expected = page(`The ${name} package${disclosure}, runs. The ${name} package stops.`,
      `The ${name} package is not published separately.`, `Use ${name}.`);
    const out = mapPackageNames(input, { workspaceDirs });
    assert.equal(out, expected);
    assert.equal(mapPackageNames(out, { workspaceDirs }), out);
  });
}

test('published coordinates and non-preview contexts retain their surrounding words', () => {
  assert.equal(mapPackageNames(page('The @omega/core package runs.')),
    page('The @future-agi/omega-core package runs.'));
  const input = '---\ntitle: "The @omega/managed-client package"\n---\n\n`The @omega/managed-client package`';
  assert.equal(mapPackageNames(input), input.replaceAll('@omega/managed-client', 'managed-client'));
  assert.equal(mapPackageNames('The @omega/managed-client package', { context: 'sidebar' }), 'The managed-client package');
});
