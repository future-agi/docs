import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS_DIR = path.join(ROOT, 'src', 'pages', 'docs');
const PAGES_DIR = path.join(ROOT, 'src', 'pages');

function walkFiles(dir, extRe, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, extRe, out);
    else if (extRe.test(entry.name)) out.push(full);
  }
  return out;
}

function collectPageFiles() {
  const map = new Map();
  for (const file of walkFiles(PAGES_DIR, /\.(?:mdx|md|astro)$/)) {
    const rel = path.relative(PAGES_DIR, file).split(path.sep).join('/');
    if (rel.includes('[')) continue;
    let route = '/' + rel.replace(/\.(?:mdx|md|astro)$/, '');
    if (route.endsWith('/index')) route = route.slice(0, -'/index'.length) || '/';
    map.set(route, file);
  }
  return map;
}

function loadStaticRedirects() {
  const redirSrc = fs.readFileSync(path.join(ROOT, 'src/lib/redirects.ts'), 'utf8');
  const omegaRedirSrc = fs.readFileSync(path.join(ROOT, 'src/lib/omega-redirects.mjs'), 'utf8');
  const map = new Map();
  for (const m of (redirSrc + '\n' + omegaRedirSrc).matchAll(/['"](\/[^'"]+)['"]\s*:\s*['"]([^'"]+)['"]/g)) {
    const from = m[1].replace(/\/+$/, '') || '/';
    map.set(from, m[2]);
  }
  return map;
}

function hasAnchor(filePath, fragment) {
  const content = fs.readFileSync(filePath, 'utf8');
  if (content.includes(`id="${fragment}"`) || content.includes(`id='${fragment}'`) || content.includes(`{#${fragment}}`)) {
    return true;
  }
  for (const m of content.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const slug = m[1]
      .replace(/[`*_\[\]()]/g, '')
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (slug === fragment) return true;
  }
  return false;
}

test('no empty ParamField or ResponseField bodies exist in docs MDX pages', () => {
  const emptyFields = [];
  for (const file of walkFiles(DOCS_DIR, /\.mdx$/)) {
    const content = fs.readFileSync(file, 'utf8');
    for (const m of content.matchAll(/<(ParamField|ResponseField)\b[^>]*>\s*<\/\1>/g)) {
      const line = content.slice(0, m.index).split('\n').length;
      emptyFields.push(`${path.relative(ROOT, file)}:${line}: ${m[0]}`);
    }
  }
  assert.deepEqual(emptyFields, []);
});

test('all critical Future AGI UI docs URLs and anchors resolve to real pages', () => {
  const pages = collectPageFiles();
  const redirects = loadStaticRedirects();

  const criticalUiUrls = [
    '/docs/gateway',
    '/docs/console',
    '/docs/sandboxes',
    '/docs/deployments',
    '/studio',
    '/docs/sdk/migrate/python',
    '/docs/sdk/migrate/python-modules',
    '/docs/sdk/migrate/typescript-modules',
    '/docs/sdk/migrate/gateway',
    '/docs/environments/reference/supported-agents#tool-shapes',
    '/docs/environments/guides/ask-about-a-run',
    '/docs/simulation/run-tests',
    '/docs/skills/campaigns',
    '/docs/skills/migration#before-migration',
    '/docs/skills/reviewed-releases',
    '/docs/skills/rollout-recovery',
    '/docs/skills/trace-skills',
    '/docs/api/run-tests/createruntest',
  ];

  for (const rawUrl of criticalUiUrls) {
    const [rawPath, rawFrag] = rawUrl.split('#');
    const normPath = rawPath.replace(/\/+$/, '') || '/';
    let resolved = normPath;
    if (!pages.has(resolved)) {
      const target = redirects.get(resolved);
      assert.ok(target, `Missing page or redirect for UI docs path: ${rawUrl}`);
      resolved = target;
    }
    const [targetPath, targetFrag] = resolved.split('#');
    const normTarget = targetPath.replace(/\/+$/, '') || '/';
    const pageFile = pages.get(normTarget);
    assert.ok(pageFile, `Redirect target for ${rawUrl} (${resolved}) does not resolve to an existing page`);

    const frag = rawFrag || targetFrag;
    if (frag) {
      assert.ok(hasAnchor(pageFile, frag), `Missing #${frag} anchor for ${rawUrl} in ${path.relative(ROOT, pageFile)}`);
    }
  }
});

test('experiment guide documents the four-step Setup, Data, Evals, Review wizard sequence', () => {
  const guidePath = path.join(DOCS_DIR, 'dataset', 'guides', 'run-an-experiment.mdx');
  const content = fs.readFileSync(guidePath, 'utf8');
  const buildSectionMatch = content.match(/## Build the experiment([\s\S]*?)\n## /);
  assert.ok(buildSectionMatch, 'Expected "## Build the experiment" section in run-an-experiment.mdx');
  const buildSection = buildSectionMatch[1];

  const stepTitles = [...buildSection.matchAll(/<Step\s+title="([^"]+)"\s*>/g)].map((m) => m[1]);
  assert.deepEqual(stepTitles, ['Setup', 'Data', 'Evals', 'Review']);
  assert.doesNotMatch(buildSection, /three-step/i, 'Experiment guide must not claim a three-step form');
  assert.match(buildSection, /\*\*Run experiment\*\*/, 'Experiment guide must document the Run experiment action');
  assert.match(buildSection, /\/docs\/dataset\/guides\/use-splits/, 'Data step should link to dataset splits guide');
  assert.match(content, /\*\*Send to QA…\*\*/, 'Experiment guide should document the Send to QA… results action');
  assert.match(content, /\*\*Add to annotation queue\*\*/, 'Experiment guide should document the Add to annotation queue drawer action');
  assert.doesNotMatch(content, /Send to QA \(not yet available/i, 'Experiment guide must not claim Send to QA is unavailable');
});
