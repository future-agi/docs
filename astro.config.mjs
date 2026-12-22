// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';
import { viteDocsTransform } from './src/plugins/vite-docs-transform.mjs';
import { redirectMap } from './src/lib/redirects.ts';
import { isHiddenRoute } from './src/lib/hidden-routes.mjs';
import { rehypeHiddenLinks } from './src/plugins/rehype-hidden-links.mjs';
import { isExcludedRoute } from './src/lib/excluded-routes.mjs';
import { excludeRoutes } from './src/plugins/exclude-routes.mjs';
import { flatHtmlRedirects } from './src/plugins/flat-html-redirects.mjs';
import { isZeroWeightBodyRoute, routeFromPagesFile } from './src/lib/search-config.mjs';
import { getModel } from './src/lib/reference/load.mjs';
import { referenceSitemapRoutes } from './src/lib/reference/sitemap.mjs';
import { hub } from './src/lib/hub/data';
import { hubNoindexRoutes } from './src/lib/hub/sitemap.mjs';

/**
 * GFM table alignment as an inline style, the way MDX's JSX output writes it.
 * `mdx({ optimize: true })` serialises static HTML directly, which would keep
 * the `align` attribute, and `th { text-align: left }` in global.css overrides it.
 */
/**
 * Index-time Pagefind weights for compiled MDX elements: promote section
 * headings (h2/h3) and down-weight large code blocks and lookup tables so
 * canonical guide pages outrank reference dumps on prose queries.
 * Pages whose body DocsLayout indexes at weight 0 (release notes, changelogs,
 * known issues) get none: a weighted heading would put that page back in
 * front of the guides, while unweighted elements inherit the body's 0.
 */
function rehypePagefindWeights() {
  const weights = { h2: '0.8', h3: '0.4', table: '0.05', pre: '0.04' };
  const visit = (node) => {
    if (node.type === 'element' && weights[node.tagName]) {
      node.properties = node.properties || {};
      if (node.properties['data-pagefind-weight'] === undefined) {
        node.properties['data-pagefind-weight'] = weights[node.tagName];
      }
    }
    if (node.children) node.children.forEach(visit);
  };
  return (tree, file) => {
    const route = routeFromPagesFile(file?.path || file?.history?.[0]);
    if (route && isZeroWeightBodyRoute(route)) return;
    visit(tree);
  };
}

function rehypeTableAlignToStyle() {
  const visit = (node) => {
    if (node.type === 'element' && (node.tagName === 'th' || node.tagName === 'td') && node.properties?.align) {
      const rule = `text-align:${node.properties.align}`;
      node.properties.style = node.properties.style ? `${rule};${node.properties.style}` : rule;
      delete node.properties.align;
    }
    if (node.children) node.children.forEach(visit);
  };
  return (tree) => visit(tree);
}

/**
 * Routes of pages whose frontmatter says `unlisted: true` (empty Omega stubs the
 * sync writes so links resolve). They carry `noindex`, so the sitemap leaves
 * them out.
 */
function unlistedRoutes() {
  const docs = fileURLToPath(new URL('./src/pages/docs', import.meta.url));
  const out = new Set();
  const walk = (dir, route) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, `${route}/${entry.name}`);
        continue;
      }
      if (!/\.mdx?$/.test(entry.name)) continue;
      const fm = fs.readFileSync(full, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!fm || !/^unlisted:\s*true\s*$/m.test(fm[1])) continue;
      const stem = entry.name.replace(/\.mdx?$/, '');
      out.add(stem === 'index' ? route : `${route}/${stem}`);
    }
  };
  if (fs.existsSync(docs)) walk(docs, '/docs');
  const pagesRoot = fileURLToPath(new URL('./src/pages', import.meta.url));
  for (const entry of fs.readdirSync(pagesRoot, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.mdx?$/.test(entry.name)) continue;
    const full = path.join(pagesRoot, entry.name);
    const fm = fs.readFileSync(full, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fm || !/^unlisted:\s*true\s*$/m.test(fm[1])) continue;
    const stem = entry.name.replace(/\.mdx?$/, '');
    out.add(stem === 'index' ? '/' : `/${stem}`);
  }
  const navHiddenFile = fileURLToPath(new URL('./scripts/tools/nav-hidden.json', import.meta.url));
  if (fs.existsSync(navHiddenFile)) {
    const parsed = JSON.parse(fs.readFileSync(navHiddenFile, 'utf8'));
    // Entries are a route string, a prefix glob ("/docs/foo/**", skipped here) or {path, reason}.
    for (const item of parsed.hidden ?? []) {
      const route = typeof item === 'string' ? item : item?.path;
      if (typeof route === 'string' && route && !route.includes('*')) {
        out.add(route.replace(/\/+$/, '') || '/');
      }
    }
  }
  return out;
}

