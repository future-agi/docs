// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @param {string} value */
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Render a standalone static HTML redirect stub that preserves `location.hash`
 * and is ignored by search crawlers and Pagefind.
 *
 * @param {string} target
 * @param {string} [site]
 */
export function renderFlatHtmlRedirect(target, site = 'https://docs.futureagi.com') {
  const canonical = new URL(target, site).href;
  const escapedTarget = escapeHtml(target);
  const escapedCanonical = escapeHtml(canonical);
  return `<!doctype html>
<html lang="en" data-pagefind-ignore="all">
  <head>
    <meta charset="utf-8" />
    <title>Moved: ${escapedTarget}</title>
    <meta name="robots" content="noindex" />
    <meta http-equiv="refresh" content="0;url=${escapedTarget}" />
    <link rel="canonical" href="${escapedCanonical}" />
  </head>
  <body>
    <p>This page moved to <a href="${escapedTarget}">${escapedTarget}</a>.</p>
    <script>location.replace(document.querySelector('a').getAttribute('href') + location.hash);</script>
  </body>
</html>
`;
}

/**
 * Emit flat `.html` redirect files directly into the Astro build output directory.
 *
 * Astro's default directory build format emits catch-all routes ending in `.html`
 * as `<path>.html/index.html`, which S3/CloudFront serves as 404 when requested
 * at `/<path>.html`. Writing a real flat file at `dist/<key>` serves HTTP 200
 * directly while preserving `location.hash` via inline JS.
 *
 * @param {{
 *   redirectMap: Record<string, string>,
 *   site?: string,
 *   isExcludedRoute?: (route: string) => boolean,
 * }} options
 * @returns {import('astro').AstroIntegration}
 */
export function flatHtmlRedirects({
  redirectMap,
  site = 'https://docs.futureagi.com',
  isExcludedRoute = () => false,
}) {
  return {
    name: 'flat-html-redirects',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const outDir = path.resolve(fileURLToPath(dir));
        for (const [from, target] of Object.entries(redirectMap)) {
          if (!from.endsWith('.html')) continue;
          if (isExcludedRoute(from) || isExcludedRoute(target)) continue;
          if (!from.startsWith('/')) {
            throw new Error(`Flat HTML redirect key must start with "/": ${from}`);
          }
          const rel = from.replace(/^\/+/, '');
          const outPath = path.resolve(outDir, rel);
          if (!outPath.startsWith(outDir + path.sep)) {
            throw new Error(`Flat HTML redirect escapes output directory: ${from}`);
          }
          let existingStat = null;
          try {
            existingStat = fs.lstatSync(outPath);
          } catch (err) {
            if (/** @type {NodeJS.ErrnoException} */ (err)?.code !== 'ENOENT') throw err;
          }
          if (existingStat) {
            if (existingStat.isDirectory()) {
              throw new Error(`Flat HTML redirect "${from}" collides with directory "${outPath}"`);
            }
            if (!existingStat.isFile()) {
              throw new Error(`Flat HTML redirect "${from}" collides with non-file "${outPath}"`);
            }
          }
          fs.mkdirSync(path.dirname(outPath), { recursive: true });
          fs.writeFileSync(outPath, renderFlatHtmlRedirect(target, site), 'utf8');
        }
      },
    },
  };
}
