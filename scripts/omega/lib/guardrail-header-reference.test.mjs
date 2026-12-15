import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DOCS_DIR = path.join(ROOT, 'src/pages/docs');

function walkMdx(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMdx(full, out);
    else if (entry.name.endsWith('.mdx')) out.push(full);
  }
  return out;
}

test('no docs page instructs callers to send the unrecognized x-agentcc-guardrail-policy header', () => {
  const offenders = [];
  for (const file of walkMdx(DOCS_DIR)) {
    const rel = path.relative(DOCS_DIR, file);
    const text = fs.readFileSync(file, 'utf8');
    if (/x-agentcc-guardrail-policy/i.test(text)) {
      offenders.push(rel);
    }
  }
  assert.deepEqual(offenders, []);
});

test('headers and guardrails guides document X-Guardrail-Policy mode overrides without claiming per-request policy IDs', () => {
  const headersDoc = fs.readFileSync(path.join(DOCS_DIR, 'command-center/api/headers.mdx'), 'utf8');
  assert.match(headersDoc, /`X-Guardrail-Policy`\s*\|\s*`log-only`, `disabled`, or `strict`/);
  assert.match(headersDoc, /invalid_policy/);

  const guardrailsDoc = fs.readFileSync(path.join(DOCS_DIR, 'command-center/features/guardrails.mdx'), 'utf8');
  assert.match(guardrailsDoc, /not check names or policy IDs/);
  assert.match(guardrailsDoc, /invalid_policy/);
});
