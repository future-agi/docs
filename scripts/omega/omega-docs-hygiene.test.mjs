import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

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


test('no public Omega doc leaks internal markers, maintainer OMEGA_DOCS_LIVE commands, or FI_BASE_URL collector misattribution', () => {
  const internalRe = /\bOME-\d+\b|\bNEW_WALL\b|\bP3-LATENCY\b|\bH2H-2f\b|\bC3b\b|Meta-W-OPS|Policy-OS|DEV \/ INTERNAL|\brelay_413\b|\bDOSSIER\b|59 P0 \/ 98 P1|\bprefixmesh\b|\bconformal\b|\bgpt-6\.2-|\bclaude-fable-5-2\b/;
  const staleVersionRe = /Omega is pre-release|at version `0\.1\.0`|@future-agi\/omega-[a-z-]+@0\.1\.0/;
  const walk = (dir) => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (ent.name.endsWith('.mdx')) out.push(full);
    }
    return out;
  };
  for (const file of walk(OMEGA_DIR)) {
    const rel = path.relative(OMEGA_DIR, file);
    if (rel.startsWith('contributing/')) continue;
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, internalRe, `${rel}: contains internal marker`);
    assert.ok(!text.includes('OMEGA_DOCS_LIVE'), `${rel}: contains maintainer OMEGA_DOCS_LIVE command`);
    assert.ok(!text.includes('set `FI_BASE_URL` to your own collector'), `${rel}: misattributes FI_BASE_URL to collector`);
    if (rel !== 'releases/0.1.0.mdx') {
      assert.doesNotMatch(text, staleVersionRe, `${rel}: contains stale 0.1.0 or pre-release text`);
    }
  }
});

test('REST API pages have no non-UUID placeholders and keep strict serializer contracts', () => {
  const apiDir = path.resolve(OMEGA_DIR, '../api');
  const walk = (dir) => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (ent.name.endsWith('.mdx')) out.push(full);
    }
    return out;
  };
  for (const file of walk(apiDir)) {
    const rel = path.relative(apiDir, file);
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /[a-z]-uuid["/]/, `api/${rel}: contains non-UUID placeholder`);
  }
  const addItems = fs.readFileSync(path.join(apiDir, 'annotations/items/add-items.mdx'), 'utf8');
  assert.ok(addItems.includes('name="filter"'), 'add-items.mdx documents selection.filter');
  assert.ok(!addItems.includes('name="filters"'), 'add-items.mdx does not document invalid selection.filters');
  assert.ok(addItems.includes('"filter_value": "ERROR"'), 'add-items.mdx uses canonical filter_value');
  const listItems = fs.readFileSync(path.join(apiDir, 'annotations/items/list-items.mdx'), 'utf8');
  assert.ok(listItems.includes('pending_review') && !listItems.includes('needs_revision'), 'list-items.mdx uses canonical review_status enum');
  const createVer = fs.readFileSync(path.join(apiDir, 'agent-versions/createagentversion.mdx'), 'utf8');
  assert.ok(createVer.includes('code agent keeps its existing observability switch'), 'createagentversion.mdx documents code-agent observability_enabled rule');
  const tools = fs.readFileSync(path.resolve(OMEGA_DIR, '../command-center/api/tools.mdx'), 'utf8');
  assert.ok(tools.includes('"tool":') && !tools.includes('"tool_id":'), 'command-center/api/tools.mdx sends tool not tool_id');
});
