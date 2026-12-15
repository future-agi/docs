import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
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

test('legacy .html redirects map to valid Omega pages and preserve URL hash fragments', () => {
  for (const [from, to] of Object.entries(HTML_REDIRECTS)) {
    const escaped = from.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const match = redirectsSource.match(new RegExp(`'${escaped}':\\s*'([^']+)'`));
    assert.ok(match, `missing redirect entry for ${from}`);
    assert.equal(match[1], to);
    assert.ok(pageFileForRoute(to), `target ${to} for ${from} does not resolve to a page`);
    assert.equal(pageFileForRoute(from), null, `${from} is shadowed by a real page`);
  }
  assert.match(redirectPageSource, /from\.endsWith\(['"]\.html['"]\)/);
  assert.match(redirectPageSource, /location\.replace\([^\n;]*location\.hash/);
  assert.match(astroConfigSource, /const notInSitemap = new Set\(\[/);
  assert.match(astroConfigSource, /Object\.keys\(redirectMap\)\.map\(normalizeRoute\)/);
  assert.match(astroConfigSource, /!notInSitemap\.has\(p\)/);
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
