#!/usr/bin/env node
// Docs policy linter for billing accuracy, Falcon AI credit rules, deprecated routes,
// API key sharing hygiene, published fagi CLI commands, SDK metric counts, MCP catalog drift,
// and retired cookbook UI labels.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const PUBLISHED_FAGI_SUBCOMMANDS = new Set([
  'api',
  'auth',
  'completion',
  'datasets',
  'doctor',
  'epoch',
  'eval',
  'gateway',
  'help',
  'init',
  'profiles',
  'prompts',
  'run',
  'schema',
  'sim',
  'skills',
  'trace',
  'update',
  'version',
]);

export const UPCOMING_FAGI_SUBCOMMANDS = new Set(['settings', 'agents', 'github']);

const CLAUDE_OAUTH_FORBIDDEN_RE = /\banthropic-oauth\b|Claude\s*\(\s*Pro\s*\/\s*Max\s*\)|Claude\s+Pro\s*(?:\/|&|and|or)\s*Max|login\s+(?:claude|anthropic)\s+--oauth|Continue to Claude Sign-In|omega\s+login\s+(?:claude|anthropic)\s+--oauth|ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK|ANTHROPIC_OAUTH_BETA_HEADER|Claude Code impersonation|ToS gray area|You are Claude Code, Anthropic's official CLI for Claude/i;
const INTERNAL_TICKET_ID_RE = /\bOME-\d+\b|\bNEW_WALL\b|\bMeta-W-OPS\b|\b[A-Z0-9_-]+-EVIDENCE-r\d+\.json\b/;
const ZERO_MARKUP_RE = /\b(?:0%|zero)\s+markup\b/i;

const UPCOMING_FAGI_NOTICE_RE = /Upcoming CLI release|not in published|not included in|later CLI release|not shipped in[^\n]*0\.3\.1/i;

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
  {
    id: 'unsafe-api-key-sharing',
    pattern: /API keys are visible to the \*?\*?Owner\*?\*? role only|ask an owner(?: or admin)? (?:to (?:generate or )?share|for the pair)/i,
    message: 'API keys are personal under Build -> Keys (/dashboard/keys); never tell users to ask an Owner or Admin to share keys.',
  },
  {
    id: 'send-to-qa-data-tab',
    pattern: /^(?![^\n]*\bnot (?:on|in|from) (?:the )?(?:dataset )?\**data\b)(?:[^\n]*send to qa[^\n]{0,200}(?:\bdata\b\**\s+tab|row (?:selection )?toolbar|dataset table)|[^\n]*(?:\bdata\b\**\s+tab|row (?:selection )?toolbar|dataset table)[^\n]{0,200}send to qa)/i,
    message: 'Send to QA lives on experiment result rows (selection bar), not on the dataset Data tab or its row toolbar.',
  },
  {
    id: 'best-of-n-generates-candidates',
    pattern: /N\s*>\s*1`?\s+candidate generations|best[ -]of[ -]n`?\s+generations/i,
    message: 'Best of N is a comparison view over stored scores; it does not generate N candidates.',
  },
  {
    id: 'jury-aggregation-labels',
    pattern: /(?:jury|aggregation)[^\n]{0,200}\b(?:majority vote|unanimous)\b|\b(?:majority vote|unanimous)\b[^\n]{0,200}(?:jury|aggregation)/i,
    message: 'Jury aggregation labels are exactly "Majority", "All pass" and "Weighted Average".',
  },
];

const COOKBOOK_RETIRED_RULES = [
  {
    id: 'retired-cookbook-label',
    pattern: /Prototype\s*→|open the Prototype tab|:50051\b|\bStart creating alerts\b|\bAgent Command Center\b|\banalyze_project_traces\b|\bsubmit_trace_scores\b/,
    message: 'Cookbook page contains a retired UI label, invalid gRPC port (:50051), or nonexistent external MCP tool name.',
  },
];

const LEGACY_REMOVED_MCP_TOOLS_RE = /\b(?:create_agent_version|create_scenario|create_simulation_test|get_scenario|get_simulation_test|get_test_execution|get_test_execution_analytics|list_scenarios|list_simulation_tests|run_simulation|update_scenario)\b/;

const RETIRED_UI_MENU_PATH_RE =
  /\bSettings\s*\*{0,2}\s*(?:>|→)\s*\*{0,2}\s*(?:AI Providers|Integrations)\b|\bUsage\s*&\s*Billing\b|\bGateway\s*\*{0,2}\s*(?:>|→)\s*\*{0,2}\s*(?:API Keys|MCP Tools)\b|\bSettings\s*\*{0,2}\s*(?:>|→)\s*\*{0,2}\s*Model Mapping\b/;

