#!/usr/bin/env node
// Guard against Simulate / RL Environment / Epoch pricing copy disclosing
// internal markup multipliers (1.2x / 1.2× / 20% markup) or claiming 0% markup / at cost.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED_EXTS = new Set([".md", ".mdx", ".astro", ".ts", ".tsx", ".json"]);
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", ".astro"]);
const MAX_FILE_BYTES = 500_000;

const SIMULATE_SUBJECT_RE = /\b(?:simulate|rl\s+environments?|rl\s+envs?|epochs?)\b/i;
const FORBIDDEN_MARKUP_RE =
  /(?:1\.2\s*[x×]|20%\s*(?:model\s*)?markup|markup\s+of\s+20%|`?0(?:\.0)?%`?\s*-?\s*markup|\bno\s+markup\b|\bat[- ]cost\b)/i;

// Strip parenthetical 0% markup clauses that are explicitly scoped to AI Gateway
// or third-party paid tool pass-throughs (e.g. frontmatter summaries listing surfaces).
const SCOPED_GATEWAY_CLAUSE_RE =
  /\b(?:ai\s+gateway(?:\s+direct\s+model\s+usage|\s+managed\s+model\s+credits)?|third-party\s+paid\s+tool(?:s)?|3rd-party\s+paid\s+(?:instant\s+)?tool(?:s)?)\s*\([^)]*0(?:\.0)?%[^)]*markup[^)]*\)/gi;

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (ALLOWED_EXTS.has(path.extname(entry.name).toLowerCase())) {
      const stat = fs.statSync(full);
      if (stat.size <= MAX_FILE_BYTES) {
        out.push(full);
      }
    }
  }
  return out;
}

export function checkLineForPricingViolations(line) {
  const segments = line
    .split("|")
    .flatMap((cell) => cell.split(/(?<=[.!?])\s+/));

  const matches = [];
  for (const rawSegment of segments) {
    const cleaned = rawSegment.replace(SCOPED_GATEWAY_CLAUSE_RE, "");
    if (!SIMULATE_SUBJECT_RE.test(cleaned)) continue;
    const hit = cleaned.match(FORBIDDEN_MARKUP_RE);
    if (hit) {
      matches.push(hit[0]);
    }
  }
  return matches;
}

export function lintPricingCopy(rootDir = ROOT) {
  const srcDir = path.join(rootDir, "src");
  const violations = [];
  for (const file of walkFiles(srcDir)) {
    const rel = path.relative(rootDir, file);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
      const hits = checkLineForPricingViolations(lines[i]);
      if (hits.length > 0) {
        violations.push({
          file: rel,
          line: i + 1,
          hits,
          snippet: lines[i].trim().slice(0, 160),
          message:
            "Simulate / RL Environments / Epochs copy must not state 1.2x/1.2×, 20% markup, 0% markup, or at-cost claims.",
        });
      }
    }
  }
  return violations;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2] ? path.resolve(process.argv[2]) : ROOT;
  const violations = lintPricingCopy(target);
  if (violations.length > 0) {
    for (const v of violations) {
      console.error(
        `[pricing-copy-guard] ${v.file}:${v.line}: ${v.message} (matched: ${v.hits.join(", ")})\n  ${v.snippet}`
      );
    }
    process.exit(1);
  }
  console.log("check-pricing-copy: 0 violations");
}
