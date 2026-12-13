import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { anchorMapFor } from './headings.mjs';
import {
  classifyRemaining,
  comment,
  describeNameReport,
  distribution,
  isVerbatimSourceFence,
  mapPackageNames,
  mapPackageNamesDeep,
  newNameReport,
  npmNames
} from './npm-names.mjs';
import { mapCheckoutNames } from './npm-checkout.mjs';
import { metaDescription } from './page-meta.mjs';
import { dropLeadParagraph } from './twin.mjs';

const CORE = '@future-agi/omega-core';
const CLI = '@future-agi/omega';

const forms = [
  ['named import', "import { tool } from '@omega/core';", `import { tool } from '${CORE}';`],
  ['default import', 'import Omega from "@omega/sdk";', 'import Omega from "@future-agi/omega-sdk";'],
  ['namespace import', "import * as core from '@omega/core';", `import * as core from '${CORE}';`],
  ['side-effect import', "import '@omega/core';", `import '${CORE}';`],
  ['multiline import', "import {\n  tool,\n  agent\n} from\n  '@omega/core';", `import {\n  tool,\n  agent\n} from\n  '${CORE}';`],
  ['type import', "import type { Tool } from '@omega/core';", `import type { Tool } from '${CORE}';`],
  ['inline type import', "import { type Tool, tool } from '@omega/core';", `import { type Tool, tool } from '${CORE}';`],
  ['require', "const core = require('@omega/core');", `const core = require('${CORE}');`],
  ['dynamic import', "const core = await import('@omega/core');", `const core = await import('${CORE}');`],
  ['template-literal dynamic import', 'await import(`@omega/core`);', `await import(\`${CORE}\`);`],
  ['type expression', "type Tool = import('@omega/core').Tool;", `type Tool = import('${CORE}').Tool;`],
  ['import equals', "import core = require('@omega/core');", `import core = require('${CORE}');`],
  ['re-export', "export { tool } from '@omega/core';", `export { tool } from '${CORE}';`],
  ['export all with a subpath', "export * from '@omega/core/testing';", `export * from '${CORE}/testing';`],
  ['subpath', "import { x } from '@omega/memory/backends';", "import { x } from '@future-agi/omega-memory/backends';"],
  ['the CLI is @future-agi/omega', "import '@omega/cli';", `import '${CLI}';`],
  ['the CLI with a subpath', "import '@omega/cli/bin';", `import '${CLI}/bin';`],
  ['a comment', '// uses @omega/core for the agent', `// uses ${CORE} for the agent`]
];
for (const [label, before, after] of forms) {
  test(`specifier form, ${label}: only the package prefix changes`, () => {
    const report = newNameReport();
    assert.equal(mapPackageNames(before, { report }), after);
    assert.equal(report.mapped, 1);
    assert.equal(report.unmapped.size + report.scope.size + report.other.size, 0);
    assert.equal(mapPackageNames(after), after, 'idempotent');
  });
}

test('install commands: npm, pnpm, yarn and bun, with flags, versions and several packages', () => {
  const cases = [
    ['npm install @omega/core', `npm install ${CORE}`],
    ['npm i -D @omega/cli', `npm i -D ${CLI}`],
    ['npm install --save @omega/core @omega/memory', `npm install --save ${CORE} @future-agi/omega-memory`],
    ['pnpm add @omega/sdk', 'pnpm add @future-agi/omega-sdk'],
    ['yarn add @omega/core@^1.2.0', `yarn add ${CORE}@^1.2.0`],
    ['bun add @omega/cli@latest', `bun add ${CLI}@latest`],
    ['npx @omega/cli init', `npx ${CLI} init`],
    ['node_modules/@omega/core/dist/index.js', `node_modules/${CORE}/dist/index.js`]
  ];
  for (const [before, after] of cases) assert.equal(mapPackageNames(before), after, before);
  // A fenced shell block and the same words in prose are handled alike.
  const doc = ['Run `npm install @omega/core`, then:', '```sh', 'pnpm add @omega/core @omega/memory', '```'].join('\n');
  assert.equal(mapPackageNames(doc), ['Run `npm install ' + CORE + '`, then:', '```sh', `pnpm add ${CORE} @future-agi/omega-memory`, '```'].join('\n'));
});