/**
 * A redirect key can share its path with a real page, which then wins the route
 * (e.g. /docs/sdk/tracing). Such a page stays in the sitemap, unless its file is
 * an .astro file that only redirects.
 */
function isPageFile(route) {
  const base = `./src/pages${route === '/' ? '' : decodeURIComponent(route)}`;
  return ['.mdx', '.md', '.astro', '/index.mdx', '/index.md', '/index.astro'].some((ext) => {
    const file = new URL(`${base}${ext}`, import.meta.url);
    if (!fs.existsSync(file)) return false;
    return !ext.endsWith('.astro') || !/\bAstro\.redirect\(/.test(fs.readFileSync(file, 'utf8'));
  });
}

const normalizeRoute = (p) => p.replace(/\/+$/, '') || '/';

/**
 * Sitemap URLs that are not pages to index: redirect stubs, unlisted pages, the Hub's
 * moved and removed entries, and /community (it forwards to Discord).
 */
const notInSitemap = new Set([
  ...Object.keys(redirectMap).map(normalizeRoute).filter((p) => !isPageFile(p)),
  ...[...unlistedRoutes()].map(normalizeRoute),
  ...hubNoindexRoutes(hub.registry),
  '/community',
]);

/** The only reference URLs the sitemap lists: the home, each interface and each live package's main page. */
const referenceInSitemap = referenceSitemapRoutes(getModel());

// https://astro.build/config
export default defineConfig({
  site: 'https://docs.futureagi.com',
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },
  // Optimize build output
  compressHTML: true,
  vite: {
    build: {
      sourcemap: true
    },
    // No vite-plugin-compression: it gzipped every SSR chunk at level 9 (about
    // 13 s per build), shipped the .mjs.gz server modules in dist, and never
    // compressed the HTML. CloudFront compresses on the fly.
    plugins: [tailwindcss(), viteDocsTransform()]
  },
  integrations: [
    excludeRoutes(),
    react(),
    // optimize: static MDX subtrees (code blocks, tables, prose) are compiled to one
    // HTML string instead of one JSX call per element and per Shiki token. This
    // takes the build's live heap from about 8 GB to about 1.2 GB.
    mdx({ optimize: true, rehypePlugins: [rehypeTableAlignToStyle, rehypeHiddenLinks, rehypePagefindWeights] }),
    flatHtmlRedirects({ redirectMap, site: 'https://docs.futureagi.com', isExcludedRoute }),
    sitemap({
      // Reference: only the main pages (see referenceSitemapRoutes). Module, listing and
      // symbol pages stay on the site but are not listed, and retired packages not at all.
      filter: (page) => {
        const p = new URL(page).pathname.replace(/\/+$/, '') || '/';
        if (p === '/reference' || p.startsWith('/reference/')) return referenceInSitemap.has(p) && !isHiddenRoute(p);
        return !isHiddenRoute(p) && !notInSitemap.has(p);
      },
    }),
  ],
  markdown: {
    shikiConfig: {
      theme: 'github-dark-default',
      // Long lines scroll sideways, so aligned CLI help and output columns stay intact.
      wrap: false
    }
  }
});
