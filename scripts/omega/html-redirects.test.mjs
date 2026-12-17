import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { flatHtmlRedirects } from '../../src/plugins/flat-html-redirects.mjs';

const root = new URL('../../', import.meta.url);
const rootDir = fileURLToPath(root);
const distDir = path.join(rootDir, 'dist');
const redirectsSource = readFileSync(new URL('src/lib/redirects.ts', root), 'utf8');
const redirectPageSource = readFileSync(new URL('src/pages/[...redirect].astro', root), 'utf8');
const astroConfigSource = readFileSync(new URL('astro.config.mjs', root), 'utf8');

const HTML_REDIRECTS = {
  '/reference/cli/deploy.html': '/docs/omega/reference/cli/deploy',
  '/help/known-issues.html': '/docs/omega/help/known-issues',
  '/help/troubleshooting/models-and-keys.html': '/docs/omega/help/troubleshooting/models-and-keys',
  '/help/troubleshooting/model-provider-errors.html': '/docs/omega/help/troubleshooting/model-provider-errors',
  '/help/troubleshooting/evals-and-releases.html': '/docs/omega/help/troubleshooting/evals-and-releases',
  '/help/troubleshooting/societies-and-subagents.html': '/docs/omega/help/troubleshooting/societies-and-subagents',
  '/deploy/run-api.html': '/docs/omega/deploy/run-api',
  '/chat/background-tasks.html': '/docs/omega/chat/background-tasks',
  '/components/models-and-providers.html': '/docs/omega/components/models-and-providers',
};

const ALL_HTML_REDIRECTS = Object.fromEntries(
  [...redirectsSource.matchAll(/['"]([^'"]+\.html)['"]\s*:\s*['"]([^'"]+)['"]/g)].map(([, from, to]) => [from, to])
);

const CLI_LINKED_URLS = [
  { route: '/docs/omega' },
  { route: '/docs/omega/chat' },
  { route: '/docs/omega/get-started/quickstart' },
  { route: '/docs/omega/get-started/project-structure', anchor: 'the-launch-checklist' },
  { route: '/docs/omega/get-started/installation', anchor: 'clone-and-build' },
  { route: '/docs/omega/components/studio' },
  { route: '/docs/omega/components/models-and-providers', anchor: 'proxies-and-the-global-dispatcher' },
  { route: '/docs/omega/chat/setup-and-login', anchor: 'configuration' },
  { route: '/docs/omega/chat/sessions-and-context' },
  { route: '/docs/omega/chat/background-tasks', anchor: 'save-and-fix-a-workflow' },
  { route: '/docs/omega/chat/orchestration-script-runs', anchor: 'refusal-codes' },
  { route: '/docs/omega/deploy/run-api', anchor: 'cancel-a-run' },
  { route: '/docs/omega/orchestration/workflows-execution', anchor: 'pause-inside-a-tool-step' },
  { route: '/docs/omega/memory/cli' },
  { route: '/docs/omega/memory/cli-options' },
  { route: '/docs/omega/reference/sdk-api' },
  { route: '/docs/omega/reference/cli/deploy', anchor: 'local' },
  { route: '/docs/omega/reference/cli/deploy', anchor: 'the-local-docker-summary' },
  { route: '/docs/omega/reference/cli/serve', anchor: 'project-core-mismatch' },
  { route: '/docs/omega/reference/refusals', anchor: 'deploy_langgraph_json_invalid' },
  { route: '/docs/omega/reference/refusals', anchor: 'workflow_approval_rejected' },
  { route: '/docs/omega/reference/refusals', anchor: 'workflow_model_unknown' },
  { route: '/docs/omega/reference/refusals', anchor: 'workflow_model_unavailable' },
  { route: '/docs/omega/help/known-issues', anchor: 'studio' },
  { route: '/docs/omega/help/known-issues', anchor: 'a-worker-exit-can-strand-a-workflow-approval-claim' },
  { route: '/docs/omega/help/troubleshooting/models-and-keys', anchor: 'the-model-provider-refused-the-key-401-or-403' },
  { route: '/docs/omega/help/troubleshooting/model-provider-errors', anchor: 'typeerror-fetch-failed' },
];

function pageFileForRoute(route) {
  const base = 'src/pages' + route;
  for (const ext of ['.mdx', '.md', '.astro', '/index.mdx', '/index.md', '/index.astro']) {
    const url = new URL(base + ext, root);
    if (existsSync(url)) return url;
  }
  return null;
}

