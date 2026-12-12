#!/usr/bin/env node
// Docs policy linter for billing accuracy, Falcon AI credit rules, and deprecated classic Simulate routes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const POLICY_RULES = [
  {
    id: 'falcon-ai-per-turn-credit',
    pattern: /costs one AI credit|one credit per (?:turn|message|prompt|chat)/i,
    message: 'Falcon AI bills by model token cost (1 credit = $0.01; zero-token turns bill nothing), not one credit per turn.',
  },
  {
    id: 'deprecated-classic-simulate-route',
    pattern: /\/dashboard\/simulate\/(?:agent-definitions|scenarios|test|personas)\b/i,
    message: 'Classic Simulation routes are deprecated; link to Environments (/docs/environments or /dashboard/simulate/environments).',
  },
  {
    id: 'retired-simulate-sidebar',
    pattern: /\b(?:open|choose|select|click|go to)\b.{0,20}\b(?:agent definitions?|personas)\b.{0,30}\bunder\s+\**simulate\b|\b(?:under\s+)?simulate\b\**(?:\s*(?:in the sidebar,?|,)\s*(?:open|select|choose|click)\s+|\s*(?:→|›|>)\s*)\**(?:agent definitions?|personas|scenarios|run simulation)\b/i,
    message: 'Use Connected agents for agent setup and the Personas tab in Environments.',
  },
  {
    id: 'simulate-zero-markup-conflict',
    pattern: /rl\s+environment[^\n]{0,80}0%\s*markup|0%\s*markup[^\n]{0,80}rl\s+environment/i,
    message: 'Do not claim 0% markup on Simulate RL environment model usage.',
  },
];

function walkDocs(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkDocs(full, out);
    else if (/\.(?:mdx|md)$/.test(entry.name)) out.push(full);
  }
  return out;
}

export function lintDocsPolicies(rootDir = ROOT) {
  const docsDir = path.join(rootDir, 'src/pages/docs');
  const violations = [];
  for (const file of walkDocs(docsDir)) {
    const rel = path.relative(rootDir, file);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      for (const rule of POLICY_RULES) {
        if (rule.pattern.test(lines[i])) {
          violations.push({
            rule: rule.id,
            file: rel,
            line: i + 1,
            snippet: lines[i].trim().slice(0, 140),
            message: rule.message,
          });
        }
      }
    }
  }
  return violations;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2] ? path.resolve(process.argv[2]) : ROOT;
  const violations = lintDocsPolicies(target);
  if (violations.length) {
    for (const v of violations) {
      console.error(`[${v.rule}] ${v.file}:${v.line}: ${v.message}\n  ${v.snippet}`);
    }
    process.exit(1);
  }
  console.log('check-docs-policies: 0 violations');
}
