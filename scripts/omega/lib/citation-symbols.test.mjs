import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  checkCitationSymbols,
  citationFailureKey,
  extractSymbolCitations,
  symbolMatchesRange,
} from './citation-symbols.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_SCRIPT = path.resolve(__dirname, '../check-citation-symbols.mjs');

function withFixture(fn) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'citation-symbols-test-'));
  const omegaDir = path.join(root, 'omega');
  const docsDir = path.join(root, 'docs');
  mkdirSync(path.join(omegaDir, 'packages/memory/src/stores'), { recursive: true });
  mkdirSync(path.join(omegaDir, 'packages/cli/src/chat/tui'), { recursive: true });
  mkdirSync(path.join(docsDir, 'reference/memory'), { recursive: true });
  mkdirSync(path.join(docsDir, 'chat'), { recursive: true });
  mkdirSync(path.join(docsDir, 'guides'), { recursive: true });
  try {
    fn({ root, omegaDir, docsDir });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('extractSymbolCitations recognizes all four symbol-plus-range citation forms', () => {
  const mdx = [
    'Use `admittedMemoryRecords` (`packages/memory/src/stores/memory.ts:10-16`).',
    'Arithmetic (`reconstructContributions`, `packages/memory/src/memory-explain-arithmetic.ts:47-110`).',
    '`memorySnapshotBundleFingerprint`: `packages/memory/src/stores/memory.ts:6423-6445`.',
    '```',
    '  → createMemoryRecord  (packages/memory/src/stores/memory.ts:11008)',
    '```',
    // Plain lowercase word should not be treated as a symbol
    'The `enabled` (`packages/core/src/contexts.ts:183`) flag.',
  ].join('\n');

  const found = extractSymbolCitations(mdx);
  assert.deepEqual(
    found.map((c) => [c.kind, c.rawSymbol, c.citedFile, c.startLine, c.endLine]),
    [
      ['backtick-paren', 'admittedMemoryRecords', 'packages/memory/src/stores/memory.ts', 10, 16],
      ['paren-comma', 'reconstructContributions', 'packages/memory/src/memory-explain-arithmetic.ts', 47, 110],
      ['colon', 'memorySnapshotBundleFingerprint', 'packages/memory/src/stores/memory.ts', 6423, 6445],
      ['arrow', 'createMemoryRecord', 'packages/memory/src/stores/memory.ts', 11008, 11008],
    ]
  );
});

test('symbolMatchesRange passes when symbol is inside range and fails when shifted outside range', () => {
  const lines = [
    '// line 1',
    '// line 2',
    'export function reconstructContributions(signals) {',
    '  return [];',
    '}',
    '// line 6',
  ];
  assert.deepEqual(symbolMatchesRange('reconstructContributions', lines, 3, 5), { ok: true });
  assert.deepEqual(symbolMatchesRange('reconstructContributions', lines, 3, 3), { ok: true });
  // Negative control: JSDoc-only range above the symbol
  assert.deepEqual(symbolMatchesRange('reconstructContributions', lines, 1, 2), {
    ok: false,
    reason: 'symbol_not_in_range',
  });
  // Negative control: lines after the symbol
  assert.deepEqual(symbolMatchesRange('reconstructContributions', lines, 4, 6), {
    ok: false,
    reason: 'symbol_not_in_range',
  });
  // Negative control: out of bounds
  assert.deepEqual(symbolMatchesRange('reconstructContributions', lines, 3, 99), {
    ok: false,
    reason: 'out_of_bounds',
    totalLines: 6,
  });
});

test('checkCitationSymbols passing control: all cited symbols appear in their cited ranges', () => {
  withFixture(({ omegaDir, docsDir }) => {
    writeFileSync(
      path.join(omegaDir, 'packages/memory/src/stores/memory.ts'),
      [
        'export interface MemoryRetrievalPolicy {',
        '  readonly legInterleave?: boolean;',
        '}',
        'export function admittedMemoryRecords(records) {',
        '  return records;',
        '}',
      ].join('\n')
    );
    writeFileSync(
      path.join(docsDir, 'reference/memory/02-mechanisms.mdx'),
      [
        'Admission uses `admittedMemoryRecords` (`packages/memory/src/stores/memory.ts:4-6`).',
        'Option `MemoryRetrievalPolicy.legInterleave` (`packages/memory/src/stores/memory.ts:2`).',
      ].join('\n')
    );

    const res = checkCitationSymbols({ omegaDir, docsDir });
    assert.equal(res.checked, 2);
    assert.equal(res.passed, 2);
    assert.deepEqual(res.violations, []);
  });
});

test('checkCitationSymbols negative controls: fails on shifted range, wrong symbol, OOB range, missing file, and forbidden zero-baseline exemption', () => {
  withFixture(({ omegaDir, docsDir }) => {
    writeFileSync(
      path.join(omegaDir, 'packages/cli/src/chat/tui/App.tsx'),
      [
        '// unrelated trust handler line 1',
        'function handleTrustChoice() { return null; }',
        '// line 3',
        'const pickModelOrAskForKey = (vendor) => {',
        '  return vendor;',
        '};',
      ].join('\n')
    );

    // 1. Shifted range negative control
    writeFileSync(
      path.join(docsDir, 'chat/slash-commands.mdx'),
      'Model switch calls `pickModelOrAskForKey` (`packages/cli/src/chat/tui/App.tsx:1-2`).\n'
    );
    const shifted = checkCitationSymbols({ omegaDir, docsDir });
    assert.equal(shifted.checked, 1);
    assert.equal(shifted.passed, 0);
    assert.equal(shifted.violations.length, 1);
    assert.match(shifted.violations[0], /symbol `pickModelOrAskForKey` not found in packages\/cli\/src\/chat\/tui\/App\.tsx:1-2/);

    // 2. Attempting to baseline a zero-baseline page still fails
    const key = citationFailureKey('chat/slash-commands.mdx', {
      rawSymbol: 'pickModelOrAskForKey',
      citedFile: 'packages/cli/src/chat/tui/App.tsx',
      startLine: 1,
      endLine: 2,
    });
    const attemptedExempt = checkCitationSymbols({ omegaDir, docsDir, baseline: [key] });
    assert.ok(
      attemptedExempt.violations.some((v) => v.includes('baseline forbids exemption on zero-baseline page')),
      attemptedExempt.violations.join('\n')
    );

    // 3. Missing file and out-of-bounds range fail even on non-zero-baseline pages
    writeFileSync(
      path.join(docsDir, 'guides/bad.mdx'),
      [
        'Missing: `ghostFn` (`packages/cli/src/chat/tui/missing.ts:1-5`).',
        'OOB: `pickModelOrAskForKey` (`packages/cli/src/chat/tui/App.tsx:4-500`).',
      ].join('\n')
    );
    const oobRes = checkCitationSymbols({ omegaDir, docsDir });
    assert.ok(oobRes.violations.some((v) => v.includes('does not exist')));
    assert.ok(oobRes.violations.some((v) => v.includes('out of bounds')));
  });
});

test('check-citation-symbols CLI exits 0 on passing fixture and non-zero on failing symbol-out-of-range fixture', () => {
  withFixture(({ omegaDir, docsDir }) => {
    writeFileSync(
      path.join(omegaDir, 'packages/memory/src/stores/memory.ts'),
      ['// header', 'export function admittedMemoryRecords() {', '  return [];', '}'].join('\n')
    );
    const page = path.join(docsDir, 'reference/memory/04-governance.mdx');

    // Passing CLI invocation
    writeFileSync(page, '`admittedMemoryRecords`: `packages/memory/src/stores/memory.ts:2-4`.\n');
    const okOut = execFileSync(
      process.execPath,
      [CLI_SCRIPT, '--omega', omegaDir, '--docs', docsDir, '--no-baseline'],
      { encoding: 'utf8' }
    );
    assert.match(okOut, /check-citation-symbols: OK/);

    // Failing negative control CLI invocation (shifted to line 1 where symbol does not appear)
    writeFileSync(page, '`admittedMemoryRecords`: `packages/memory/src/stores/memory.ts:1`.\n');
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [CLI_SCRIPT, '--omega', omegaDir, '--docs', docsDir, '--no-baseline'],
          { encoding: 'utf8', stdio: 'pipe' }
        ),
      (err) => {
        assert.equal(err.status, 1);
        assert.match(String(err.stderr), /symbol `admittedMemoryRecords` not found in packages\/memory\/src\/stores\/memory\.ts:1/);
        return true;
      }
    );
  });
});
