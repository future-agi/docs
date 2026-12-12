// Render one compiled Astro component, with child UI/analytics stubbed out.
// This is not an Astro build or browser test; real compiler/runtime render its markup.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { transform } from '@astrojs/compiler';
import { root } from './hidden-routes-loader.mjs';

const require = createRequire(import.meta.url);
const runtime = await import(require.resolve('astro/runtime/server/index.js'));
const stub = runtime.createComponent((result, props, slots) => runtime.render`${runtime.renderSlot(result, slots.default)}`);

export async function renderOne(relative, load, pathname, props = {}, original) {
  const filename = path.join(root, relative);
  const source = original ?? fs.readFileSync(filename, 'utf8');
  const compiled = await transform(source, { filename });
  const js = ts.transpileModule(compiled.code.replaceAll('import.meta.env', '({})'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (specifier) => {
    if (specifier === 'astro/runtime/server/index.js') return {
      ...runtime, createMetadata: () => ({}), renderHead: () => '', maybeRenderHead: () => '',
    };
    if (specifier === 'astro:transitions') return { ViewTransitions: stub };
    if (/\.(astro|tsx)$/.test(specifier)) return { __esModule: true, default: stub };
    if (/\.css$/.test(specifier)) return {};
    if (specifier === 'fs') return { existsSync: () => false };
    if (!specifier.startsWith('.')) return require(specifier);
    let target = path.resolve(path.dirname(filename), specifier);
    if (!path.extname(target)) target += '.ts';
    return load(target);
  };
  new Function('require', 'module', 'exports', js)(localRequire, module, module.exports);
  const result = {
    createAstro: (_astro, currentProps) => ({
      props: currentProps, url: new URL(pathname, 'https://docs.futureagi.com'),
      site: new URL('https://docs.futureagi.com'), generator: 'Astro fixture',
      slots: { has: () => true, render: async () => '<p>Page remains at its original URL.</p>' },
    }),
    _metadata: { hasHydrationScript: false, renderedScripts: new Set(), propagators: new Set(), hasRenderedHead: true },
    componentMetadata: new Map(), renderers: [], clientDirectives: new Map(),
    inlinedScripts: new Map(), resolve: async (id) => id,
  };
  return runtime.renderToString(result, module.exports.default, props, {
    default: () => runtime.markHTMLString('<p>Page remains at its original URL.</p>'),
  });
}
