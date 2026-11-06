/** Isolated server rendering for Hub tests: no Vite server, site build, filesystem output or fetch. */
import { readFile } from 'node:fs/promises';
import { transform } from '@astrojs/compiler';
import ts from 'typescript';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';

const encode = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
export async function renderHub(relative, props = {}, data = null) {
  const cache = new Map();
  async function compile(url) {
    if (cache.has(url.href)) return cache.get(url.href);
    let source = await readFile(url, 'utf8');
    // Site chrome is outside this isolated component test. All Hub components remain real.
    if (url.pathname.endsWith('/HubLayout.astro')) source = '<main data-description={Astro.props.description}><slot /></main>';
    // Processed browser scripts are tested as interactions separately; inline JSON remains real.
    source = source.replace(/<script>([\s\S]*?)<\/script>/g, '');
    const compiled = await transform(source, { filename: url.pathname });
    const errors = compiled.diagnostics.filter((d) => d.severity === 1);
    if (errors.length) throw new Error(JSON.stringify(errors));
    // Astro's build plugin removes compiler metadata; the current runtime has no metadata export.
    const runtimeCode = compiled.code.replace(/,?\s*createMetadata as \$\$createMetadata/, '').replace(/export const \$\$metadata = [^\n]+\n/, '');
    let js = ts.transpileModule(runtimeCode, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    const imports = [...js.matchAll(/from\s+(['"])([^'"]+)\1/g)];
    for (const match of imports) {
      const name = match[2];
      let target;
      if (name.startsWith('.')) {
        const child = new URL(name, url);
        if (child.pathname.endsWith('.astro')) target = await compile(child);
        else if (child.pathname.endsWith('/hub/data')) target = encode(`export const hub = ${JSON.stringify(data?.hub ?? {})}; export const rules = ${JSON.stringify(data?.rules ?? null)}; export const discordUrl = 'https://discord.example/invite';`);
        else if (child.pathname.endsWith('/lib/discord')) target = encode(ts.transpileModule(await readFile(new URL(`${child.href}.ts`), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText);
        else target = child.href;
      } else target = import.meta.resolve(name);
      js = js.replaceAll(`${match[1]}${name}${match[1]}`, JSON.stringify(target));
    }
    const target = encode(js); cache.set(url.href, target); return target;
  }
  const component = (await import(await compile(new URL(relative, import.meta.url)))).default;
  const container = await AstroContainer.create();
  return container.renderToString(component, { props });
}
