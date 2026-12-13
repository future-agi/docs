// Single-file, in-memory compilation/rendering: no build, server, browser or registry access.
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transform } from '@astrojs/compiler';
import { compile } from '@mdx-js/mdx';
import ts from 'typescript';
import { experimental_AstroContainer } from 'astro/container';
import { buildModel } from './reference/model.mjs';
import { viewFor, installOf } from './reference/page.mjs';
import { isPublished } from './reference/page-symbol.mjs';
import { isExcludedRoute } from './excluded-routes.mjs';
import { viteDocsTransform } from '../plugins/vite-docs-transform.mjs';

const pageURL = new URL('../pages/docs/integrations/omega.mdx', import.meta.url);
const componentURL = new URL('../components/docs/OmegaPublication.astro', import.meta.url);
const shardURL = new URL('../data/reference/typescript/omega-core.json', import.meta.url);
const publicationURL = new URL('./omega-publication.mjs', import.meta.url);
const cliURL = new URL('../data/reference/typescript/omega-cli.json', import.meta.url);
const cliOwnerURL = new URL('../data/reference/cli/omega.json', import.meta.url);
const page = readFileSync(pageURL, 'utf8');
const core = JSON.parse(readFileSync(shardURL, 'utf8'));
const publishedCore = { package: { ...core.package, name: '@future-agi/omega-core',
  install: 'npm install @future-agi/omega-core', registry: { kind: 'npm', name: '@future-agi/omega-core', published: true } } };