function stripInlineCodeAndQuotedLiterals(line) {
  return line
    .replace(/`[^`]*`/g, "")
    .replace(/"[^"]*"/g, "")
    .replace(/\(formerly[^)]*\)/gi, "");
}
const UNREGISTERED_LOCAL_GUARDRAILS_RE = /^\|\s*`(?:pii_detection|prompt_injection|secret_detection|sql_injection)`\s*\|/;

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
    const rel = path.relative(rootDir, file).split(path.sep).join('/');
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split('\n');
    const hasUpcomingNotice = UPCOMING_FAGI_NOTICE_RE.test(content);
    let inFence = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      for (const rule of POLICY_RULES) {
        if (rule.pattern.test(line)) {
          violations.push({
            rule: rule.id,
            file: rel,
            line: i + 1,
            snippet: line.trim().slice(0, 140),
            message: rule.message,
          });
        }
      }

      if (
        !inFence &&
        rel !== 'src/pages/docs/release-notes.mdx' &&
        !rel.startsWith('src/pages/docs/omega/')
      ) {
        const cleanedMenuLine = stripInlineCodeAndQuotedLiterals(line);
        if (RETIRED_UI_MENU_PATH_RE.test(cleanedMenuLine)) {
          violations.push({
            rule: 'retired-ui-menu-path',
            file: rel,
            line: i + 1,
            snippet: line.trim().slice(0, 140),
            message:
              'Retired Settings/Gateway/Billing menu path: use AI Gateway → Providers (BYOK), AI Gateway → Connectors & MCP, AI Gateway → Gateway keys, AI Gateway → Gateway settings → Model map, or Settings → Usage summary / Plans & pricing / Billing.',
          });
        }
      }

      if (rel.startsWith('src/pages/docs/cookbook/')) {
        for (const rule of COOKBOOK_RETIRED_RULES) {
          if (rule.pattern.test(line)) {
            violations.push({
              rule: rule.id,
              file: rel,
              line: i + 1,
              snippet: line.trim().slice(0, 140),
              message: rule.message,
            });
          }
        }
      }

      if (rel === 'src/pages/docs/falcon-ai/reference/mcp-tools.mdx') {
        if (LEGACY_REMOVED_MCP_TOOLS_RE.test(line) || /\b92 tools\b/i.test(line) || /\bPro:\s*100\b/.test(line)) {
          violations.push({
            rule: 'mcp-tools-catalog-drift',
            file: rel,
            line: i + 1,
            snippet: line.trim().slice(0, 140),
            message: 'MCP tools reference must match the current 16-group catalog and Free/Basic/Enterprise rate limits.',
          });
        }
      }


      if (CLAUDE_OAUTH_FORBIDDEN_RE.test(line)) {
        violations.push({
          rule: 'no-claude-oauth',
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: 'Docs must not advertise Claude Pro/Max OAuth pooling or legacy Anthropic OAuth impersonation helpers.',
        });
      }

      if (INTERNAL_TICKET_ID_RE.test(line)) {
        violations.push({
          rule: 'no-internal-ids',
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: 'Public docs must not contain internal issue IDs or evidence filenames.',
        });
      }

      if (
        (rel.startsWith('src/pages/docs/command-center/') ||
          rel.startsWith('src/pages/docs/product/console/') ||
          rel.startsWith('src/pages/docs/get-started/migrate/')) &&
        ZERO_MARKUP_RE.test(line)
      ) {
        violations.push({
          rule: 'no-zero-percent-markup',
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: 'Avoid claiming "0% markup" / "zero markup" for managed gateway credits.',
        });
      }

      if (rel.startsWith('src/pages/docs/cookbook/falcon-ai/') && /\*\*Feed\*\*\s+tab/i.test(line)) {
        violations.push({
          rule: 'no-retired-feed-tab',
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: 'Use the Error Feed sidebar page instead of the retired "**Feed** tab" label.',
        });
      }

      if (rel === 'src/pages/docs/sdk/evals/metrics/index.mdx') {
        if (/\b76\+/.test(line) || UNREGISTERED_LOCAL_GUARDRAILS_RE.test(line)) {
          violations.push({
            rule: 'sdk-local-metrics-drift',
            file: rel,
            line: i + 1,
            snippet: line.trim().slice(0, 140),
            message: 'SDK local metrics index must reflect the 72 registered local metrics and omit unregistered local guardrail names.',
          });
        }
      }

      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        continue;
      }

      if (inFence) {
        const matches = line.matchAll(/(?:^|[\s|`'"])fagi\s+([a-z][a-z0-9-]*)/g);
        for (const m of matches) {
          const subcmd = m[1];
          if (PUBLISHED_FAGI_SUBCOMMANDS.has(subcmd)) continue;
          if (UPCOMING_FAGI_SUBCOMMANDS.has(subcmd) && hasUpcomingNotice) continue;
          violations.push({
            rule: 'unverified-fagi-cli-command',
            file: rel,
            line: i + 1,
            snippet: line.trim().slice(0, 140),
            message: `\`fagi ${subcmd}\` is not in published @future-agi/cli 0.3.1 (mark upcoming commands explicitly or use the supported CLI).`,
          });
        }
      }
    }
  }
  const refDataDir = path.join(rootDir, 'src/data/reference');
  const walkJson = (dir, out = []) => {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkJson(full, out);
      else if (entry.name.endsWith('.json')) out.push(full);
    }
    return out;
  };
  for (const file of walkJson(refDataDir)) {
    const rel = path.relative(rootDir, file).split(path.sep).join('/');
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (CLAUDE_OAUTH_FORBIDDEN_RE.test(lines[i])) {
        violations.push({
          rule: 'no-claude-oauth-reference-data',
          file: rel,
          line: i + 1,
          snippet: lines[i].trim().slice(0, 140),
          message: 'Reference JSON must not advertise Claude Pro/Max OAuth pooling or legacy Anthropic OAuth impersonation helpers.',
        });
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
