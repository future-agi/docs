import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { convertBody, newStats } from './convert.mjs';
import { distribution, newNpmStats, npmNames, publishedSpecifier, rewriteNpmSpecifiers } from './npm-specifiers.mjs';
import { sourceFences } from './provenance.mjs';

const forms = [
  ['named import', "import { tool } from '@omega/core';", "import { tool } from '@future-agi/omega-core';"],
  ['default import', 'import Omega from "@omega/sdk";', 'import Omega from "@future-agi/omega-sdk";'],
  ['namespace import', "import * as core from '@omega/core';", "import * as core from '@future-agi/omega-core';"],
  ['side-effect import', "import '@omega/core';", "import '@future-agi/omega-core';"],
  ['multiline import', "import {\n  tool,\n  agent\n} from\n  '@omega/core';", "import {\n  tool,\n  agent\n} from\n  '@future-agi/omega-core';"],
  ['type import', "import type { Tool } from '@omega/core';", "import type { Tool } from '@future-agi/omega-core';"],
  ['inline type import', "import { type Tool, tool } from '@omega/core';", "import { type Tool, tool } from '@future-agi/omega-core';"],
  ['require', "const core = require('@omega/core');", "const core = require('@future-agi/omega-core');"],
  ['dynamic import', "const core = await import('@omega/core');", "const core = await import('@future-agi/omega-core');"],
  ['type expression', "type Tool = import('@omega/core').Tool;", "type Tool = import('@future-agi/omega-core').Tool;"],
  ['type query', "type API = typeof import('@omega/sdk');", "type API = typeof import('@future-agi/omega-sdk');"],
  ['import equals', "import core = require('@omega/core');", "import core = require('@future-agi/omega-core');"],
  ['re-export', "export { tool } from '@omega/core';", "export { tool } from '@future-agi/omega-core';"],
  ['export all', "export * from '@omega/core/testing';", "export * from '@future-agi/omega-core/testing';"],
  ['comment spacing', "const core = require(/* use core */ '@omega/core');", "const core = require(/* use core */ '@future-agi/omega-core');"],
  ['subpath', "import { x } from '@omega/memory/backends';", "import { x } from '@future-agi/omega-memory/backends';"],
  ['CLI exception', "import '@omega/cli';", "import '@future-agi/omega';"],
  ['literal dynamic template', 'await import(`@omega/core`);', 'await import(`@future-agi/omega-core`);']
];
for (const [label, before, after] of forms) {
  test(`${label}: change only the module specifier bytes`, () => {
    const stats = newNpmStats();
    assert.equal(rewriteNpmSpecifiers(before, { stats }), after);
    assert.equal(stats.rewritten, 1);
    assert.deepEqual(stats.unmapped, []);
    assert.equal(rewriteNpmSpecifiers(after), after);
  });
}

test('map is restricted to the recorded ship list; docs home names agree', () => {
  assert.equal(npmNames.size, distribution.ship.libraries.length + 1);
  for (const name of distribution.ship.libraries) {
    assert.equal(publishedSpecifier(name), '@future-agi/omega-' + name.slice('@omega/'.length));
  }
  assert.equal(publishedSpecifier('@omega/cli/bin'), '@future-agi/omega/bin');
  assert.equal(publishedSpecifier('@omega/core-extra'), null);
  assert.equal(publishedSpecifier('@omega/computer-use-provider'), null);
  assert.equal(publishedSpecifier('@other/core'), '@other/core');
  const config = JSON.parse(readFileSync(new URL('../../reference/reference.config.json', import.meta.url), 'utf8'));
  assert.deepEqual(config.homeNames['typescript:omega'], [npmNames.get('@omega/core'), npmNames.get('@omega/sdk')]);
});

test('UNMAPPED examples are retained and reported with page and example line', () => {
  const before = "// keep unknown packages visible\nimport { x } from '@omega/computer-use-provider';\nrequire('@omega/unknown/subpath');";
  const stats = newNpmStats();
  assert.equal(rewriteNpmSpecifiers(before, { stats, page: 'integrations/tools' }), before);
  assert.equal(stats.rewritten, 0);
  assert.deepEqual(stats.unmapped, [
    { page: 'integrations/tools', line: 2, specifier: '@omega/computer-use-provider' },
    { page: 'integrations/tools', line: 3, specifier: '@omega/unknown/subpath' }
  ]);
});

test('comments, ordinary strings, interpolated imports and other scopes are not rewritten', () => {
  const before = [
    "// import { tool } from '@omega/core';",
    "/* require('@omega/core') */",
    'const text = "import x from \'@omega/core\'";',
    'const shell = "npm install @omega/core";',
    "const name = '@omega/core';",
    "const re = /require('could be anything')/;",
    'import(`@omega/${name}`);',
    "loader.require('@omega/core');",
    "import { x } from '@another/core';"
  ].join('\n');
  assert.equal(rewriteNpmSpecifiers(before), before);
});

test('only JS and TS code fences change; prose, JSON, and shell install examples stay byte-identical', () => {
  const lines = [
    'Use `@omega/core`. Do not npm install @omega/core.',
    '```sh', 'npm install @omega/core', "node -e \"require('@omega/core')\"", '```',
    '```json', '{"dependencies":{"@omega/core":"workspace:*"}}', '```',
    '```ts', ...forms.map(([, before]) => before), '```',
    '```ts', '```'
  ];
  const stats = newStats();
  const out = convertBody(lines, { rewriteLink: (href) => href, stats });
  const expected = lines.slice(0, 9).concat(forms.map(([, , after]) => after), ['```', '```ts', '```']);
  assert.equal(out.join('\n'), expected.join('\n'));
  assert.equal(stats.npmNames.rewritten, forms.length);
});

test('converter reports UNMAPPED once both with paired provenance and with fallback', () => {
  const lines = ['```ts', "import '@omega/computer-use-provider';", "import '@omega/core';", '```'];
  for (const fences of [null, sourceFences(lines.join('\n')), []]) {
    const stats = newStats();
    const out = convertBody(lines, { rewriteLink: (href) => href, stats, page: 'example', sourceFences: fences });
    assert.match(out.join('\n'), /import '@future-agi\/omega-core'/);
    assert.match(out.join('\n'), /import '@omega\/computer-use-provider'/);
    assert.equal(stats.npmNames.rewritten, 1);
    assert.deepEqual(stats.npmNames.unmapped, [{ page: 'example', line: 1, specifier: '@omega/computer-use-provider' }]);
  }
});

test('JSX/TSX examples, multiple replacements, and unlabelled fences work', () => {
  const code = "import { Tool } from '@omega/core';\nconst app = <Tool />;\nimport '@omega/sdk';";
  for (const language of ['jsx', 'tsx', 'js', 'javascript', 'ts', 'typescript', 'mjs', 'cjs', 'mts', 'cts', '']) {
    const stats = newNpmStats();
    assert.equal(rewriteNpmSpecifiers(code, { language, stats }), code.replace('@omega/core', '@future-agi/omega-core').replace('@omega/sdk', '@future-agi/omega-sdk'));
    assert.equal(stats.rewritten, 2);
  }
});
