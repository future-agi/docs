#!/usr/bin/env node
// Guard against unapproved pricing multiplier or zero-markup claims on
// Simulate, RL Environments, or Epochs documentation copy.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED_EXTS = new Set([".md", ".mdx", ".astro", ".ts", ".tsx", ".json"]);
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", ".astro"]);
const MAX_FILE_BYTES = 500_000;

const SIMULATE_SUBJECT_RE = /\b(?:simulate|rl\s+environments?|rl\s+envs?|epochs?)\b/i;
const GATEWAY_SCOPED_LINE_RE =
  /\b(?:ai\s+gateway|third-party\s+paid\s+tools?|3rd-party\s+paid\s+(?:instant\s+)?tools?|byok)\b/i;
const FORBIDDEN_MARKUP_RE =
  /(?:1\.20?\s*[x×]|20(?:\.0)?%\s*(?:(?:model|upstream)\s+)?markup|markup\s+of\s+20(?:\.0)?%|[*_`]*0(?:\.0)?%[*_`]*\s*-?\s*(?:(?:model|upstream)\s+)?markup|\bno\s+(?:(?:model|upstream)\s+)?markup\b|\bat[- ]cost\b)/i;

// Strip explicitly scoped AI Gateway or third-party paid tool pass-through clauses
// (for example, frontmatter summaries or table notes listing multiple surfaces).
const SCOPED_GATEWAY_CLAUSE_RE =
  /\b(?:ai\s+gateway(?:\s+direct\s+model\s+usage|\s+managed\s+model\s+credits)?|third-party\s+paid\s+tool(?:s)?|3rd-party\s+paid\s+(?:instant\s+)?tool(?:s)?)\s*\([^)]*(?:0(?:\.0)?%|no)[^)]*markup[^)]*\)/gi;

const HEADING_RE = /^(#{1,6})\s+(.*)$/;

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

export function checkLineForPricingViolations(line, { inheritedSimulateContext = false } = {}) {
  const cleaned = line.replace(SCOPED_GATEWAY_CLAUSE_RE, "");
  const lineHasSimulate = SIMULATE_SUBJECT_RE.test(cleaned);
  const effectiveSimulate =
    lineHasSimulate || (inheritedSimulateContext && !GATEWAY_SCOPED_LINE_RE.test(cleaned));

  if (!effectiveSimulate) return [];

  const hit = cleaned.match(FORBIDDEN_MARKUP_RE);
  return hit ? [hit[0]] : [];
}

export function lintPricingCopy(rootDir = ROOT) {
  const srcDir = path.join(rootDir, "src");
  const violations = [];
  for (const file of walkFiles(srcDir)) {
    const rel = path.relative(rootDir, file);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    const headingStack = [];
    let paraHasSimulate = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed === "") {
        paraHasSimulate = false;
        continue;
      }

      const headingMatch = trimmed.match(HEADING_RE);
      if (headingMatch) {
        const level = headingMatch[1].length;
        while (headingStack.length > 0 && headingStack[headingStack.length - 1].level >= level) {
          headingStack.pop();
        }
        headingStack.push({
          level,
          hasSimulate: SIMULATE_SUBJECT_RE.test(headingMatch[2]),
        });
        paraHasSimulate = false;
      }

      const isTableRow = trimmed.startsWith("|");
      if (isTableRow) {
        paraHasSimulate = false;
      }

      const inheritedSimulateContext =
        !isTableRow && (paraHasSimulate || headingStack.some((h) => h.hasSimulate));
      const hits = checkLineForPricingViolations(line, { inheritedSimulateContext });

      if (!isTableRow && !headingMatch && SIMULATE_SUBJECT_RE.test(line)) {
        paraHasSimulate = true;
      }

      if (hits.length > 0) {
        violations.push({
          file: rel,
          line: i + 1,
          hits,
          snippet: trimmed.slice(0, 160),
          message:
            "Simulate / RL Environments / Epochs copy must not state unapproved pricing multipliers, zero-markup, or at-cost claims.",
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