function slugifyHeading(text) {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function pageHasAnchor(fileUrl, anchor) {
  const content = readFileSync(fileUrl, 'utf8');
  if (content.includes(`id="${anchor}"`) || content.includes(`id='${anchor}'`)) return true;
  if (content.includes(`{#${anchor}}`)) return true;
  for (const m of content.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    if (slugifyHeading(m[1]) === anchor) return true;
  }
  return false;
}

function assertFlatHtmlRedirectFile(builtPath, from, to) {
  assert.ok(existsSync(builtPath), `missing flat redirect file for ${from} at ${builtPath}`);
  const stat = statSync(builtPath);
  assert.equal(stat.isFile(), true, `expected ${from} (${builtPath}) to be a flat file, not a directory`);
  assert.equal(stat.isDirectory(), false, `expected ${from} (${builtPath}) not to be a directory`);
  const html = readFileSync(builtPath, 'utf8');
  assert.match(
    html,
    /location\.replace\([^\n;]*location\.hash/,
    `${from} must preserve location.hash in its redirect script`
  );
  assert.ok(html.includes(`href="${to}"`), `${from} must link to ${to}`);
  assert.ok(html.includes(`content="0;url=${to}"`), `${from} meta refresh must target ${to}`);
  assert.ok(html.includes(`href="https://docs.futureagi.com${to}"`), `${from} canonical link must target ${to}`);
  assert.ok(html.includes('data-pagefind-ignore="all"'), `${from} must be ignored by Pagefind`);
  assert.ok(html.includes('name="robots" content="noindex"'), `${from} must be noindex`);
}

test('legacy .html redirects map to valid Omega pages and are wired for flat-file emission', () => {
  assert.ok(Object.keys(ALL_HTML_REDIRECTS).length >= Object.keys(HTML_REDIRECTS).length);
  for (const [from, to] of Object.entries(HTML_REDIRECTS)) {
    assert.equal(ALL_HTML_REDIRECTS[from], to, `missing or mismatched redirect entry for ${from}`);
  }
  for (const [from, to] of Object.entries(ALL_HTML_REDIRECTS)) {
    assert.ok(pageFileForRoute(to), `target ${to} for ${from} does not resolve to a page`);
    assert.equal(pageFileForRoute(from), null, `${from} is shadowed by a real page`);
  }
  assert.match(redirectPageSource, /!oldPath\.endsWith\(['"]\.html['"]\)/);
  assert.match(astroConfigSource, /import \{ flatHtmlRedirects \} from ['"]\.\/src\/plugins\/flat-html-redirects\.mjs['"]/);
  assert.match(astroConfigSource, /flatHtmlRedirects\(\{/);
  assert.match(astroConfigSource, /const notInSitemap = new Set\(\[/);
  assert.match(astroConfigSource, /Object\.keys\(redirectMap\)\.map\(normalizeRoute\)/);
  assert.match(astroConfigSource, /!notInSitemap\.has\(p\)/);
});

test('flatHtmlRedirects build hook emits flat .html files preserving location.hash and rejects directory collisions', (t) => {
  const outDir = mkdtempSync(path.join(tmpdir(), 'flat-html-redirects-'));
  t.after(() => rmSync(outDir, { recursive: true, force: true }));

  const integration = flatHtmlRedirects({
    redirectMap: {
      ...ALL_HTML_REDIRECTS,
      '/non-html-route': '/docs/omega',
      '/excluded/page.html': '/docs/omega',
    },
    site: 'https://docs.futureagi.com',
    isExcludedRoute: (route) => route === '/excluded/page.html',
  });
  const hook = integration.hooks['astro:build:done'];
  assert.equal(typeof hook, 'function');

  hook({ dir: pathToFileURL(outDir + path.sep) });

  for (const [from, to] of Object.entries(ALL_HTML_REDIRECTS)) {
    const builtPath = path.join(outDir, from.replace(/^\/+/, ''));
    assertFlatHtmlRedirectFile(builtPath, from, to);
  }
  assert.equal(existsSync(path.join(outDir, 'non-html-route')), false);
  assert.equal(existsSync(path.join(outDir, 'excluded', 'page.html')), false);

  const collisionDir = mkdtempSync(path.join(tmpdir(), 'flat-html-redirects-collision-'));
  t.after(() => rmSync(collisionDir, { recursive: true, force: true }));
  mkdirSync(path.join(collisionDir, 'deploy', 'run-api.html'), { recursive: true });
  assert.throws(
    () => hook({ dir: pathToFileURL(collisionDir + path.sep) }),
    /collides with directory/
  );
});

test('built dist/ emits real flat .html files preserving location.hash for every .html redirectMap key', (t) => {
  if (!existsSync(distDir)) {
    t.skip('dist/ not built; run npm run build first');
    return;
  }
  for (const [from, to] of Object.entries(ALL_HTML_REDIRECTS)) {
    const builtPath = path.join(distDir, from.replace(/^\/+/, ''));
    assertFlatHtmlRedirectFile(builtPath, from, to);
  }
  const sitemaps = readdirSync(distDir).filter((name) => /^sitemap.*\.xml$/.test(name));
  for (const sitemapFile of sitemaps) {
    const xml = readFileSync(path.join(distDir, sitemapFile), 'utf8');
    for (const from of Object.keys(ALL_HTML_REDIRECTS)) {
      assert.equal(xml.includes(from), false, `sitemap ${sitemapFile} must not include redirect ${from}`);
    }
  }
});

test('all printed CLI docs URLs and anchors resolve to real Omega pages and headings', () => {
  for (const { route, anchor } of CLI_LINKED_URLS) {
    const pageUrl = pageFileForRoute(route);
    assert.ok(pageUrl, `missing Omega page for CLI route ${route}`);
    if (anchor) {
      assert.ok(pageHasAnchor(pageUrl, anchor), `missing anchor #${anchor} on ${route}`);
    }
  }
});
