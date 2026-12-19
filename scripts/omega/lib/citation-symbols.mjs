import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Pages that must maintain zero baseline exemptions for symbol-in-range citations.
 */
export const DEFAULT_ZERO_BASELINE_PREFIXES = [
  'reference/memory/',
  'tutorials/02-memory.mdx',
  'chat/slash-commands.mdx',
];

const CITATION_PATTERNS = [
  // `Symbol` (`packages/.../file.ts:10-20`)
  {
    kind: 'backtick-paren',
    re: /`([A-Za-z_][A-Za-z0-9_$.]{2,})`\s*\(`((?:packages|sdks|examples|scripts)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|mjs|py)):(\d+)(?:[-–](\d+))?`/g,
  },
  // (`Symbol`, `packages/.../file.ts:10-20`)
  {
    kind: 'paren-comma',
    re: /\(`([A-Za-z_][A-Za-z0-9_$.]{2,})`,\s*`((?:packages|sdks|examples|scripts)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|mjs|py)):(\d+)(?:[-–](\d+))?`/g,
  },
  // `Symbol`: `packages/.../file.ts:10-20`
  {
    kind: 'colon',
    re: /`([A-Za-z_][A-Za-z0-9_$.]{2,})`:\s*`((?:packages|sdks|examples|scripts)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|mjs|py)):(\d+)(?:[-–](\d+))?`/g,
  },
  // → Symbol  (packages/.../file.ts:10-20)  or  → Symbol  packages/.../file.ts:10-20
  {
    kind: 'arrow',
    re: /→\s+([A-Za-z_][A-Za-z0-9_$]{2,})(?:\(\))?\s+[(`]*((?:packages|sdks|examples|scripts)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|mjs|py)):(\d+)(?:[-–](\d+))?/g,
  },
];

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Filter out plain single lowercase English words (e.g. "enabled", "kinds", "mode")
 * so we only check real identifiers (camelCase, PascalCase, SCREAMING_SNAKE, snake_case,
 * dotted Type.member, etc.).
 */
export function isCheckableSymbol(rawSymbol) {
  if (!rawSymbol || typeof rawSymbol !== 'string') return false;
  if (rawSymbol.includes('/') || rawSymbol.includes('-')) return false;
  const leaf = rawSymbol.includes('.') ? rawSymbol.split('.').pop() : rawSymbol;
  if (!leaf || leaf.length < 3) return false;
  if (/^[a-z]+$/.test(leaf)) return false;
  return true;
}

/**
 * Extract all explicit symbol + source file:start[-end] citations from a markdown/MDX document.
 */
export function extractSymbolCitations(text) {
  const results = [];
  const lines = text.split('\n');
  let inFence = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    const trimmed = line.trimStart();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }

    for (const pattern of CITATION_PATTERNS) {
      // Inside code fences, only inspect ASCII architecture flow arrows (`→ Symbol  path:line`).
      if (inFence && pattern.kind !== 'arrow') continue;
      pattern.re.lastIndex = 0;
      let match;
      while ((match = pattern.re.exec(line)) !== null) {
        const rawSymbol = match[1];
        if (!isCheckableSymbol(rawSymbol)) continue;
        const symbol = rawSymbol.includes('.') ? rawSymbol.split('.').pop() : rawSymbol;
        const citedFile = match[2];
        const startLine = Number(match[3]);
        const endLine = match[4] ? Number(match[4]) : startLine;
        results.push({
          docLine: idx + 1,
          kind: pattern.kind,
          rawSymbol,
          symbol,
          citedFile,
          startLine,
          endLine,
        });
      }
    }
  }

  return results;
}

/**
 * Verify that `symbol` appears as a whole-word identifier within lines [startLine, endLine] (1-based inclusive).
 */
export function symbolMatchesRange(symbol, sourceLines, startLine, endLine) {
  if (!Array.isArray(sourceLines)) {
    return { ok: false, reason: 'missing_file' };
  }
  if (startLine < 1 || endLine < startLine || endLine > sourceLines.length) {
    return { ok: false, reason: 'out_of_bounds', totalLines: sourceLines.length };
  }
  const slice = sourceLines.slice(startLine - 1, endLine).join('\n');
  const wordRe = new RegExp(`\\b${escapeRegExp(symbol)}\\b`);
  if (!wordRe.test(slice)) {
    return { ok: false, reason: 'symbol_not_in_range' };
  }
  return { ok: true };
}

export function citationFailureKey(relDocPath, citation) {
  const range =
    citation.endLine !== citation.startLine
      ? `${citation.startLine}-${citation.endLine}`
      : `${citation.startLine}`;
  return `${relDocPath}::${citation.rawSymbol}::${citation.citedFile}:${range}`;
}

function walkMdx(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMdx(full));
    else if (entry.name.endsWith('.mdx') || entry.name.endsWith('.md')) out.push(full);
  }
  return out.sort();
}

function isZeroBaselinePage(relPath, prefixes) {
  return prefixes.some((prefix) =>
    prefix.endsWith('/') ? relPath.startsWith(prefix) : relPath === prefix
  );
}

/**
 * Verify every symbol + file:line[-end] citation in `docsDir` against `omegaDir`.
 *
 * Returns `{ checked, passed, violations, staleBaseline, currentFailures }`.
 */
export function checkCitationSymbols({
  omegaDir,
  docsDir,
  baseline = [],
  zeroBaselinePrefixes = DEFAULT_ZERO_BASELINE_PREFIXES,
}) {
  const fileCache = new Map();
  const getSourceLines = (relFile) => {
    if (!fileCache.has(relFile)) {
      const abs = path.join(omegaDir, ...relFile.split('/'));
      fileCache.set(relFile, existsSync(abs) ? readFileSync(abs, 'utf8').split('\n') : null);
    }
    return fileCache.get(relFile);
  };

  const baselineSet = new Set(baseline);
  const violations = [];
  const currentFailureKeys = new Set();
  let checked = 0;
  let passed = 0;

  // Enforce zero-baseline-prefix policy even on the baseline file itself
  for (const entry of baselineSet) {
    const relPage = entry.split('::')[0];
    if (isZeroBaselinePage(relPage, zeroBaselinePrefixes)) {
      violations.push(
        `baseline forbids exemption on zero-baseline page "${relPage}": ${entry}`
      );
    }
  }

  for (const file of walkMdx(docsDir)) {
    const relDoc = path.relative(docsDir, file).split(path.sep).join('/');
    const text = readFileSync(file, 'utf8');
    const citations = extractSymbolCitations(text);

    for (const c of citations) {
      checked += 1;
      const lines = getSourceLines(c.citedFile);
      const verdict = symbolMatchesRange(c.symbol, lines, c.startLine, c.endLine);
      if (verdict.ok) {
        passed += 1;
        continue;
      }

      const range =
        c.endLine !== c.startLine ? `${c.startLine}-${c.endLine}` : `${c.startLine}`;
      const key = citationFailureKey(relDoc, c);
      currentFailureKeys.add(key);

      // Missing files and out-of-bounds ranges are always hard errors (never baselined)
      if (verdict.reason === 'missing_file') {
        violations.push(
          `${relDoc}:${c.docLine}: cited file "${c.citedFile}:${range}" for \`${c.rawSymbol}\` does not exist`
        );
        continue;
      }
      if (verdict.reason === 'out_of_bounds') {
        violations.push(
          `${relDoc}:${c.docLine}: cited range "${c.citedFile}:${range}" for \`${c.rawSymbol}\` is out of bounds (file has ${verdict.totalLines} lines)`
        );
        continue;
      }

      const zeroExempt = isZeroBaselinePage(relDoc, zeroBaselinePrefixes);
      if (zeroExempt || !baselineSet.has(key)) {
        violations.push(
          `${relDoc}:${c.docLine}: symbol \`${c.rawSymbol}\` not found in ${c.citedFile}:${range}`
        );
      }
    }
  }

  const staleBaseline = [...baselineSet].filter((k) => !currentFailureKeys.has(k)).sort();
  return {
    checked,
    passed,
    violations,
    staleBaseline,
    currentFailures: [...currentFailureKeys].sort(),
  };
}
