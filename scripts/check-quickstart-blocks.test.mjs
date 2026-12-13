import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkQuickstartBlocks } from './check-quickstart-blocks.mjs';
import { getModel } from '../src/lib/reference/load.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

test('documented quickstart and installation blocks pass static checks', () => {
  const errors = checkQuickstartBlocks(ROOT);
  assert.deepEqual(errors, []);
});

test('SearchModal ranks Guides above 3-row Symbols in All scope', () => {
  const src = readFileSync(join(ROOT, 'src/components/SearchModal.astro'), 'utf8');
  assert.match(src, /var limit = scope === 'reference' \? 8 : 3;/);
  assert.match(src, /if \(!query \|\| !query\.trim\(\) \|\| scope !== 'reference'\) return;/);
  assert.ok(
    src.includes("var html = scope === 'reference'") || src.includes("scope === 'all' ?"),
    'SearchModal must order Guides before Symbols in All scope',
  );
  assert.ok(
    src.includes('docsHeading + renderItems(ranked.slice(0, Math.min(cap, 8))) + identHtml'),
    'All scope must render Guides ahead of Symbols',
  );
});

test('SDK reference hides internal/admin REST routes, marks legacy packages deprecated, and stays fresh', () => {
  const model = getModel({ dir: join(ROOT, 'src/data/reference'), fresh: true });
  const pageSrc = readFileSync(join(ROOT, 'src/lib/reference/page.mjs'), 'utf8');

  // Active platform SDK versions match current PyPI/npm releases
  const fiPy = model.packages.get('python:futureagi');
  assert.ok(fiPy, 'python:futureagi package must exist');
  assert.equal(fiPy.pkg.version, '0.9.0');

  const alkPy = model.packages.get('python:agent-learning-kit');
  assert.ok(alkPy, 'python:agent-learning-kit package must exist');
  assert.equal(alkPy.pkg.version, '0.3.8');

  // Legacy packages carry deprecation metadata in publish config and page.mjs suppresses their install command
  const deprecatedPackages = model.config.publish?.deprecatedPackages || {};
  for (const id of ['python:agent-opt', 'python:agent-simulate']) {
    assert.ok(model.packages.get(id), `${id} must exist`);
    assert.ok(deprecatedPackages[id]?.message, `${id} must expose deprecated banner metadata`);
  }
  assert.ok(
    pageSrc.includes('if (model?.config?.publish?.deprecatedPackages?.[pkg.id]) return null;'),
    'installOf must suppress copyable install commands for deprecated packages',
  );
  assert.ok(
    pageSrc.includes('deprecatedPackage: model.config.publish?.deprecatedPackages?.[id] || null'),
    'packageView must pass deprecatedPackage banner metadata to PackagePage',
  );

  // Curated REST surface excludes admin, marketplace, user deletion, SAML, telemetry, and OAuth callbacks
  const rest = model.packages.get('rest:futureagi');
  assert.ok(rest, 'rest:futureagi must exist');
  const restOps = rest.symbolIds.map((id) => model.symbols.get(id)).filter((s) => s?.kind === 'operation');
  const restPaths = restOps.map((s) => s.rest?.path || '');
  const forbidden = [
    /^\/usage\/admin\//,
    /^\/accounts\/aws-marketplace\//,
    /^\/accounts\/gcp-marketplace\//,
    /^\/accounts\/user\/delete\/?$/,
    /^\/accounts\/delete-users\/?$/,
    /^\/accounts\/redis-key\//,
    /^\/saml2_auth\//,
    /^\/telemetry\//,
    /\/oauth\/callback\/?$/,
    /^\/mcp\/oauth\//,
  ];
  for (const pat of forbidden) {
    const leak = restPaths.find((p) => pat.test(p));
    assert.equal(leak, undefined, `REST reference leaked excluded route ${leak} matching ${pat}`);
  }

  // Legacy /simulate/ CRUD routes are marked deprecated
  const legacySim = restOps.filter(
    (s) => /^\/simulate\/(agent-definitions|scenarios|personas|test-executions|call-executions|simulator-agents)\//.test(s.rest?.path || ''),
  );
  assert.ok(legacySim.length > 0, 'expected legacy /simulate/ operations to exist');
  for (const op of legacySim) {
    assert.ok(op.deprecated?.message, `expected ${op.rest?.path} to carry deprecation metadata`);
  }
});

test('RestOperation exposes Cloud/self-hosted base URL switcher and Observe public API cross-link', () => {
  const src = readFileSync(join(ROOT, 'src/components/reference/RestOperation.astro'), 'utf8');
  assert.ok(src.includes('https://api.futureagi.com'), 'RestOperation must include Cloud base URL');
  assert.ok(src.includes('http://localhost:8000'), 'RestOperation must include self-hosted base URL');
  assert.ok(src.includes('data-rest-env'), 'RestOperation must wire interactive Cloud/self-hosted base URL toggle');

  const landing = readFileSync(join(ROOT, 'src/components/reference/LandingPage.astro'), 'utf8');
  assert.ok(landing.includes('/docs/api/observe-public'), 'Reference landing/REST surface must cross-link /docs/api/observe-public');
  const apiOverview = readFileSync(join(ROOT, 'src/pages/docs/api/index.mdx'), 'utf8');
  assert.ok(apiOverview.includes('/reference/rest'), 'API overview must cross-link /reference/rest');
});

test('site-checks enforces bidirectional PyPI/npm version lag detection', () => {
  const src = readFileSync(join(ROOT, 'scripts/reference/lib/site-checks.mjs'), 'utf8');
  assert.ok(src.includes('below(e.pkg.version, r.latest)'), 'site-checks must fail when docs version lags behind PyPI/npm latest');
  assert.ok(src.includes('below(r.latest, e.pkg.version)'), 'site-checks must fail when docs version is ahead of PyPI/npm latest');
});
