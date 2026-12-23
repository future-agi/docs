// Guards against layout and island runtime regressions:
// 1. #ph-config must sit inside <body>, not <head>, so the HTML parser does not close <head> early and drop <body> attributes.
// 2. Client-only interactive React islands (PageFeedback, GiscusComments) must mount with client:only="react"
//    so React uses createRoot instead of hydrateRoot (preventing #418/#423/#425 hydration crashes under translation/extensions).
// 3. PageFeedback guards localStorage access; GiscusComments preserves lazy script injection via IntersectionObserver.
// 4. UI-linked product/skills/SDK redirects resolve to existing pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => readFileSync(path.join(rootDir, rel), 'utf8');

test('BaseLayout places #ph-config inside <body>, never inside <head>', () => {
  const base = read('src/layouts/BaseLayout.astro');
  const headMatch = base.match(/<head>([\s\S]*?)<\/head>/);
  const bodyMatch = base.match(/<body\b[^>]*>([\s\S]*?)<\/body>/);
  assert.ok(headMatch, 'BaseLayout has <head>');
  assert.ok(bodyMatch, 'BaseLayout has <body>');
  assert.doesNotMatch(headMatch[1], /id="ph-config"/, '#ph-config must not appear inside <head>');
  assert.match(bodyMatch[1], /id="ph-config"/, '#ph-config must appear inside <body>');
});

test('DocsLayout mounts client-side React islands with client:only="react" to avoid hydrateRoot mismatches', () => {
  const docsLayout = read('src/layouts/DocsLayout.astro');
  assert.match(docsLayout, /<PageFeedback\b[^>]*client:only="react"/);
  assert.match(docsLayout, /<GiscusComments\b[^>]*client:only="react"/);
  assert.doesNotMatch(docsLayout, /<PageFeedback\b[^>]*client:(?:idle|load|visible)/);
  assert.doesNotMatch(docsLayout, /<GiscusComments\b[^>]*client:(?:idle|load|visible)/);
});

test('PageFeedback guards localStorage reads and writes against SecurityError/QuotaExceededError', () => {
  const src = read('src/components/PageFeedback.tsx');
  assert.match(src, /try\s*\{[\s\S]*?localStorage\.getItem\(storageKey\)/);
  assert.match(src, /try\s*\{[\s\S]*?localStorage\.setItem\(storageKey,\s*value\)/);
});

test('GiscusComments lazy-loads giscus script via IntersectionObserver', () => {
  const src = read('src/components/GiscusComments.tsx');
  assert.match(src, /new IntersectionObserver/);
  assert.match(src, /observer\.disconnect\(\)/);
});

test('UI-linked aliases in redirects.ts point to existing pages', () => {
  const redirectsSrc = read('src/lib/redirects.ts');
  const expected = {
    '/docs/gateway': '/docs/command-center',
    '/docs/skills/campaigns': '/docs/skills/guides/repository-rollouts',
    '/docs/skills/migration': '/docs/skills/guides/import-skills',
    '/docs/skills/reviewed-releases': '/docs/skills/guides/reviews',
    '/docs/skills/rollout-recovery': '/docs/skills/guides/repository-rollouts',
    '/docs/sdk/migrate/python': '/docs/sdk',
    '/docs/sdk/migrate/python-modules': '/docs/sdk/reference',
    '/docs/sdk/migrate/typescript-modules': '/docs/sdk',
    '/docs/sdk/migrate/gateway': '/docs/sdk/reference/gateway-client',
    '/docs/sdk/agent-learning-kit': '/docs/sdk/agent-learning-kit/cli',
  };
  for (const [from, to] of Object.entries(expected)) {
    const entryRe = new RegExp(`'${from.replace(/\//g, '\\/')}':\\s*'${to.replace(/\//g, '\\/')}'`);
    assert.match(redirectsSrc, entryRe, `redirect ${from} -> ${to}`);
    const pageCandidates = [
      path.join(rootDir, 'src/pages', to + '.mdx'),
      path.join(rootDir, 'src/pages', to + '.md'),
      path.join(rootDir, 'src/pages', to, 'index.mdx'),
      path.join(rootDir, 'src/pages', to, 'index.md'),
    ];
    assert.ok(pageCandidates.some((p) => existsSync(p)), `target page for ${to} must exist`);
  }
});
