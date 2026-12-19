#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ZERO_BASELINE_PREFIXES,
  checkCitationSymbols,
} from './lib/citation-symbols.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_DOCS_DIR = path.join(REPO_ROOT, 'src/pages/docs/omega');
const DEFAULT_BASELINE_PATH = path.join(
  REPO_ROOT,
  'src/data/omega-citation-symbols-baseline.json'
);

function parseArgs(argv) {
  const args = {
    omegaDir: process.env.OMEGA_CHECKOUT_DIR || '',
    docsDir: DEFAULT_DOCS_DIR,
    baselinePath: DEFAULT_BASELINE_PATH,
    noBaseline: false,
    updateBaseline: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--omega') args.omegaDir = argv[++i] || '';
    else if (token === '--docs') args.docsDir = argv[++i] || '';
    else if (token === '--baseline') args.baselinePath = argv[++i] || '';
    else if (token === '--no-baseline') args.noBaseline = true;
    else if (token === '--update-baseline') args.updateBaseline = true;
    else if (token === '--help' || token === '-h') {
      console.log(
        'Usage: node scripts/omega/check-citation-symbols.mjs --omega <omega-checkout> [--docs <dir>] [--baseline <json> | --no-baseline] [--update-baseline]'
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${token}`);
      process.exit(2);
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
if (!args.omegaDir) {
  console.error(
    'check-citation-symbols: missing --omega <omega checkout> (or OMEGA_CHECKOUT_DIR env var)'
  );
  process.exit(2);
}
if (!existsSync(args.omegaDir)) {
  console.error(`check-citation-symbols: omega directory not found: ${args.omegaDir}`);
  process.exit(2);
}
if (!existsSync(args.docsDir)) {
  console.error(`check-citation-symbols: docs directory not found: ${args.docsDir}`);
  process.exit(2);
}

let baseline = [];
if (!args.noBaseline && !args.updateBaseline && existsSync(args.baselinePath)) {
  const parsed = JSON.parse(readFileSync(args.baselinePath, 'utf8'));
  baseline = Array.isArray(parsed.entries) ? parsed.entries : [];
}

if (args.updateBaseline) {
  const result = checkCitationSymbols({
    omegaDir: args.omegaDir,
    docsDir: args.docsDir,
    baseline: [],
    zeroBaselinePrefixes: DEFAULT_ZERO_BASELINE_PREFIXES,
  });
  const forbidden = result.currentFailures.filter((key) => {
    const rel = key.split('::')[0];
    return DEFAULT_ZERO_BASELINE_PREFIXES.some((p) =>
      p.endsWith('/') ? rel.startsWith(p) : rel === p
    );
  });
  if (forbidden.length > 0) {
    console.error(
      `check-citation-symbols: refusing to baseline ${forbidden.length} violation(s) on zero-baseline pages:`
    );
    for (const f of forbidden) console.error(`  - ${f}`);
    process.exit(1);
  }
  const lockPath = path.join(REPO_ROOT, 'omega.lock.json');
  const lockCommit = existsSync(lockPath)
    ? JSON.parse(readFileSync(lockPath, 'utf8')).commit
    : null;
  const payload = {
    version: 1,
    about:
      'Grandfathered pre-existing symbol-out-of-range citations from upstream Omega docs. New regressions fail CI; pages under zeroBaselinePrefixes must remain at 0. Shrink via `node scripts/omega/check-citation-symbols.mjs --omega <checkout> --update-baseline`.',
    lockCommit,
    zeroBaselinePrefixes: DEFAULT_ZERO_BASELINE_PREFIXES,
    entries: result.currentFailures,
  };
  writeFileSync(args.baselinePath, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(
    `check-citation-symbols: wrote ${result.currentFailures.length} baseline entries (${result.passed}/${result.checked} passing) to ${path.relative(REPO_ROOT, args.baselinePath)}`
  );
  process.exit(0);
}

const result = checkCitationSymbols({
  omegaDir: args.omegaDir,
  docsDir: args.docsDir,
  baseline,
  zeroBaselinePrefixes: DEFAULT_ZERO_BASELINE_PREFIXES,
});

if (result.violations.length > 0) {
  console.error(
    `check-citation-symbols: FAIL (${result.violations.length} violation(s); ${result.passed}/${result.checked} checked citations matched)`
  );
  for (const v of result.violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `check-citation-symbols: OK (${result.passed}/${result.checked} citations matched; ${baseline.length} baselined; ${result.staleBaseline.length} stale baseline entries ready to shrink)`
);
