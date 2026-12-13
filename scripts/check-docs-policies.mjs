#!/usr/bin/env node
// Docs policy linter for billing accuracy, Falcon AI credit rules, deprecated classic Simulate routes,
// and self-hosting code-executor isolation accuracy.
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
    id: 'simulate-zero-markup-conflict',
    pattern: /rl\s+environment[^\n]{0,80}0%\s*markup|0%\s*markup[^\n]{0,80}rl\s+environment/i,
    message: 'Do not claim 0% markup on Simulate RL environment model usage.',
  },
  {
    id: 'selfhost-code-executor-privileged',
    pathPrefix: 'src/pages/docs/self-hosting',
    pattern: /code-executor[^\n]{0,90}privileged:\s*true|privileged:\s*true[^\n]{0,90}code-executor|privileged\s+`?code-executor`?/i,
    allowLine: /without\s+`?privileged:\s*true`?|not\s+`?privileged|privileged:\s*false|does not run\s+`?privileged/i,
    message: 'code-executor runs unprivileged (privileged: false with nsjail, seccomp, NET_ADMIN, and AppArmor).',
  },
  {
    id: 'selfhost-builtin-sandbox',
    pathPrefix: 'src/pages/docs/self-hosting',
    pattern: /built-in\s+(?:python\s+)?sandbox/i,
    allowLine: /no\s+built-in\s+(?:python\s+)?sandbox|removed\s+built-in\s+sandbox/i,
    message: 'Do not describe a removed built-in sandbox inside the app container; code evals use the dedicated code-executor container.',
  },
  {
    id: 'selfhost-sandbox-profile-active',
    pathPrefix: 'src/pages/docs/self-hosting',
    pattern: /COMPOSE_PROFILES=sandbox|`sandbox`\s+profile\s+(?:adds|enables|runs|switches|moves|publishes)/i,
    allowLine: /legacy|no-op|ignored|harmless|no\s+`?sandbox`?\s+profile/i,
    message: 'code-executor starts by default with no profile; COMPOSE_PROFILES=sandbox is only a harmless legacy no-op.',
  },
  {
    id: 'selfhost-code-executor-local-fallback',
    pathPrefix: 'src/pages/docs/self-hosting',
    pattern: /(?:CODE_EXECUTOR_LOCAL_FALLBACK|codeExecutor\.localFallback)\s*=\s*true/i,
    allowLine: /has no effect|always refuses|refused|never runs|no-op|ignored|does not/i,
    message: 'Do not offer CODE_EXECUTOR_LOCAL_FALLBACK=true or codeExecutor.localFallback=true as a working fallback; it has no effect.',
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
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      for (const rule of POLICY_RULES) {
        if (rule.pathPrefix && !rel.startsWith(rule.pathPrefix)) continue;
        if (rule.pattern.test(lines[i])) {
          if (rule.allowLine && rule.allowLine.test(lines[i])) continue;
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
