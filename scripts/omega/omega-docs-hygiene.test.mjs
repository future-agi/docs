import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { npmNames, distribution } from './lib/npm-names.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OMEGA_DIR = path.join(ROOT, 'src/pages/docs/omega');

function walkMdx(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMdx(full, out);
    else if (entry.name.endsWith('.mdx')) out.push(full);
  }
  return out;
}

test('no Omega doc claims the repository is private or cites pre-release private commit SHAs', () => {
  for (const file of walkMdx(OMEGA_DIR)) {
    const rel = path.relative(ROOT, file);
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /While the repository is private/i, `${rel}: private repository wording`);
    assert.doesNotMatch(text, /\b64a98547\b|\bd86d2aa5\b/, `${rel}: stale pre-release commit SHA`);
    assert.doesNotMatch(text, /This checkout has no publication receipt/i, `${rel}: stale pre-publish receipt notice`);
  }
});

test('permissions revoke citation points to revokeGrant at permissions-command.ts:251-266 (or :259)', () => {
  const txt = fs.readFileSync(path.join(OMEGA_DIR, 'how-to/tools/keep-approvals-across-restarts.mdx'), 'utf8');
  assert.match(txt, /packages\/cli\/src\/permissions-command\.ts:(?:251-266|259)/, 'cites v1.0.1 revokeGrant handler');
  assert.ok(!txt.includes('packages/cli/src/permissions-command.ts:220-235'), 'no stale decide range');
});

test('subagent-model imports startStudioServer and installation cites v1.0.1', () => {
  const sub = fs.readFileSync(path.join(OMEGA_DIR, 'components/subagent-model.mdx'), 'utf8');
  assert.ok(sub.includes('startStudioServer') && sub.includes('@omega/studio'), 'subagent-model imports startStudioServer from @omega/studio');
  assert.ok(sub.includes('@future-agi/omega-studio-protocol'), 'subagent-model cites published studio-protocol');
  const inst = fs.readFileSync(path.join(OMEGA_DIR, 'get-started/installation.mdx'), 'utf8');
  assert.ok(inst.includes('v1.0.1'), 'installation references v1.0.1');
});

test('docker.mdx preserves verbatim Dockerfile and docker-compose.yml blocks and accurate GHCR limits', () => {
  const docker = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/docker.mdx'), 'utf8');
  assert.ok(docker.includes('pnpm --filter "@omega/cli..." build'), 'Dockerfile filter stays verbatim');
  assert.ok(docker.includes('ARG OMEGA_VERSION=1.0.1'), 'Dockerfile carries v1.0.1 version');
  assert.ok(docker.includes('# @omega/computer-use-provider starts it'), 'docker-compose.yml comment stays verbatim');
  assert.ok(docker.includes('ghcr.io/future-agi/omega-server:${OMEGA_VERSION:-1.0.1}'), 'docker-compose.yml has v1.0.1 server image');
  assert.doesNotMatch(docker, /No Omega image is published to a registry/i, 'stale no-image limit removed');
});

test('computer-use docs emit resolving checkout imports instead of broken comments or unpublished npm names', () => {
  for (const rel of ['integrations/tools/computer-use.mdx', 'integrations/tools/computer-use-options.mdx']) {
    const txt = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.ok(txt.includes('from "@omega/computer-use-provider"'), `${rel}: resolving workspace checkout import`);
    assert.doesNotMatch(txt, /@future-agi\/omega-computer-use-provider/, `${rel}: no nonexistent npm coordinate`);
    assert.doesNotMatch(txt, /\/\/ the computer-use provider package is not published to npm in this release and is built from the omega repo/, `${rel}: no comment-only import deletion`);
  }
});

test('no Omega doc references missing /videos/ assets or duplicate mcp-endpoint approval headings', () => {
  for (const file of walkMdx(OMEGA_DIR)) {
    const rel = path.relative(ROOT, file);
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/<source\s+src="(\/videos\/[^"]+)"/g)) {
      const asset = path.join(ROOT, 'public', m[1].replace(/^\//, ''));
      assert.ok(fs.existsSync(asset), `${rel}: missing video asset ${m[1]}`);
    }
  }
  const mcp = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/mcp-endpoint.mdx'), 'utf8');
  const matches = mcp.match(/^## Answer an approval: accept, decline or cancel$/gm) || [];
  assert.equal(matches.length, 1, 'mcp-endpoint.mdx must have exactly one approval heading');
});

test('tools index links google-workspace, serpapi-and-serper and wikipedia-arxiv, and every tool page it names exists', () => {
  const idx = fs.readFileSync(path.join(OMEGA_DIR, 'integrations/tools/index.mdx'), 'utf8');
  for (const slug of ['google-workspace', 'serpapi-and-serper', 'wikipedia-arxiv', 'slack', 'stripe', 'artifact-service', 'remote-mcp-console']) {
    assert.ok(idx.includes(`/docs/omega/integrations/tools/${slug}"`), `tools index links ${slug}`);
    assert.ok(fs.existsSync(path.join(OMEGA_DIR, `integrations/tools/${slug}.mdx`)), `tools page exists: ${slug}`);
  }
});

