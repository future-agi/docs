#!/usr/bin/env node
// Fail-closed pricing copy guard:
// - Never disclose an RL/Simulate/Epoch markup multiplier (1.2x, 1.2×, 20% markup).
// - Never falsely claim "0% markup", "no markup", or "at-cost" on RL environments / Epochs
//   (0% pass-through markup applies to AI Gateway BYOK / direct model routing only).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXT_RE = /\.(?:md|mdx|astro|ts|tsx|json)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', '.astro', '__fixtures__', 'reference']);

const RL_CONTEXT_RE = /\b(?:rl\s+environments?|rl\s+envs?|simulate|epochs?)\b/i;
const PRICING_CONTEXT_RE = /\b(?:markup|billing|credits?|price|pricing|provider\s+list|pass[- ]through|rl\s+environments?|rl\s+envs?|simulate|epochs?)\b/i;
const GATEWAY_SCOPED_RE = /\b(?:ai\s+gateway|gateway|byok|direct\s+(?:ai\s+)?gateway|third[- ]party\s+paid|agent\s+command\s+center)\b/i;
const MARKUP_DISCLOSURE_RE = /(?:(?<![\d.])1\.2[x×]|20%\s*markup)/i;
const FALSE_ZERO_MARKUP_RE = /(?:(?<!\d)0%\s*(?:pass[- ]through\s+)?markup|\bno\s+markup\b|\bat[- ]cost\b)/i;

function walkSrc(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSrc(full, out);
    else if (EXT_RE.test(entry.name)) out.push(full);
  }
  return out;
}

export function lintPricingCopy(rootDir = ROOT) {
  const srcDir = path.join(rootDir, 'src');
  const violations = [];
  for (const file of walkSrc(srcDir)) {
    const rel = path.relative(rootDir, file);
    if (rel.endsWith('.test.mjs') || rel.endsWith('.test.ts')) continue;
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    let inRlParagraph = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) {
        inRlParagraph = false;
        continue;
      }
      const hasRl = RL_CONTEXT_RE.test(line);
      if (hasRl) inRlParagraph = true;
      const hasGateway = GATEWAY_SCOPED_RE.test(line);

      if (MARKUP_DISCLOSURE_RE.test(line) && (hasRl || inRlParagraph || PRICING_CONTEXT_RE.test(line))) {
        violations.push({
          rule: 'no-rl-markup-disclosure',
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: 'Do not disclose RL/platform markup multipliers (1.2x / 1.2× / 20% markup).',
        });
      }

      if (FALSE_ZERO_MARKUP_RE.test(line) && (hasRl || inRlParagraph) && !hasGateway) {
        violations.push({
          rule: 'no-false-zero-markup-on-rl',
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: 'Do not claim 0% markup / no markup / at-cost for RL environments, Simulate, or Epochs (0% markup is AI Gateway BYOK only).',
        });
      }
    }
  }
  return violations;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2] ? path.resolve(process.argv[2]) : ROOT;
  const violations = lintPricingCopy(target);
  if (violations.length) {
    for (const v of violations) {
      console.error(`[${v.rule}] ${v.file}:${v.line}: ${v.message}\n  ${v.snippet}`);
    }
    process.exit(1);
  }
  console.log('check-pricing-copy: 0 violations');
}
