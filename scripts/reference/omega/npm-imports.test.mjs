import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectExtracted, planOmega } from './step.mjs';
import { distribution } from '../../omega/lib/npm-names.mjs';
import { getModel, readShards } from '../../../src/lib/reference/load.mjs';
import { routeOf } from '../../../src/lib/reference/model.mjs';
import { viewFor } from '../../../src/lib/reference/page.mjs';
import { markdownFor } from '../../../src/lib/reference/markdown.mjs';

const data = fileURLToPath(new URL('../../../src/data/reference/', import.meta.url));
const unpublished = ['realtime-soniox-provider'];
const rootOf = (p) => p.split('/')[0];
const notice = (name) => `// the ${name.replace(/-provider$/, ' provider')} package is not published to npm in this release and is built from the omega repo`;
const bareImport = /\b(?:import|export)\s+(?:type\s+)?(?:\{[^}]*\}|\*[^;\n]*?)\s+from\s+["'](?:realtime-soniox-provider|managed-client)(?:\/[^"']*)?["']/;
const model = getModel({ dir: data, fresh: true });

for (const name of unpublished) {
  test(`package view keeps the ${name} metadata label but discloses its source-only import`, () => {
    const e = model.packages.get(`typescript:omega-${name}`);
    assert.ok(e, 'package remains visible');
    const view = viewFor(model, e.route);
    assert.equal(view.pkg.name, name);
    assert.equal(view.pkg.registry.published, false);
    assert.equal(view.importLine, notice(name));
    assert.match(view.install.pending, /install from source/);
    assert.doesNotMatch(view.importLine, bareImport);
  });
}

test('all unpublished import-path entries, including cross-package reexports, render as disclosures', (t) => {
  const counts = Object.fromEntries(unpublished.map((name) => [name, 0]));
  let crossPackage = 0;
  let viewed = 0;
  const failures = [];
  for (const shard of readShards(data)) {
    if (shard.package.language !== 'typescript') continue;
    for (const sym of shard.symbols) {
      const paths = (sym.importPaths || []).filter((p) => unpublished.includes(rootOf(p)));
      if (!paths.length) continue;
      for (const p of paths) {
        counts[rootOf(p)]++;
        if (rootOf(p) !== shard.package.name) crossPackage++;
      }
      const view = viewFor(model, routeOf(sym.id));
      assert.ok(view, `affected symbol remains visible: ${sym.id}`);
      viewed++;
      for (const p of paths) if (!view.imports.includes(notice(rootOf(p)))) failures.push(`${sym.id}: ${p}`);
      if (bareImport.test(view.imports.join('\n'))) failures.push(`${sym.id}: executable bare import`);
      const md = markdownFor(model, view.route);
      const importSection = md.split('## Import\n')[1]?.split('\n## ')[0] || '';
      if (bareImport.test(importSection)) failures.push(`${sym.id}: Markdown bare import`);
    }
  }
  assert.deepEqual(counts, { 'realtime-soniox-provider': 30 });
  assert.ok(viewed > 0, 'unpublished package symbols render disclosures');
  t.diagnostic(JSON.stringify({ counts, viewed, crossPackage }));
  assert.deepEqual(failures, []);
});

test('recorded mapped coordinates retain executable imports instead of a blanket unpublished-package cut', () => {
  const view = viewFor(model, '/reference/typescript/omega-memory');
  assert.ok(view);
  assert.equal(view.importLine, 'import { … } from "@future-agi/omega-memory";');
  let executable = 0;
  for (const sym of model.symbols.values()) {
    if (!(sym.importPaths || []).includes('@future-agi/omega-memory')) continue;
    const view = viewFor(model, routeOf(sym.id));
    if (view?.imports.some((line) => /from "@future-agi\/omega-memory";/.test(line))) executable++;
  }
  assert.ok(executable > 0, 'valid mapped symbol imports stay enabled');
});

function extraction(options = {}) {
  const out = mkdtempSync(join(tmpdir(), 'reference-imports-'));
  mkdirSync(join(out, 'typescript'));
  const shard = {
    schemaVersion: 1,
    source: { id: 'omega', repo: 'future-agi/omega', commit: 'a'.repeat(40) },
    package: { id: 'typescript:omega-unshipped-hub', language: 'typescript', name: '@omega/unshipped-hub', slug: 'omega-unshipped-hub', registry: { name: '@omega/unshipped-hub', published: false } },
    modules: [],
    symbols: [{ id: 'typescript:omega-unshipped-hub/index/Example', importPaths: ['@omega/unshipped-hub', '@omega/unshipped-hub/tools', '@omega/managed-client', '@omega/core', 'other-library'] }]
  };
  writeFileSync(join(out, 'typescript/omega-unshipped-hub.json'), JSON.stringify(shard) + '\n');
  const extracted = collectExtracted(out, undefined, null, options);
  const plan = planOmega({ dataDir: mkdtempSync(join(tmpdir(), 'reference-import-index-')), extracted, info: { commit: shard.source.commit, tree: 'b'.repeat(40) } });
  return { shard: extracted.files.get('typescript/omega-unshipped-hub.json').shard, row: JSON.parse(plan.next.get('omega-index.json')).packages[0] };
}

test('producer records root, subpath and cross-package import disclosures without changing metadata or inventing names', () => {
  const { shard, row } = extraction();
  assert.equal(shard.package.name, 'unshipped-hub');
  assert.deepEqual(shard.symbols[0].importPaths, ['unshipped-hub', 'unshipped-hub/tools', 'managed-client', '@future-agi/omega-core', 'other-library']);
  assert.deepEqual(row.importNotices, { 'unshipped-hub': notice('unshipped-hub'), 'unshipped-hub/tools': notice('unshipped-hub'), 'managed-client': notice('managed-client') });
  assert.equal(shard.package.registry.published, false);
});

test('producer import disclosures follow future distribution additions without an unpublished name allowlist', () => {
  const next = { ...distribution, ship: { ...distribution.ship, libraries: [...distribution.ship.libraries, '@omega/unshipped-hub'] } };
  const { shard, row } = extraction({ distribution: next });
  assert.equal(shard.package.name, '@future-agi/omega-unshipped-hub');
  assert.deepEqual(row.importNotices, { 'managed-client': notice('managed-client') });
});

if (process.env.REFERENCE_SERVED_DIR) {
  test('built package and affected symbol HTML and Markdown retain disclosures, not executable bare imports', (t) => {
    const dist = resolve(process.env.REFERENCE_SERVED_DIR);
    const routes = new Set(unpublished.map((name) => `/reference/typescript/omega-${name}`));
    for (const sym of model.symbols.values()) {
      if ((sym.importPaths || []).some((p) => unpublished.includes(rootOf(p)))) routes.add(routeOf(sym.id));
    }
    const visible = (html) => html.replace(/<[^>]*>/g, '').replace(/&quot;|&#34;|&#x22;/gi, '"').replace(/&#39;|&#x27;|&apos;/gi, "'");
    let checked = 0;
    for (const route of routes) {
      const html = visible(readFileSync(join(dist, route, 'index.html'), 'utf8'));
      assert.match(html, /not published to npm in this release and is built from the omega repo/, route);
      assert.doesNotMatch(html, bareImport, route);
      const md = readFileSync(join(dist, `${route}.md`), 'utf8');
      assert.doesNotMatch(md, bareImport, `${route}.md`);
      checked += 2;
    }
    t.diagnostic(JSON.stringify({ routes: routes.size, files: checked }));
  });
}
