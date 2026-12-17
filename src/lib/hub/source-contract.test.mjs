import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transform } from '@astrojs/compiler';
import { compile } from '@mdx-js/mdx';
import ts from 'typescript';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('changed Astro templates and their processed scripts parse without a site build', async () => {
  const paths = ['../../pages/hub/index.astro', '../../pages/hub/submit.astro', '../../pages/hub/[publisher]/[name].astro', '../../pages/404.astro', '../../layouts/HubLayout.astro', ...['EntryView', 'UseThis', 'KeysNeeded', 'DisclosurePanel', 'Evidence', 'CastPlayer', 'HubCard', 'CatalogueCard', 'NotConnected'].map((n) => `../../components/hub/${n}.astro`)];
  for (const path of paths) {
    const source = read(path);
    const result = await transform(source, { filename: path });
    assert.deepEqual(result.diagnostics.filter((d) => d.severity === 1), [], path);
    for (const script of [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)]) {
      const result = ts.transpileModule(script[1], { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
      assert.deepEqual(result.diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error), [], path);
      // Check emitted JS syntax too, without executing browser code or resolving its imports.
      new Function(result.outputText.replace(/^import .*?;\n/gm, ''));
    }
  }
});

test('Hub backlink copies compile and describe registry publishing rather than code-host likes', async () => {
  const useHub = read('../../pages/docs/omega/how-to/tools/use-the-omega-hub.mdx');
  await compile(useHub.replace(/^---\n[\s\S]*?\n---\n/, ''), { jsx: true });
  assert.ok(useHub.includes('/hub/submit'), 'how-to/tools/use-the-omega-hub');
  assert.ok(useHub.includes('maintainer review'), 'how-to/tools/use-the-omega-hub');
  assert.ok(!/until Omega is on npm/i.test(useHub), 'how-to/tools/use-the-omega-hub');
  assert.ok(!useHub.includes('A thumbs-up on it is a like'), 'how-to/tools/use-the-omega-hub');
  assert.ok(!useHub.includes('Add it to the Hub for me'), 'how-to/tools/use-the-omega-hub');
  assert.ok(!useHub.includes('Once it is merged, the entry gets a ' + 'Discus' + 'sion'), 'how-to/tools/use-the-omega-hub');

  const shareAgent = read('../../pages/docs/omega/tutorials/share-your-agent.mdx');
  await compile(shareAgent.replace(/^---\n[\s\S]*?\n---\n/, ''), { jsx: true });
  assert.ok(shareAgent.includes('/hub/submit'), 'tutorials/share-your-agent');
  assert.ok(shareAgent.includes('maintainer review'), 'tutorials/share-your-agent');
  assert.ok(!/until Omega is on npm/i.test(shareAgent), 'tutorials/share-your-agent');
  const community = read('../../pages/docs/omega/showcases/community.mdx');
  await compile(community.replace(/^---\n[\s\S]*?\n---\n/, ''), { jsx: true });
  assert.ok(community.includes('/docs/omega/how-to/tools/use-the-omega-hub'));
  assert.ok(community.includes('/docs/omega/tutorials/share-your-agent'));
  assert.ok(community.includes('omega hub list --registry'));
  assert.ok(community.includes('omega hub list --local'));
  assert.ok(community.includes('maintainer review'));
  assert.ok(!/until Omega is on npm/i.test(community));
  const fixture = JSON.parse(read('../../../scripts/hub/fixtures/registry-export.json'));
  assert.ok(fixture.rules.reviewMeans.some((text) => text.includes('usually comes within 1 business day')));
  assert.ok(!fixture.rules.reviewMeans.some((text) => text.includes('we act on security reports within')));
});

test('muted chip and tab text meets AA against docs light and dark surfaces', () => {
  const css = read('../../styles/global.css');
  const luminance = (hex) => {
    const rgb = hex.match(/[a-f0-9]{2}/gi).map((h) => parseInt(h, 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
  };
  for (const [fg, bg] of [['#63636b', '#fafafa'], ['#8b8b94', '#0a0a0b']]) {
    assert.ok(css.includes(`--color-text-muted: ${fg}`)); assert.ok(css.includes(`--color-bg-primary: ${bg}`));
    const a = luminance(fg); const b = luminance(bg); assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5);
  }
});