test('inline code, prose punctuation, links, tables and headings', () => {
  const text = [
    '## `@omega/core` value exports',
    'Use `@omega/core`, `@omega/memory` and (@omega/sdk). It is @omega/core: see @omega/sdk.',
    'See [`@omega/memory`](/docs/omega/reference/packages/memory) and [@omega/sdk#OmegaClientOptions.timeout](#x).',
    '| Package | Role |',
    '| `@omega/gateway` | Routes models |'
  ].join('\n');
  const out = mapPackageNames(text);
  assert.equal(
    out,
    [
      '## `@future-agi/omega-core` value exports',
      'Use `@future-agi/omega-core`, `@future-agi/omega-memory` and (@future-agi/omega-sdk). It is @future-agi/omega-core: see @future-agi/omega-sdk.',
      'See [`@future-agi/omega-memory`](/docs/omega/reference/packages/memory) and [@future-agi/omega-sdk#OmegaClientOptions.timeout](#x).',
      '| Package | Role |',
      '| `@future-agi/omega-gateway` | Routes models |'
    ].join('\n')
  );
});

test('escape sequences in JSON and JS strings do not hide a package name', () => {
  assert.equal(mapPackageNames('"a\\n@omega/core\\tb @omega/sdk"'), `"a\\n${CORE}\\tb @future-agi/omega-sdk"`);
  assert.equal(mapPackageNames('"\\"@omega/core\\""'), `"\\"${CORE}\\""`);
});

test('reference metadata: package name, registry, import paths, signatures, readme and diagnostics', () => {
  const shard = {
    package: { id: 'typescript:omega-core', name: '@omega/core', registry: { kind: 'none', name: '@omega/core', published: false } },
    modules: [{ id: 'm', importPath: '@omega/core/framework', summary: 'Types for @omega/core' }],
    symbols: [{ id: 'typescript:omega-core/index/A', importPaths: ['@omega/core', '@omega/memory'], type: { text: 'import("@omega/core").A' }, source: { path: 'packages/core/src/a.ts' } }],
    readme: { markdown: '# @omega/core\n\n`npm install @omega/core`\n@omega/memory is below' },
    diagnostics: [{ message: '@omega/core re-exports it' }]
  };
  const report = newNameReport();
  const out = mapPackageNamesDeep(shard, { report, where: 'shard' });
  assert.equal(out.package.name, CORE);
  assert.equal(out.package.registry.name, CORE);
  assert.equal(out.modules[0].importPath, `${CORE}/framework`);
  assert.equal(out.modules[0].summary, `Types for ${CORE}`);
  assert.deepEqual(out.symbols[0].importPaths, [CORE, '@future-agi/omega-memory']);
  assert.equal(out.symbols[0].type.text, `import("${CORE}").A`);
  assert.equal(out.readme.markdown, `# ${CORE}\n\n\`npm install ${CORE}\`\n@future-agi/omega-memory is below`);
  assert.equal(out.diagnostics[0].message, `${CORE} re-exports it`);
  // Paths, ids and other fields are not package names: nothing else changes.
  assert.equal(out.package.id, shard.package.id);
  assert.equal(out.symbols[0].source.path, 'packages/core/src/a.ts');
  assert.notEqual(out, shard);
  assert.equal(shard.package.name, '@omega/core', 'the input is not modified');
  assert.equal(report.mapped, 11);
});