test('deploy pages document the published omega-client package, cite the public tag and keep image tags at 1.0.1', () => {
  const read = (rel) => fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
  for (const rel of ['deploy/overview.mdx', 'deploy/connect-from-python.mdx']) {
    assert.doesNotMatch(read(rel), /not a published (Python )?package|not as a published package/i, `${rel}: stale unpublished-package claim`);
  }
  assert.match(read('deploy/overview.mdx'), /pip install omega-client/, 'overview documents pip install omega-client');
  assert.match(read('deploy/connect-from-python.mdx'), /pip install omega-client/, 'connect-from-python documents pip install omega-client');
  for (const [rel, sha] of [['deploy/metrics.mdx', '9593e180'], ['deploy/custom-routes-reference.mdx', '9593e180'], ['deploy/deployment-operations.mdx', '6fb08253']]) {
    assert.ok(!read(rel).includes(sha), `${rel}: stale commit ref ${sha}`);
  }
  const docker = read('deploy/docker.mdx');
  assert.doesNotMatch(docker, /1\.0\.0/, 'docker.mdx: no stale 1.0.0 image or version refs');
  const runtimes = read('deploy/run-the-image-runtimes.mdx');
  assert.match(runtimes, /`omega-serve-runtime:local` is a local tag, not a published image/, 'run-the-image-runtimes separates the local runtime image');
  assert.match(runtimes, /ghcr\.io\/future-agi\/omega-\*/, 'run-the-image-runtimes names the published ghcr.io/future-agi/omega-* images');
});

test('framework labels match the code catalogue and the deployments API lists scaling, runs and source/github', () => {
  const fw = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/frameworks/index.mdx'), 'utf8');
  assert.doesNotMatch(fw, /Runtime-child verified|Adapter guide available/, 'frameworks/index: labels not backed by the code');
  const api = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/deployments-api.mdx'), 'utf8');
  for (const route of ['/workspace/deployments/{id}/scaling`', '/workspace/deployments/{id}/runs?', '/workspace/deployments/{id}/source/github`']) {
    assert.ok(api.includes(route), `deployments-api lists ${route}`);
  }
});

test('package reference marks every row as on npm or checkout only, states one count and renders one table', () => {
  const text = fs.readFileSync(path.join(OMEGA_DIR, 'reference/index.mdx'), 'utf8');
  const published = new Set(npmNames.values());
  const version = '1.0.1';
  const lines = text.split('\n');
  const header = lines.indexOf('| Package | npm | What it is for | Entry points | Bins | Cookbooks that use it |');
  assert.ok(header > 0, 'table has an npm column');
  let end = header + 2;
  while (end < lines.length && lines[end].startsWith('| ')) end += 1;
  const rows = lines.slice(header + 2, end);
  // A blank line inside a Markdown table ends it, and the rows after it render as raw text.
  const stray = lines.slice(end).filter((line) => /^\| \[`@/.test(line));
  assert.deepEqual(stray, [], 'every package row is in the one table');
  assert.equal(rows.length, 33, 'the table lists all 33 packages');
  const onNpm = [];
  const checkoutOnly = [];
  for (const row of rows) {
    const cells = row.split(' | ');
    assert.equal(cells.length, 6, `six cells: ${row.slice(0, 80)}`);
    const name = /^\| \[`([^`]+)`\]/.exec(row)?.[1];
    assert.ok(name, `row names a package: ${row.slice(0, 80)}`);
    if (published.has(name)) {
      assert.equal(cells[1], `[${version}](https://www.npmjs.com/package/${name}/v/${version})`, `${name}: on npm at ${version}`);
      onNpm.push(name);
    } else {
      assert.match(name, /^@omega\/[a-z0-9-]+$/, `${name}: an unpublished package is listed by its workspace name`);
      assert.ok(!published.has(`@future-agi/omega-${name.slice('@omega/'.length)}`), `${name}: is published, so list it by its npm name`);
      assert.equal(cells[1], 'checkout only', `${name}: marked checkout only`);
      checkoutOnly.push(name);
    }
  }
  assert.equal(onNpm.length, published.size, 'every published package has a row');
  assert.equal(onNpm.length, 1 + distribution.ship.libraries.length);
  // No @future-agi/omega* name anywhere on the page may be one that npm does not have.
  for (const match of text.matchAll(/@future-agi\/omega(?:-[a-z0-9-]+)?/g)) {
    assert.ok(published.has(match[0]), `${match[0]} is not published to npm`);
  }
  assert.match(text, new RegExp(`Omega has ${rows.length} packages; ${onNpm.length} are on npm at \`${version}\``), 'one stated count');
  assert.match(text, new RegExp(`The other ${checkoutOnly.length} are checkout only`), 'checkout-only count');
  assert.match(text, new RegExp(`All ${rows.length} packages are open source`), 'open-source count matches');
  assert.doesNotMatch(text, /The 25 packages use the/, 'no stale count');
});