const forbidden = /\byet\b|withheld until|coming soon|pre-release/i;
let serial = 0;
const dataURL = (code) => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
async function publicationModule(receipt) {
  let code = readFileSync(publicationURL, 'utf8');
  for (const match of [...code.matchAll(/^import[^\n]*?from (['"])([^'"]+)\1/gm)]) {
    const target = new URL(match[2], publicationURL);
    const fixture = target.href === shardURL.href ? receipt
      : target.href === cliURL.href ? receipt?.cli
      : target.href === cliOwnerURL.href ? receipt?.cliOwner : null;
    const resolved = fixture
      ? 'data:application/json;base64,' + Buffer.from(JSON.stringify(fixture)).toString('base64')
      : target.href;
    code = code.replace(match[0], () => match[0].replace(/from (['"])([^'"]+)\1$/, () => `from ${JSON.stringify(resolved)}`));
  }
  return dataURL(code + `\n// isolated publication ${serial++}\n`);
}
async function component(url, receipt) {
  const result = await transform(readFileSync(url, 'utf8'), { filename: fileURLToPath(url), internalURL: 'astro/compiler-runtime', resultScopedSlot: true, renderScript: true });
  const errors = (result.diagnostics || []).filter((d) => d.severity === 1);
  assert.deepEqual(errors, [], 'Astro compilation errors');
  let code = ts.transpileModule(result.code, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true,
  } }).outputText;
  // Some existing compiler installations emit unused legacy metadata that Astro 5's
  // runtime no longer exports. Drop only that export in this in-memory harness;
  // the generated render function is unchanged. No dependency files are edited.
  if (code.includes('createMetadata as $$createMetadata')) {
    assert.equal(code.match(/\$\$metadata/g)?.length, 1);
    code = code.replace(', createMetadata as $$createMetadata', '')
      .replace(/^export const \$\$metadata = .*\n/m, '');
  }
  for (const match of [...code.matchAll(/^import\s[^\n]*?\sfrom\s*(["'])([^"']+)\1/gm)]) {
    const specifier = match[2];
    let resolved;
    if (specifier.startsWith('.')) {
      const target = new URL(specifier, url);
      if (target.href === shardURL.href && receipt) resolved = 'data:application/json;base64,' + Buffer.from(JSON.stringify(receipt)).toString('base64');
      else if (target.href === publicationURL.href) resolved = await publicationModule(receipt);
      else if (target.pathname.endsWith('.astro')) resolved = await compiledURL(target, receipt);
      else resolved = target.href;
    } else resolved = import.meta.resolve(specifier);
    code = code.replace(match[0], () => match[0].replace(/from\s*(["'])([^"']+)\1$/, () => `from ${JSON.stringify(resolved)}${specifier.endsWith('.json') ? ' with { type: "json" }' : ''}`));
  }
  return code + `\n// isolated render ${serial++}\n`;
}
async function compiledURL(url, receipt) {
  return 'data:text/javascript;base64,' + Buffer.from(await component(url, receipt)).toString('base64');
}
async function renderSection(section, receipt) {
  // Baseline exercises the actual old text instead of failing on a missing new file.
  if (!existsSync(componentURL)) return section === 'prerequisite'
    ? page.split('\n').find((line) => line.startsWith('- **Omega,'))
    : page.split('\n').find((line) => line.startsWith('The copyable package-import'));
  const { default: Component } = await import(await compiledURL(componentURL, receipt));
  const container = await experimental_AstroContainer.create();
  return container.renderToString(Component, { props: { section } });
}
const textOf = (html) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

for (const section of ['prerequisite', 'gateway']) {
  test(`${section}: absent receipt renders neutral text and a reachable platform path`, async () => {
    const html = await renderSection(section);
    assert.doesNotMatch(textOf(html), forbidden);
    assert.doesNotMatch(html, /npm (?:install|i)\b|pnpm add|yarn add|import \{/);
    assert.match(html, /\/docs\/command-center\/quickstart/);
    assert.equal(isExcludedRoute('/docs/command-center/quickstart'), false);
  });
  test(`${section}: published canonical receipt renders the package install/import path`, async () => {
    const html = await renderSection(section, publishedCore);
    assert.match(html, section === 'prerequisite' ? /npm install @future-agi\/omega-core/ : /import \{ chatCompletionsModel \}/);
    assert.match(html, /@future-agi\/omega-core/);
    assert.doesNotMatch(textOf(html), forbidden);
  });
  test(`${section}: stale scope or non-boolean publication cannot enable the branch`, async () => {
    for (const pkg of [
      { ...publishedCore.package, registry: { ...publishedCore.package.registry, published: false } },
      { ...publishedCore.package, registry: { ...publishedCore.package.registry, published: 'true' } },
      { ...publishedCore.package, name: '@omega/core', registry: { ...publishedCore.package.registry, name: '@omega/core' } },
      { ...publishedCore.package, registry: undefined },
      { ...publishedCore.package, registry: { ...publishedCore.package.registry, kind: 'none' } },
      { ...publishedCore.package, registry: { ...publishedCore.package.registry, name: '@omega/core' } },
    ]) {
      const html = await renderSection(section, { package: pkg });
      assert.doesNotMatch(html, /npm install|import \{/);
      assert.doesNotMatch(textOf(html), forbidden);
    }
  });
}

test('committed registry data has no Omega receipt, and reference uses the same predicate', () => {
  assert.equal(isPublished(core.package), false);
  const cli = JSON.parse(readFileSync(cliURL, 'utf8'));
  const cliOwner = JSON.parse(readFileSync(cliOwnerURL, 'utf8'));
  assert.equal(isPublished(cli.package), false);
  assert.equal(cli.package.name, cliOwner.package.registry.name);
  assert.equal(isPublished(publishedCore.package), true);
  assert.equal(installOf({ pkg: publishedCore.package, product: 'omega' }).command, 'npm install @future-agi/omega-core');
  const source = readFileSync(publicationURL, 'utf8');
  assert.match(source, /reference\/typescript\/omega-core\.json/);
  assert.match(source, /import \{ isPublished \} from ['"]\.\/reference\/page-symbol\.mjs/);
  for (const url of [componentURL, new URL('../pages/llms-full.txt.ts', import.meta.url)]) {
    const consumer = readFileSync(url, 'utf8');
    assert.match(consumer, /omega-publication\.mjs/);
    assert.doesNotMatch(consumer, /reference\/typescript\/omega-core\.json/);
  }
});

test('MDX wires both receipt-keyed sections through the normal auto-import plugin and compiles', async () => {
  assert.match(page, /- <OmegaPublication section="prerequisite" \/>/);
  assert.match(page, /<OmegaPublication section="gateway" \/>/);
  const transformed = viteDocsTransform().transform(page, fileURLToPath(pageURL)).code;
  assert.match(transformed, /import OmegaPublication from '@docs\/OmegaPublication\.astro'/);
  // Astro consumes frontmatter before MDX. Compile the transformed content, including injected imports.
  const result = await compile(transformed.replace(/^---\n[\s\S]*?\n---\n/, ''), { jsx: false });
  assert.match(String(result), /OmegaPublication/);
});

const neutral = '**Omega.** This integration requires an Omega environment; see the [Agent Command Center quickstart](/docs/command-center/quickstart) for platform setup.';
const library = '**Omega.** Install the Omega library with `npm install @future-agi/omega-core`.';
const gateway = "Configure the provider's `baseUrl` as the gateway URL and supply your gateway key through `apiKey`.\n\nSee the [Agent Command Center quickstart](/docs/command-center/quickstart) for gateway setup.";
const importBlock = "```ts\nimport { chatCompletionsModel } from '@future-agi/omega-core';\n```\n\n";
const cliFixture = (name) => ({ package: { name, language: 'typescript',
  install: `npm install -g ${name}`, registry: { kind: 'npm', name, published: true } } });
const withCli = (name, base = publishedCore) => ({ ...base,
  cliOwner: { package: { name: 'omega', registry: { kind: 'npm', name } } }, cli: cliFixture(name) });

async function llmsContent(receipt) {
  const url = new URL('../pages/llms-full.txt.ts', import.meta.url);
  let source = readFileSync(url, 'utf8');
  // Expose the real endpoint's single-page reader in memory; no full-site walk or server.
  source += '\nexport { readPageContent };';
  source = source.replace('process.cwd()', JSON.stringify(fileURLToPath(new URL('../../', import.meta.url))));
  const result = ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  } });
  assert.deepEqual((result.diagnostics || []).filter((d) => d.category === ts.DiagnosticCategory.Error), []);
  let code = result.outputText;
  for (const match of [...code.matchAll(/^import[^\n]*?from (['"])([^'"]+)\1/gm)]) {
    const specifier = match[2];
    let resolved = specifier;
    if (specifier.endsWith('/navigation')) resolved = dataURL('export const allMenuPages = () => []; export const normalizeHref = x => x;');
    else if (specifier.endsWith('/omega-publication.mjs')) resolved = await publicationModule(receipt);
    else if (specifier.startsWith('.')) resolved = new URL(specifier, url).href;
    code = code.replace(match[0], () => match[0].replace(/from (['"])([^'"]+)\1$/, () => `from ${JSON.stringify(resolved)}`));
  }
  return (await import(dataURL(code + `\n// isolated llms ${serial++}`))).readPageContent('/docs/integrations/omega');
}

for (const [label, receipt, prerequisite, config] of [
  ['absent', undefined, neutral, gateway],
  ['core present', publishedCore, library, importBlock + gateway],
  ['core and CLI present', withCli('@future-agi/omega'), library + ' Install the `omega` command with `npm install -g @future-agi/omega`.', importBlock + gateway],
  ['CLI only', withCli('@future-agi/omega-cli', core), neutral + ' Install the `omega` command with `npm install -g @future-agi/omega-cli`.', gateway],
]) {
  test(`llms-full integration content: ${label} preserves exact branch sentences`, async () => {
    const content = await llmsContent(receipt);
    assert.equal(typeof content, 'string');
    assert.doesNotMatch(content, /^-\s*$/m);
    assert.doesNotMatch(content.match(/^- \*\*Omega\.\*\*.*$/m)?.[0] || '', forbidden);
    assert.doesNotMatch(config, forbidden);
    assert.equal(content.match(/^- \*\*Omega\.\*\*.*$/m)?.[0], '- ' + prerequisite);
    assert.ok(content.includes(config), 'exact gateway text and code survive');
    const shared = await import(await publicationModule(receipt));
    assert.equal(shared.omegaPublicationMarkdown('prerequisite'), prerequisite);
    assert.equal(shared.omegaPublicationMarkdown('gateway'), config);
    assert.equal(shared.omegaPublished(), config.startsWith(importBlock));
    assert.equal(content.split(prerequisite).length - 1, 1);
    assert.equal(content.split(gateway).length - 1, 1);
    assert.equal(content.includes(importBlock), config.startsWith(importBlock));
    if (!receipt) assert.doesNotMatch(content, /npm install|import \{ chatCompletionsModel/);
  });
}

test('published canonical core without an install command renders neutral page and llms text', async () => {
  for (const install of [undefined, '']) {
    const fixture = { package: { ...publishedCore.package, install } };
    assert.equal(installOf({ pkg: fixture.package, product: 'omega' }).command, undefined);
    for (const section of ['prerequisite', 'gateway']) {
      const html = await renderSection(section, fixture);
      assert.doesNotMatch(html, /npm install|import \{/);
      assert.equal(textOf(html), textOf(await renderSection(section)));
    }
    const content = await llmsContent(fixture);
    assert.doesNotMatch(content, /npm install|import \{/);
    assert.equal(content.match(/^- \*\*Omega\.\*\*.*$/m)?.[0], '- ' + neutral);
    assert.ok(content.includes(gateway));
  }
});

test('canonical receipt for another core package renders neutral page and llms text', async () => {
  const fixture = { package: { ...publishedCore.package, name: '@future-agi/omega-sdk',
    install: 'npm install @future-agi/omega-sdk',
    registry: { kind: 'npm', name: '@future-agi/omega-sdk', published: true } } };
  for (const section of ['prerequisite', 'gateway']) {
    const html = await renderSection(section, fixture);
    assert.doesNotMatch(html, /npm install|import \{/);
    assert.equal(textOf(html), textOf(await renderSection(section)));
  }
  const content = await llmsContent(fixture);
  assert.doesNotMatch(content, /npm install|import \{/);
  assert.equal(content.match(/^- \*\*Omega\.\*\*.*$/m)?.[0], '- ' + neutral);
  assert.ok(content.includes(gateway));
});

test('CLI owner mismatch renders only the library sentence on the page and through llmsContent', async () => {
  const fixture = { ...publishedCore,
    cliOwner: { package: { name: 'omega', registry: { kind: 'npm', name: '@future-agi/omega' } } },
    cli: cliFixture('@future-agi/omega-cli') };
  assert.equal(textOf(await renderSection('prerequisite', fixture)),
    'Omega. Install the Omega library with npm install @future-agi/omega-core.');
  const content = await llmsContent(fixture);
  assert.equal(content.match(/^- \*\*Omega\.\*\*.*$/m)?.[0], '- ' + library);
  assert.doesNotMatch(content, /npm install -g/);
});

test('published prerequisite scopes core to the library and requires a separate CLI receipt', async () => {
  const html = textOf(await renderSection('prerequisite', publishedCore));
  assert.equal(html, 'Omega. Install the Omega library with npm install @future-agi/omega-core.');
  for (const name of ['@future-agi/omega', '@future-agi/omega-cli']) {
    const fixture = withCli(name);
    assert.equal(textOf(await renderSection('prerequisite', fixture)),
      `Omega. Install the Omega library with npm install @future-agi/omega-core. Install the omega command with npm install -g ${name}.`);
    // Do not guess a command when the receipted record does not contain one.
    for (const pkg of [
      { ...fixture.cli.package, install: undefined },
      { ...fixture.cli.package, registry: { ...fixture.cli.package.registry, published: false } },
      { ...fixture.cli.package, registry: { ...fixture.cli.package.registry, published: 'true' } },
      { ...fixture.cli.package, registry: { ...fixture.cli.package.registry, kind: 'none' } },
      { ...fixture.cli.package, registry: { ...fixture.cli.package.registry, name: '@future-agi/other' } },
      { ...fixture.cli.package, name: '@future-agi/other' },
      { ...fixture.cli.package, registry: undefined },
    ]) {
      assert.equal(textOf(await renderSection('prerequisite', { ...fixture, cli: { package: pkg } })), html);
    }
  }
  assert.equal(textOf(await renderSection('prerequisite', withCli('@omega/cli'))), html);
});

for (const name of ['@future-agi/omega', '@future-agi/omega-cli']) {
  test(`CLI receipt with sync's local install command renders the ledgered global command: ${name}`, async () => {
    const fixture = { ...withCli(name), cli: { package: { ...cliFixture(name).package,
      install: `npm install ${name}` } } };
    assert.equal(textOf(await renderSection('prerequisite', fixture)),
      'Omega. Install the Omega library with npm install @future-agi/omega-core. Install the omega command with npm install -g ' + name + '.');
    assert.equal((await llmsContent(fixture)).match(/^- \*\*Omega\.\*\*.*$/m)?.[0],
      '- ' + library + ' Install the `omega` command with `npm install -g ' + name + '`.');
  });
}

test('canonical published owner outside the ledgered CLI names renders no CLI clause', async () => {
  const fixture = withCli('@future-agi/omega-tools');
  assert.equal(textOf(await renderSection('prerequisite', fixture)),
    'Omega. Install the Omega library with npm install @future-agi/omega-core.');
  assert.equal((await llmsContent(fixture)).match(/^- \*\*Omega\.\*\*.*$/m)?.[0], '- ' + library);
});

const shard = (product) => ({ source: { id: product === 'omega' ? 'omega' : 'platform' },
  package: { id: `typescript:wording-${product}`, language: 'typescript', slug: `wording-${product}`, name: `wording-${product}` },
  modules: [], symbols: [] });
for (const products of [[], ['platform'], ['omega'], ['omega', 'platform']]) {
  test(`reference lede derives only served products: ${products.join(',') || 'none'}`, async () => {
    const model = buildModel(products.map(shard), { config: {}, fixtures: true });
    const v = viewFor(model, '/reference');
    const names = products.map((id) => id === 'omega' ? 'Omega' : 'the Future AGI platform').join(' and ');
    const expected = `Every class, function, command and endpoint${names ? ` of ${names}` : ''}, generated from source at a pinned commit.`;
    assert.equal(v.description, expected);
    const url = new URL('../components/reference/LandingPage.astro', import.meta.url);
    const { default: Component } = await import(await compiledURL(url));
    const container = await experimental_AstroContainer.create();
    const html = await container.renderToString(Component, { props: { v } });
    const lede = html.match(/<p class="ref-lede">([\s\S]*?)<\/p>/)?.[1];
    assert.equal(textOf(lede), `${expected} For guides and tutorials, see the docs.`);
  });
}

test('released Omega reference shard puts Omega into the home lede while withdrawn routes stay excluded', () => {
  assert.equal(isExcludedRoute('/reference/typescript/omega-core'), false);
  assert.equal(isExcludedRoute('/reference/python/omega-agents'), true);
  const model = buildModel([core, shard('platform')], { config: {}, fixtures: true });
  const v = viewFor(model, '/reference');
  assert.deepEqual(v.products.map((p) => p.id), ['omega', 'platform']);
  assert.match(v.description, /Omega/);
});