test('frontmatter: a description with an install command, and the meta description cut from the mapped text', () => {
  const lead =
    'Build Omega from source and check that it runs, before you start the quickstart. Nothing is on npm yet: every package is private. Run npm install @omega/core to see.';
  const mapped = mapPackageNames(lead);
  assert.match(mapped, /npm install @future-agi\/omega-core to see\.$/);
  assert.doesNotMatch(mapped, /@omega\//);
  const short = metaDescription(mapped.repeat(2));
  assert.ok(short === null || !/@omega\//.test(short));
});

test('the lead still matches the body once both are mapped, and not otherwise', () => {
  const lead = 'Import `@omega/core` to define an agent.';
  const body = 'Import `@omega/core` to define an agent.\n\n## Next\n';
  assert.equal(dropLeadParagraph(mapPackageNames(body), mapPackageNames(lead)).leadInBody, false);
  assert.match(dropLeadParagraph(mapPackageNames(body), mapPackageNames(lead)).description, /@future-agi\/omega-core/);
  assert.equal(dropLeadParagraph(mapPackageNames(body), mapPackageNames(lead)).body.trim(), '## Next');
  // Half-mapped input keeps the lead paragraph in the body: that is why the mapping runs on all of them.
  assert.match(dropLeadParagraph(mapPackageNames(body), lead).body, /Import/);
});

test('a heading that holds a package name keeps its incoming anchors', () => {
  const omegaHeadings = [
    { depth: 1, id: 'title', text: 'Packages' },
    { depth: 2, id: 'omegacore-value-exports', text: '`@omega/core` value exports' }
  ];
  const siteHeadings = [
    { depth: 2, slug: 'future-agiomega-core-value-exports', text: `${CORE} value exports` }
  ];
  const mapped = mapPackageNamesDeep(omegaHeadings);
  const { map } = anchorMapFor(mapped, siteHeadings);
  assert.equal(map.get('omegacore-value-exports'), 'future-agiomega-core-value-exports');
  // Without mapping Omega's heading text the anchor would no longer resolve.
  assert.equal(anchorMapFor(omegaHeadings, siteHeadings).map.has('omegacore-value-exports'), false);
});

test('the map is the recorded ship list; the docs home names agree', () => {
  assert.equal(npmNames.size, distribution.ship.libraries.length + 1);
  for (const name of distribution.ship.libraries) assert.equal(npmNames.get(name), `${distribution.names.npm}-${name.slice('@omega/'.length)}`);
  assert.equal(npmNames.get('@omega/cli'), '@future-agi/omega');
  assert.equal(distribution.names.npm, '@future-agi/omega');
  assert.match(distribution.decision, /ruling 711/);
  assert.deepEqual(distribution.thirdPartyHeld.npm, ['@omega/*']);
  const configUrl = new URL('../../reference/reference.config.json', import.meta.url);
  if (existsSync(configUrl)) {
    const config = JSON.parse(readFileSync(configUrl, 'utf8'));
    assert.deepEqual(config.homeNames['typescript:omega'], [npmNames.get('@omega/core'), npmNames.get('@omega/sdk')]);
  }
});

test('UNMAPPED: packages absent from ship get release wording and are reported with their place', () => {
  const text = [
    'import { createComputerUseAgent } from "@omega/computer-use-provider";',
    'build `@omega/hub`, `@omega/studio` and `@omega/agent-server` from source; `@omega/studio-protocol` ships.',
    '`@omega/core-extra` is not `@omega/core`.'
  ].join('\n');
  const report = newNameReport();
  const out = mapPackageNames(text, { report, where: 'integrations/tools/computer-use' });
  assert.match(out, /^import \{ createComputerUseAgent \} from "@omega\/computer-use-provider"; \/\/ checkout-only: built from packages\/computer-use-provider \(not published to npm in this release\)$/m);
  for (const name of ['hub', 'studio', 'agent-server', 'core-extra']) assert.ok(out.includes('`' + name + '`'));
  assert.match(out, /`@future-agi\/omega-studio-protocol` ships/);
  assert.equal(mapPackageNames(out), out, 'idempotent');
  assert.deepEqual([...report.unmapped.keys()].sort(), ['@omega/agent-server', '@omega/computer-use-provider', '@omega/core-extra', '@omega/hub', '@omega/studio']);
  assert.deepEqual([...report.unmapped.get('@omega/hub')], ['integrations/tools/computer-use']);
  assert.equal(report.mapped, 2);
  const lines = describeNameReport(report).join('\n');
  assert.match(lines, /UNPUBLISHED.*@omega\/hub on 1 place\(s\): integrations\/tools\/computer-use/);
});

test('scope mentions are described without implying npm coordinates; malformed names stay visible', () => {
  const text = 'Every `@omega/*` name, `@omega/...`, a bare @omega/ and `@omega/${name}` belong to the scope; also @omega/core-* and @omega/core_x.';
  const report = newNameReport();
  const out = mapPackageNames(text, { report, where: 'reference/index' });
  assert.match(out, /Omega workspace packages/);
  assert.match(out, /@omega\/core-\* and @omega\/core_x/);
  assert.doesNotMatch(out, /@omega\/(?:\*|\.\.\.|\$\{name\})/);
  assert.equal(report.mapped, 0);
  assert.equal(report.unmapped.size, 0);
  assert.ok(report.scope.has('@omega/*'));
  assert.ok(report.scope.has('@omega/...'));
  assert.ok(report.scope.has('@omega/'));
  assert.ok(report.scope.has('@omega/${name}'));
  assert.deepEqual(classifyRemaining('@omega/hub](/x)'), { kind: 'unmapped', key: '@omega/hub' });
  assert.deepEqual(classifyRemaining('@omega/*'), { kind: 'scope', key: '@omega/*' });
});

test('other scopes, published names and names glued to a word are not rewritten', () => {
  const text = '@other/core @future-agi/omega-core name@omega/core MY@omega/sdk @OMEGA/core';
  const report = newNameReport();
  assert.equal(mapPackageNames(text, { report }), text);
  assert.equal(report.mapped, 0);
  // The guard is case-insensitive and sees the glued names; they are listed, not hidden.
  assert.ok(report.other.has('@omega/core'));
  assert.ok(report.other.has('@omega/sdk'));
  assert.ok(report.other.has('@OMEGA/core'));
});

test('strings only: object keys, numbers and nulls are untouched', () => {
  const value = { '@omega/core': '@omega/core', list: ['@omega/sdk', 1, null, true], nested: { a: undefined } };
  assert.deepEqual(mapPackageNamesDeep(value), { '@omega/core': CORE, list: ['@future-agi/omega-sdk', 1, null, true], nested: { a: undefined } });
});

// Checkout names are not registry names. Deliberately use a directory unlike the package name.
const workspaceDirs = new Map([['@omega/core', 'packages/engine'], ['@omega/cli', 'packages/terminal'], ['@omega/sdk', 'packages/client']]);
const checkoutCases = [
  ['pnpm filter', 'pnpm --filter @omega/core build', 'pnpm --filter ./packages/engine build'],
  ['already mapped filter', `pnpm --filter ${CORE} test`, 'pnpm --filter ./packages/engine test'],
  ['quoted Docker dependency selector', 'RUN pnpm --filter "@omega/cli..." build', 'RUN pnpm --filter "./packages/terminal..." build'],
  ['multiple selectors', 'pnpm --filter=@omega/core --filter @omega/sdk build', 'pnpm --filter=./packages/engine --filter ./packages/client build'],
  ['soft-wrapped filter', 'Run `pnpm --filter\n@omega/core run build` first.', 'Run `pnpm --filter\n./packages/engine run build` first.'],
  ['already mapped soft-wrapped filter', `pnpm --filter\n${CORE} run build`, 'pnpm --filter\n./packages/engine run build'],
  ['indented soft-wrapped quoted dependency selector', 'pnpm --filter\n  "@omega/cli..." build', 'pnpm --filter\n  "./packages/terminal..." build'],
  ['soft-wrapped negated dependent selector', "pnpm --filter\n'!...@omega/core' test", "pnpm --filter\n'!..../packages/engine' test"],
  ['CRLF soft-wrapped filter', 'pnpm --filter\r\n\t@omega/sdk build', 'pnpm --filter\r\n\t./packages/client build'],
  ['mixed single-line and soft-wrapped selectors', 'pnpm --filter @omega/core --filter\n@omega/sdk build', 'pnpm --filter ./packages/engine --filter\n./packages/client build'],
  ['workspace specifier', '"@omega/core": "workspace:*"', '"packages/engine": "workspace:*"'],
  ['package manifest block', '```json title="package.json"\n{ "name": "@omega/core", "dependencies": { "@omega/sdk": "workspace:*" } }\n```', '```json title="package.json"\n{ "name": "packages/engine", "dependencies": { "packages/client": "workspace:*" } }\n```'],
  ['workspace globs', '```yaml title="pnpm-workspace.yaml"\npackages:\n  - "@omega/core"\n```', '```yaml title="pnpm-workspace.yaml"\npackages:\n  - "packages/engine"\n```'],
  ['repository paths', 'packages/@omega/core/src/index.ts', 'packages/engine/src/index.ts'],
  ['changeset summary, not a forged executable changeset', '"@omega/core": minor', '"packages/engine": minor # directory shown instead of the workspace package name'],
  ['error, explicitly abbreviated', "Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@omega/sdk'", 'Error [ERR_MODULE_NOT_FOUND]: Cannot find package [workspace name omitted; see packages/client]'],
  ['git tag, explicitly a description', 'git tag named `@omega/cli@<version>`', 'git tag named `[workspace name omitted; see packages/terminal]@<version>`'],
  ['checkout resolution', 'Inside the checkout, a file imports `@omega/core` by name.', 'Inside the checkout, a file imports the workspace package in `packages/engine` by its workspace name.']
];
for (const [context, before, after] of checkoutCases) {
  test(`checkout-local census: ${context}`, () => {
    assert.equal(mapPackageNames(before, { workspaceDirs }), after);
    assert.equal(mapPackageNames(after, { workspaceDirs }), after, 'idempotent');
  });
}

test('checkout error headings preserve incoming anchors when workspace names are omitted', () => {
  const oldId = 'error-err_module_not_found-cannot-find-package-future-agiomega-sdk';
  const text = "Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@future-agi/omega-sdk'";
  const expected = 'Error [ERR_MODULE_NOT_FOUND]: Cannot find package [workspace name omitted; see packages/client]';
  const headings = mapPackageNamesDeep([{ depth: 2, id: oldId, text }], { workspaceDirs });
  assert.equal(headings[0].id, oldId);
  assert.equal(headings[0].text, expected);
  const newId = 'error-err_module_not_found-cannot-find-package-workspace-name-omitted-see-packagesclient';
  assert.equal(anchorMapFor(headings, [{ depth: 2, slug: newId, text: expected }]).map.get(oldId), newId);
});

test('a checkout selector without a matching manifest fails instead of guessing a directory', () => {
  assert.throws(() => mapPackageNames('pnpm --filter @omega/new-package build', { workspaceDirs }), /workspace.*new-package|new-package.*workspace/i);
});

test('workspace directory reader derives paths from package manifests, not name suffixes', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { readWorkspaceDirs } = await import('./npm-names.mjs');
  const root = mkdtempSync(join(tmpdir(), 'omega-names-'));
  mkdirSync(join(root, 'packages/renamed'), { recursive: true });
  writeFileSync(join(root, 'packages/renamed/package.json'), JSON.stringify({ name: '@omega/core' }));
  assert.deepEqual([...readWorkspaceDirs(root)], [['@omega/core', 'packages/renamed']]);
});

test('unpublished rule follows ship, including future additions, and sidebar stays unscoped', () => {
  for (const name of ['hub', 'studio', 'agent-server', 'managed-runtime', 'computer-use-provider', 'new-unshipped']) {
    const full = `@omega/${name}`;
    assert.equal(npmNames.has(full), false);
    assert.equal(mapPackageNames(full), `the ${name} package, which is not published to npm in this release`);
    assert.equal(mapPackageNames(full, { context: 'sidebar' }), name);
    assert.equal(
      mapPackageNames(`import { x } from '${full}';`),
      `import { x } from '${full}'; // checkout-only: built from packages/${name} (not published to npm in this release)`
    );
    assert.equal(
      mapPackageNames(`- **Import:** \x60import { x } from "${full}"\x60.`),
      `- **Import:** \x60import { x } from "${full}"\x60 (checkout-only: built from \`packages/${name}\`, not published to npm in this release).`
    );
    const next = { ...distribution, ship: { ...distribution.ship, libraries: [...distribution.ship.libraries, full] } };
    assert.equal(mapPackageNames(full, { distribution: next }), `@future-agi/omega-${name}`);
    assert.equal(mapPackageNames(`import { x } from '${full}';`, { distribution: next }), `import { x } from '@future-agi/omega-${name}';`);
  }
});

test('scope references do not become fabricated directory names or npm commands', () => {
  assert.equal(mapPackageNames('Links live in `node_modules/@omega/`.'), 'Links live in `node_modules/`.');
  assert.equal(mapPackageNames('Do not `npm install @omega/...`.'), 'Do not `install from the Omega workspace scope`.');
});

test('an unpublished import never consumes an adjacent published declaration', () => {
  for (const specifier of ['@omega/core', '@future-agi/omega-core']) {
    const text = `import type { ModelProvider } from "${specifier}";\nimport { create } from "@omega/computer-use-provider";\nimport { local } from "./local.ts";`;
    const expected = 'import type { ModelProvider } from "@future-agi/omega-core";\nimport { create } from "@omega/computer-use-provider"; // checkout-only: built from packages/computer-use-provider (not published to npm in this release)\nimport { local } from "./local.ts";';
    assert.equal(mapPackageNames(text), expected);
    assert.equal(mapPackageNames(expected), expected, 'idempotent');
  }
});

test('unpublished multiline imports keep resolving checkout imports with checkout-only note', () => {
  const input = 'import {\n  a,\n  b\n} from "@omega/hub";\nconst n = 1;';
  const expected = 'import {\n  a,\n  b\n} from "@omega/hub"; // checkout-only: built from packages/hub (not published to npm in this release)\nconst n = 1;';
  assert.equal(mapPackageNames(input), expected);
  assert.equal(mapPackageNames(expected), expected, 'idempotent');
});

const phrase = (name) => `the ${name} package, which is not published to npm in this release`;
const contextCases = [
  ['title', '---\ntitle: "@omega/studio"\n---', '---\ntitle: "studio"\n---'],
  ['heading', '## `@omega/studio` exports\n\n@omega/studio runs.', '## `studio` exports\n\n' + phrase('studio') + ' runs.'],
  ['setext heading', '@omega/hub\n===\n\nUse @omega/hub.', 'hub\n===\n\nUse ' + phrase('hub') + '.'],
  ['code span', 'Use `@omega/studio` and ``@omega/hub``.', 'Use `studio` and ``hub``.'],
  ['table cell', '| @omega/studio | `@omega/hub` |\n\nUse @omega/studio.', '| studio | `hub` |\n\nUse ' + phrase('studio') + '.'],
  ['table without edge pipes', 'Package | Notes\n--- | ---\n@omega/studio | @omega/hub', 'Package | Notes\n--- | ---\nstudio | hub'],
  ['link text', 'See [@omega/studio](/studio) and [`@omega/hub`](/hub).', 'See [studio](/studio) and [`hub`](/hub).'],
  ['reference link text', 'See [@omega/studio][studio].', 'See [studio][studio].'],
  ['type reference', 'type Server = import("@omega/studio").Server;', 'type Server = import("studio").Server;'],
  ['specifier reference', 'See `@omega/studio/client` and `@omega/computer-use-provider#Options`.', 'See `studio/client` and `computer-use-provider#Options`.'],
  ['first prose mention', 'Use @omega/computer-use-provider.', 'Use ' + phrase('computer-use-provider') + '.'],
  ['later prose mention', 'Use @omega/studio. Then @omega/studio runs.\n\nUse @omega/hub; @omega/hub validates.', 'Use ' + phrase('studio') + '. Then studio runs.\n\nUse ' + phrase('hub') + '; hub validates.'],
  ['private sentence', '@omega/studio is `private: true`. Then @omega/studio runs.', 'studio is `private: true`. Then studio runs.'],
  ['not-published sentence', '@omega/hub is not\npublished to npm. Then @omega/hub validates.', 'hub is not\npublished to npm. Then hub validates.'],
  ['unrelated private catalog is not a disclosure', 'Use @omega/hub to publish a private catalog.', 'Use ' + phrase('hub') + ' to publish a private catalog.'],
  ['unrelated unpublished draft is not a disclosure', '@omega/hub validates a draft that is not published.', phrase('hub') + ' validates a draft that is not published.'],
  ['another package disclosure is not this package disclosure', '@omega/studio is private; use @omega/hub.', 'studio is private; use ' + phrase('hub') + '.'],
  ['separate sentence is not a disclosure', 'Other code is private. Use @omega/hub.', 'Other code is private. Use ' + phrase('hub') + '.'],
  ['import line', 'import { server } from "@omega/studio";', 'import { server } from "@omega/studio"; // checkout-only: built from packages/studio (not published to npm in this release)'],
  ['fenced code', '~~~ts\nconst name = "@omega/studio";\n~~~\n\nUse @omega/studio.', '~~~ts\nconst name = "studio";\n~~~\n\nUse ' + phrase('studio') + '.']
];
for (const [context, before, after] of contextCases) {
  test(`unpublished context rule: ${context}`, () => {
    assert.equal(mapPackageNames(before), after);
    assert.equal(mapPackageNames(after), after, 'idempotent');
  });
}

test('unpublished context rule: sidebar labels are bare and retain code formatting', () => {
  assert.equal(mapPackageNames('`@omega/computer-use-provider`', { context: 'sidebar' }), '`computer-use-provider`');
});

test('unpublished context rule: structured page titles and headings are not running prose', () => {
  const lead = 'Use @omega/studio.';
  const page = { title: '@omega/studio', lead, headings: [{ depth: 1, id: 'omegastudio', text: '@omega/studio' }], twin: '# @omega/studio\n\n' + lead + '\n\nThen @omega/studio runs.' };
  const out = mapPackageNamesDeep(page);
  assert.equal(out.title, 'studio');
  assert.equal(out.headings[0].text, 'studio');
  assert.equal(out.headings[0].id, 'omegastudio');
  assert.equal(out.lead, 'Use ' + phrase('studio') + '.');
  assert.equal(out.twin, '# studio\n\n' + out.lead + '\n\nThen studio runs.');
  assert.equal(mapPackageNamesDeep(page).lead, out.lead, 'each page starts a fresh prose state');
});

test('unpublished context rule: legacy generated wording is reclassified without touching import comments', () => {
  const input = ['---', 'title: "' + phrase('studio') + '"', '---', '',
    'Use `' + phrase('studio') + '`.', '', phrase('studio') + ' runs. Then ' + phrase('studio') + ' stops.', '',
    '`the computer-use provider package, which is not published to npm in this release`',
    '// the computer-use provider package is not published to npm in this release and is built from the omega repo'].join('\n');
  const expected = ['---', 'title: "studio"', '---', '', 'Use `studio`.', '',
    phrase('studio') + ' runs. Then studio stops.', '', '`computer-use-provider`',
    '// the computer-use provider package is not published to npm in this release and is built from the omega repo'].join('\n');
  assert.equal(mapPackageNames(input), expected);
  assert.equal(mapPackageNames(expected), expected);
});

test('unpublished context rule: direct type/specifier fields never become comments or prose', () => {
  const out = mapPackageNamesDeep({ importPath: '@omega/studio/tools', importPaths: ['@omega/hub'], type: { text: 'import("@omega/studio").Server' } });
  assert.deepEqual(out, { importPath: 'studio/tools', importPaths: ['hub'], type: { text: 'import("studio").Server' } });
});

test('registry installs and published imports stay public beside checkout advice', () => {
  const original = "**Fix.** For an application, run `npm install @future-agi/omega-core@0.1.0` and import from `@future-agi/omega-core`. To run the workspace example unchanged, keep your file inside the checkout, link the workspace package, or import `<checkout>/packages/core/dist/index.js` by absolute path.";
  const workspaceDirs = new Map([['@omega/core', 'packages/core']]);
  for (const manager of ['npm install', 'npm add', 'pnpm install', 'pnpm add', 'yarn install', 'yarn add', 'bun install', 'bun add']) {
    const input = original.replace('npm install', manager);
    assert.equal(mapPackageNames(input, { workspaceDirs }), input);
  }
  assert.equal(mapPackageNames('Run `pnpm add @future-agi/omega-core@0.1.0` inside the checkout; `@omega/core` resolves by name.', { workspaceDirs }),
    'Run `pnpm add @future-agi/omega-core@0.1.0` inside the checkout; `packages/core` resolves under their workspace names.');
});

test('preserves in-image node_modules/@omega/ paths, Install from npm prose, scope warnings, and checkout import paths', () => {
  const workspaceDirs = new Map([
    ['@omega/core', 'packages/core'],
    ['@omega/agent-server', 'packages/agent-server'],
    ['@omega/studio-adapter-bridge', 'packages/studio-adapter-bridge']
  ]);
  // In-image launcher paths must keep the real @omega/ scope inside node_modules/
  assert.equal(
    mapPackageNames('"command": ["node", "/srv/omega/node_modules/@omega/studio-adapter-bridge/dist/runtimes.js", "agent:answer"]', { workspaceDirs }),
    '"command": ["node", "/srv/omega/node_modules/@omega/studio-adapter-bridge/dist/runtimes.js", "agent:answer"]'
  );
  // Prose "Install `@future-agi/omega-core` from npm" must not become "Install `packages/core` from npm"
  assert.equal(
    mapPackageNames('Install `@future-agi/omega-core` from npm, or build it from the repository and use its workspace imports inside the checkout.', { workspaceDirs }),
    'Install `@future-agi/omega-core` from npm, or build it from the repository and use its workspace imports inside the checkout.'
  );
  // Scope warnings against the third-party @omega npm scope must stay literal
  assert.equal(
    mapPackageNames('The `@omega/` names in this repository are workspace names, not the names on npm.', { workspaceDirs }),
    'The `@omega/` names in this repository are workspace names, not the names on npm.'
  );
  assert.equal(
    mapPackageNames('Do not substitute unrelated `@omega/` registry packages.', { workspaceDirs }),
    'Do not substitute unrelated `@omega/` registry packages.'
  );
  // Unpublished imports/subpaths with workspaceDirs keep their real workspace specifier and carry a checkout-only label
  assert.equal(
    mapPackageNames('Import `startAgentServer` from `@omega/agent-server`.', { workspaceDirs }),
    'Import `startAgentServer` from `@omega/agent-server` (checkout-only workspace package in `packages/agent-server`).'
  );
  assert.equal(
    mapPackageNames('Imported from `@omega/studio-adapter-bridge/postgres-provision`.', { workspaceDirs }),
    'Imported from `@omega/studio-adapter-bridge/postgres-provision` (checkout-only workspace package in `packages/studio-adapter-bridge`).'
  );
  // Idempotent on re-application
  const once = mapPackageNames('Import `startAgentServer` from `@omega/agent-server`.', { workspaceDirs });
  assert.equal(mapPackageNames(once, { workspaceDirs }), once);
});

test('verbatim titled source blocks (Dockerfile, docker-compose.yml, .dockerignore) are never rewritten', () => {
  const dirs = new Map([
    ['@omega/cli', 'packages/cli'],
    ['@omega/memory', 'packages/memory'],
    ['@omega/computer-use-provider', 'packages/computer-use-provider']
  ]);
  const doc = [
    'Build `@omega/cli` with `pnpm --filter @omega/cli build` outside the Dockerfile.',
    '',
    '```dockerfile title="Dockerfile"',
    'RUN pnpm install --frozen-lockfile \\',
    ' && pnpm --filter "@omega/cli..." build',
    '```',
    '',
    '```yaml title="docker-compose.yml"',
    '  # The computer-use desktop (Xvfb, JWM, xdotool, scrot): started the way',
    '  # @omega/computer-use-provider starts it, with no network, read-only, as uid 1000.',
    '```',
    '',
    '```dockerfile title="examples/multinode/deploy/Dockerfile#L49-L101"',
    '# that dist re-exports @omega/memory through pnpm\'s node_modules symlinks.',
    '```'
  ].join('\n');

  assert.equal(isVerbatimSourceFence('```dockerfile title="Dockerfile"'), true);
  assert.equal(isVerbatimSourceFence('```yaml title="docker-compose.yml"'), true);
  assert.equal(isVerbatimSourceFence('```dockerfile title="examples/multinode/deploy/Dockerfile#L49-L101"'), true);
  assert.equal(isVerbatimSourceFence('```json title="package.json"'), false);

  const checkoutMapped = mapCheckoutNames(doc, { workspaceDirs: dirs, names: npmNames });
  assert.ok(checkoutMapped.includes('pnpm --filter ./packages/cli build'), 'prose outside titled Dockerfile maps');
  assert.ok(checkoutMapped.includes(' && pnpm --filter "@omega/cli..." build'), 'Dockerfile filter stays byte-for-byte intact');

  const fullyMapped = mapPackageNames(doc, { workspaceDirs: dirs });
  assert.ok(fullyMapped.includes('Build `@future-agi/omega` with `pnpm --filter ./packages/cli build` outside the Dockerfile.'));
  assert.ok(fullyMapped.includes(' && pnpm --filter "@omega/cli..." build'), 'Dockerfile filter preserved through mapPackageNames');
  assert.ok(fullyMapped.includes('  # @omega/computer-use-provider starts it, with no network, read-only, as uid 1000.'), 'docker-compose.yml comment preserved byte-for-byte');
  assert.ok(fullyMapped.includes("# that dist re-exports @omega/memory through pnpm's node_modules symlinks."), 'multinode Dockerfile preserved byte-for-byte');
  assert.equal(mapPackageNames(fullyMapped, { workspaceDirs: dirs }), fullyMapped, 'idempotent');
});

test('unpublished checkout imports emit resolving workspace specifiers with checkout-only note', () => {
  const dirs = new Map([
    ['@omega/computer-use-provider', 'packages/computer-use-provider'],
    ['@omega/studio', 'packages/studio']
  ]);
  assert.equal(
    comment('computer-use-provider', dirs),
    '// checkout-only: built from packages/computer-use-provider (not published to npm in this release)'
  );
  const code = [
    'import type { ModelProvider } from "@omega/core";',
    'import { createComputerUseAgent } from "@omega/computer-use-provider";',
    'const studio = await import("@omega/studio");',
    '- **Import:** `import { createComputerUseAgent } from "@omega/computer-use-provider"`.'
  ].join('\n');
  const out = mapPackageNames(code, { workspaceDirs: dirs });
  assert.equal(out, [
    'import type { ModelProvider } from "@future-agi/omega-core";',
    'import { createComputerUseAgent } from "@omega/computer-use-provider"; // checkout-only: built from packages/computer-use-provider (not published to npm in this release)',
    'const studio = await import("@omega/studio"); // checkout-only: built from packages/studio (not published to npm in this release)',
    '- **Import:** `import { createComputerUseAgent } from "@omega/computer-use-provider"` (checkout-only: built from `packages/computer-use-provider`, not published to npm in this release).'
  ].join('\n'));
  assert.equal(mapPackageNames(out, { workspaceDirs: dirs }), out, 'idempotent');
});

test('node_modules/@omega/* filesystem symlink paths are preserved verbatim', () => {
  const snippet = [
    'mkdir -p .omega/subagent-model-studio/node_modules/@omega',
    'ln -sfn "$(cd packages/core && pwd -P)" .omega/subagent-model-studio/node_modules/@omega/core'
  ].join('\n');
  const out = mapPackageNames(snippet);
  assert.ok(
    out.includes('node_modules/@omega/core'),
    `expected node_modules/@omega/core to stay intact, got:\n${out}`
  );
  assert.equal(mapPackageNames(out), out, 'idempotent');
});
