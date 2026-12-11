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
