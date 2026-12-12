import { rm } from 'node:fs/promises';
import { exclusionDecision } from '../lib/excluded-routes.mjs';

/**
 * File-based MDX routes have no getStaticPaths to filter. Remove their output
 * after generation, before sitemap (build:done) and Pagefind (postbuild).
 * astro:routes:resolved is informational in Astro 5: splicing its copied array
 * does NOT remove routes. Source MDX and generated shards stay byte-identical.
 */
export function excludeRoutes(decision = exclusionDecision) {
  const { excludedRoutes } = decision;
  return {
    name: 'exclude-routes',
    hooks: {
      'astro:build:start': () => decision.validate(),
      'astro:build:generated': async ({ dir }) => {
        // Catch producer changes after config/module loading, before publishing output.
        decision.validate();
        for (const route of excludedRoutes.pages) {
          // Astro's directory and file formats, plus any Markdown twin.
          for (const suffix of ['/index.html', '.html', '.md']) {
            await rm(new URL(`.${route}${suffix}`, dir), { force: true });
          }
        }
        // Defense in depth for all reference pages, twins, llms and v1 stubs.
        for (const prefix of excludedRoutes.subtrees) {
          await rm(new URL(`.${prefix}`, dir), { recursive: true, force: true });
          for (const suffix of ['.html', '.md']) await rm(new URL(`.${prefix}${suffix}`, dir), { force: true });
        }
      },
    },
  };
}
