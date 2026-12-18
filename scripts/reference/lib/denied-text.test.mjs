// ref-policy: the published reference must not document a way to pose as another vendor's CLI.
// Needs no dependencies, so PR checks run it before npm ci:
//   node --test scripts/reference/lib/denied-text.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DENIED_TEXT, deniedTextIn } from './denied-text.mjs';

const DATA = fileURLToPath(new URL('../../../src/data/reference/', import.meta.url));

const shardWith = (symbol) => ({
  schemaVersion: 1,
  source: { id: 'omega', repo: 'future-agi/omega', commit: 'a'.repeat(40) },
  package: { id: 'typescript:omega-core', name: '@future-agi/omega-core' },
  modules: [{ id: 'typescript:omega-core/index', slug: 'index' }],
  symbols: [{ id: 'typescript:omega-core/index/X', name: 'X', slug: 'X', kind: 'variable', module: 'typescript:omega-core/index', ...symbol }],
});
const rulesHit = (symbol) => deniedTextIn(shardWith(symbol)).map((h) => h.split(': ').at(-1)).sort();

test('the withdrawn constant fails by its name, its identity value and its doc text', () => {
  // The symbol as it was published from a non-public commit.
  const hits = rulesHit({
    id: 'typescript:omega-core/index/ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK',
    name: 'ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK',
    slug: 'ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK',
    doc: { markdown: 'It impersonates\nthe first-party CLI and is a documented ToS gray area + a hidden prompt.' },
    type: { text: '"You are Claude Code, Anthropic\'s official CLI for Claude."' },
  });
  assert.deepEqual(hits, ['claude-code-system-identity', 'impersonation-wording', 'tos-gray-area', 'withdrawn-subscription-oauth-constant']);
  assert.match(deniedTextIn(shardWith({ id: 'typescript:omega-core/index/ANTHROPIC_OAUTH_BETA_HEADER' }))[0], /ANTHROPIC_OAUTH_BETA_HEADER: withdrawn-subscription-oauth-constant$/);
});

test('each rule fails on its own fixture, in doc text, defaults and member docs', () => {
  assert.deepEqual(rulesHit({ default: 'You are Claude Code.' }), ['claude-code-system-identity']);
  assert.deepEqual(rulesHit({ doc: { markdown: '`oauth` adds a leading impersonation system block.' } }), ['impersonation-wording']);
  assert.deepEqual(rulesHit({ members: [{ name: 'm', doc: { markdown: 'This impersonates Claude on sign-in.' } }] }), ['impersonation-wording']);
  assert.deepEqual(rulesHit({ doc: { summary: 'A terms-of-service gray area.' } }), ['tos-gray-area']);
  assert.deepEqual(rulesHit({ doc: { markdown: 'See OAUTH_IMPERSONATION.' } }), ['withdrawn-subscription-oauth-constant']);
  assert.deepEqual(rulesHit({ doc: { markdown: 'OAuth sign-in for Anthropic Claude Pro/Max.' } }), ['claude-pro-max-oauth']);
  assert.equal(DENIED_TEXT.length, 5);
});

test('public Omega 1.0.1 text still passes', () => {
  assert.deepEqual(rulesHit({
    name: 'AnthropicMessagesProvider',
    doc: { markdown: 'Two auth branches, and neither adds a client identity header or any system text:\n - `oauth` → no `anthropic-beta` OAuth header,\n no `claude-code/` user-agent and no Claude Code system block, in either branch.' },
    members: [
      { name: 'usesImpersonationSystemBlock', anchor: 'usesImpersonationSystemBlock', deprecated: { message: 'The provider adds no system text in any auth mode.' }, doc: { markdown: 'Always `false`.' } },
      { name: 'requiresTosAcknowledgment', doc: { markdown: 'Set when using this method is a documented gray area that requires explicit ToS acknowledgment.' } },
      { name: 'decomposeToSubGoal' },
      { name: 'run', doc: { markdown: 'User A cannot read, update or impersonate user B.' } },
    ],
  }), []);
});

test('the committed reference data carries no denied text', () => {
  const files = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (e.endsWith('.json')) files.push(p);
    }
  };
  walk(DATA);
  assert.ok(files.some((f) => f.endsWith('omega-core.json')), 'omega-core.json is scanned');
  const hits = files.flatMap((f) => deniedTextIn(JSON.parse(readFileSync(f, 'utf8'))).map((h) => `${f.slice(DATA.length)}: ${h}`));
  assert.deepEqual(hits, []);
});
