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

test('permissions revoke citation points to revokeGrant at permissions-command.ts:259', () => {
  const txt = fs.readFileSync(path.join(OMEGA_DIR, 'how-to/tools/keep-approvals-across-restarts.mdx'), 'utf8');
  assert.ok(txt.includes('packages/cli/src/permissions-command.ts:259'), 'cites v1.0.1 revokeGrant line');
  assert.ok(!txt.includes('packages/cli/src/permissions-command.ts:220-235'), 'no stale decide range');
});

test('subagent-model imports startStudioServer and installation cites v1.0.1', () => {
  const sub = fs.readFileSync(path.join(OMEGA_DIR, 'components/subagent-model.mdx'), 'utf8');
  assert.ok(sub.includes('startStudioServer') && sub.includes('@future-agi/omega-studio'), 'subagent-model imports startStudioServer');
  const inst = fs.readFileSync(path.join(OMEGA_DIR, 'get-started/installation.mdx'), 'utf8');
  assert.ok(inst.includes('v1.0.1'), 'installation references v1.0.1');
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
