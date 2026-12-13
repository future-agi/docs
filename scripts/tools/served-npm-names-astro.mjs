// Run last at build completion so direct Astro CLI builds cannot bypass the guard.
import { fileURLToPath } from 'node:url';
import { checkServedNpmNames } from './served-npm-names-check.mjs';

/** @returns {import('astro').AstroIntegration} */
export function servedNpmNamesGuard() {
  return {
    name: 'served-npm-names-guard',
    hooks: {
      'astro:build:done': ({ dir }) => {
        // Use Astro's actual outDir, including a caller's --outDir override.
        // Let the checker throw: the build must fail, not just log a warning.
        checkServedNpmNames(fileURLToPath(dir));
      },
    },
  };
}
