#!/usr/bin/env node
// Docs policy linter for billing accuracy, Falcon AI credit rules, deprecated routes, retired eval packages,
// API key sharing hygiene, published fagi CLI commands, SDK metric counts, MCP catalog drift,
// retired cookbook UI labels, and unlabelled TrajectDB-vs-competitor benchmark claims (OME-1675).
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

const CLAUDE_OAUTH_FORBIDDEN_RE = /ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK|ANTHROPIC_OAUTH_BETA_HEADER|Claude Code impersonation|ToS gray area|You are Claude Code, Anthropic's official CLI for Claude/i;
const INTERNAL_TICKET_ID_RE = /\bOME-\d+\b|\bNEW_WALL\b|\bMeta-W-OPS\b|\b[A-Z0-9_-]+-EVIDENCE-r\d+\.json\b/;
const ZERO_MARKUP_RE = /\b(?:0%|zero)\s+markup\b/i;
const PREVIOUS_SANDBOX_RATE_RE = /\$0\.(?:030?\/vCPU-h|008\/GiB-h|00000833|00000222|092\b|156\b|048\/vCPU-h|015\/GiB-h)/i;

export function staleSandboxRate(line) {
  // Deployment rates and snapshot storage remain valid.
  return line.split(/\.\s+/).some(sentence =>
    /\b(?:sandbox(?:es)?|standard|performance|epochs?|simulation|compute|deployments?)\b|\/(?:vCPU|GiB)-h/i.test(sentence) &&
    PREVIOUS_SANDBOX_RATE_RE.test(sentence) &&
    (!/\bdeployments?\b/i.test(sentence) || /\bsandbox(?:es)?\b/i.test(sentence))
  );
}

const UPCOMING_FAGI_NOTICE_RE = /Upcoming CLI release|not in published|not included in|later (?:`?@future-agi\/cli`? |CLI )release|not shipped in[^\n]*0\.3\.1/i;
// A prose line that itself says the command is not available (e.g. "`fagi deploy` is not part of `fagi`").
const LINE_UNAVAILABLE_FAGI_RE = /\bupcoming\b|not present in|not part of `?fagi`?/i;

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
    // OME-2164: billing formulas with a markup variable, e.g. (actual_cost_usd * markup), are internal.
    id: 'public-markup-formula',
    pattern: /[\w)]\s+\*\s+markup\b|\bmarkup\s+\*\s+[\w(]|\w\*markup\b/i,
    message: 'Do not publish a billing formula with a markup variable; say what is billed (Falcon AI: AI credits from the model cost of each turn).',
  },
  {
    id: 'unsafe-api-key-sharing',
    pattern: /API keys are visible to the \*?\*?Owner\*?\*? role only|ask an owner(?: or admin)? (?:to (?:generate or )?share|for the pair)/i,
    message: 'API keys are personal under Build -> Keys (/dashboard/keys); never tell users to ask an Owner or Admin to share keys.',
  },
  {
    id: 'retired-billing-portal-url',
    pattern: /app\.futureagi\.com\/billing\/(?:credits|subscribe)\b/i,
    message: 'The portal has no /billing/credits or /billing/subscribe route: link /dashboard/settings/billing or /dashboard/settings/pricing.',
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
    message: 'Use the server-accepted aggregation_function values: Weighted Average (`weighted_avg`), Average (`avg`), Minimum (`min`), Maximum (`max`), or Pass Rate (`pass_rate`).',
  },
  {
    id: 'unshipped-leaderboards-ui',
    pattern: /Evaluate\s*\*{0,2}\s*(?:→|>)\s*\*{0,2}\s*Leaderboards\b|experiment(?:'s|’s)\s+\*{0,2}Leaderboard\*{0,2}\s+tab\b/i,
    message: 'Cross-dataset Leaderboards and an experiment Leaderboard tab are not yet available in the app UI; do not document Evaluate -> Leaderboards or an experiment Leaderboard tab as live.',
  },
];

// OME-2164: ai-evaluation, agent-opt and agent-simulate were retired for Agent Learning Kit. Their
// install lines and the retired TypeScript package may appear only where a reader is migrating away
// from them: the deprecations page, migration guides and dated release notes. Generated Omega pages
// are fixed upstream, so they are not checked here.
const RETIRED_PACKAGE_RE = /pip install\s+(?:-[-\w]+\s+)*['"]?(?:ai-evaluation|agent-opt|agent-simulate)\b|@future-agi\/ai-evaluation\b/;

export function retiredPackageMentionAllowed(rel) {
  return rel === 'src/pages/docs/deprecations.mdx'
    || rel === 'src/pages/docs/release-notes.mdx'
    || rel.startsWith('src/pages/docs/release-notes/')
    || rel.startsWith('src/pages/docs/omega/')
    || /\/migrate(?:-[\w-]+)?\.mdx?$/.test(rel);
}

const COOKBOOK_RETIRED_RULES = [
  {
    id: 'retired-cookbook-label',
    pattern: /Prototype\s*→|open the Prototype tab|:50051\b|\bStart creating alerts\b|\bAgent Command Center\b|\banalyze_project_traces\b|\bsubmit_trace_scores\b/,
    message: 'Cookbook page contains a retired UI label, invalid gRPC port (:50051), or nonexistent external MCP tool name.',
  },
];

const LEGACY_REMOVED_MCP_TOOLS_RE = /\b(?:create_agent_version|create_scenario|create_simulation_test|get_scenario|get_simulation_test|get_test_execution|get_test_execution_analytics|list_scenarios|list_simulation_tests|run_simulation|update_scenario)\b/;

const RETIRED_UI_MENU_PATH_RE =
  /\bSettings\s*\*{0,2}\s*(?:>|→)\s*\*{0,2}\s*(?:AI Providers|Integrations)\b|\bGateway\s*\*{0,2}\s*(?:>|→)\s*\*{0,2}\s*(?:API Keys|MCP Tools)\b|\bSettings\s*\*{0,2}\s*(?:>|→)\s*\*{0,2}\s*Model Mapping\b/;

// Billing labels and flows that the Settings → Billing page does not render.
const UNSHIPPED_BILLING_UI_RE =
  /\bAdvanced limits\b|\bCredits\s*&\s*spend limit\b|\bCredit activity\b|\bBuy credits\b|\bSettings\s*\*{0,2}\s*(?:>|→)\s*\*{0,2}\s*Billing\s*\*{0,2}\s*(?:>|→)\s*\*{0,2}\s*History\b|\/docs\/billing\/guides\/credits\b/i;

function stripInlineCodeAndQuotedLiterals(line) {
  return line
    .replace(/`[^`]*`/g, "")
    .replace(/"[^"]*"/g, "")
    .replace(/\(formerly[^)]*\)/gi, "");
}
const UNREGISTERED_LOCAL_GUARDRAILS_RE = /^\|\s*`(?:pii_detection|prompt_injection|secret_detection|sql_injection)`\s*\|/;

// Self-hosted code evals run only in the dedicated, unprivileged code-executor container, which
// starts with the stack in Standalone and Distributed (no `sandbox` profile) and has no worker fallback.
const SELF_HOSTING_CODE_EXECUTOR_RULES = [
  {
    id: 'selfhost-sandbox-profile',
    pattern: /COMPOSE_PROFILES=[\w,]*\bsandbox\b|optional\s+`sandbox`|"sandbox profile"|`sandbox`\s+\(`code-executor`\)|`code-executor`\s+\(`sandbox`\)/,
    message: 'code-executor starts by default in Standalone and Distributed: do not tell readers to enable a `sandbox` profile for it.',
  },
  {
    id: 'selfhost-built-in-sandbox',
    pattern: /built-in sandbox|\bLandlock\b/i,
    message: 'There is no built-in sandbox in the app container and no Landlock fallback: code evals run only in code-executor.',
  },
  {
    id: 'selfhost-local-fallback',
    pattern: /(?:LOCAL_FALLBACK|localFallback)=true/,
    allow: /no effect/i,
    message: 'CODE_EXECUTOR_LOCAL_FALLBACK and codeExecutor.localFallback have no effect: never offer them as a working option.',
  },
  {
    id: 'selfhost-privileged-code-executor',
    pattern: /code-?executor[^\n]{0,120}privileged:\s*true|privileged:\s*true[^\n]{0,120}code-?executor/i,
    allow: /(?:without|not|no)\s+`?privileged:\s*true/i,
    message: 'code-executor runs with privileged: false in every setup.',
  },
];

// FI_BASE_URL is the platform API (:8000 on a Compose host); FI_TRACES_URL is the trace collector (:4318).
// Flags prose that sends readers to set FI_BASE_URL to the collector, and an uncommented export of FI_BASE_URL
// to a local :4318, unless the line names the exception (an SDK older than FI_TRACES_URL, or Node's @traceai/auto).
// Pages under src/pages/docs/omega/ are generated from the Omega repository, whose docs check guards the same rule.
export const FI_BASE_URL_COLLECTOR_RULE = {
  id: 'fi-base-url-collector',
  pattern: /\bset\s+`?FI_BASE_URL`?\s+to\s+(?:your\s+own\s+|the\s+|a\s+)?(?:trace\s+)?collector\b|^\s*(?:export\s+)?FI_BASE_URL=["']?https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):4318\b/i,
  allow: /@traceai\/auto|\bolder\b|below\s+1\.5/i,
  message: 'FI_BASE_URL is the platform API; point FI_TRACES_URL at the trace collector. Only an SDK older than FI_TRACES_URL or Node\'s @traceai/auto needs FI_BASE_URL set to the collector: say so on the same line.',
};

export function selfHostingCodeExecutorScope(rel) {
  return rel.startsWith('src/pages/docs/self-hosting')
    || rel.startsWith('src/pages/docs/cookbook/self-hosting/')
    || rel.startsWith('src/pages/docs/evaluation/');
}

// TrajectDB competitive benchmark claims. The 24-query ClickHouse cohort's
// aggregate P95 tail ratio (138.6x / 138.7x / 139.2x) and the related 207.2x /
// 442.8x figures are set by two full-text needle queries (A5/A6). They may only
// appear next to that needle disclosure and the measured TrajectDB version.
// Blanket "10x faster than ClickHouse" headlines are unsupported by the cohort
// (2.01x 24-query median; 1.94x 22-query median and 1.84x P95 ex-A5/A6).
// Any other "N x faster than <competitor>" claim must name the measured
// TrajectDB version (vX.Y.Z) on the same line. Cold GCS stateless P95 in the
// published TrajectDB README is 616.0 ms (not the superseded 431.3 ms figure).
const TRAJECTDB_TAIL_RATIO_RE = /(?:\b13[89]\.\d|\b207\.2|\b442\.8)\s*`?\s*[x×]/i;
const TRAJECTDB_NEEDLE_DISCLOSURE_RE = /\bA5\b[^\n]*\bA6\b|needle/i;
const TRAJECTDB_UNSUPPORTED_10X_RE =
  /\b10(?:\.0)?\s*`?\s*[x×][*_`\s]*(?:faster|quicker)\b[^\n|]{0,60}?\b(?:than|vs\.?|versus)\s+(?:\*+|`)?ClickHouse\b/i;
const COMPETITOR_MULTIPLIER_RE =
  /\d+(?:\.\d+)?\s*`?\s*[x×][*_`\s]*(?:faster|smaller|quicker|cheaper)\b[^\n|]{0,60}?\b(?:than|vs\.?|versus)\s+(?:\*+|`)?(?:ClickHouse|DuckDB|SQLite|Postgres(?:QL)?|Elasticsearch)\b/i;
// The version label must be attributed to TrajectDB ("TrajectDB v1.4.0" or
// "measured on v1.4.0"); a competitor's version (e.g. "DuckDB v2.0.1") does not count.
const TRAJECTDB_VERSION_RE = /\b(?:TrajectDB|measured on)\s+`?v\d+\.\d+\.\d+\b/i;
// The 138.6x-style tail ratios were measured on TrajectDB v1.4.0 only.
const TRAJECTDB_TAIL_RATIO_VERSION_RE = /\b(?:TrajectDB|measured on)\s+`?v1\.4\.0\b/i;
const SUPERSEDED_COLD_GCS_P95_RE = /\b431\.3\s*ms\b/;

export function checkTrajectdbClaimLine(line) {
  const hits = [];
  if (TRAJECTDB_TAIL_RATIO_RE.test(line)
    && !(TRAJECTDB_NEEDLE_DISCLOSURE_RE.test(line) && TRAJECTDB_TAIL_RATIO_VERSION_RE.test(line))) {
    hits.push('trajectdb-needle-tail-headline');
  }
  if (TRAJECTDB_UNSUPPORTED_10X_RE.test(line)) {
    hits.push('trajectdb-unsupported-10x-clickhouse');
  }
  if (COMPETITOR_MULTIPLIER_RE.test(line) && !TRAJECTDB_VERSION_RE.test(line)) {
    hits.push('unlabelled-competitor-multiplier');
  }
  if (/trajectdb|cold gcs|object[- ]store|\bp95\b/i.test(line) && SUPERSEDED_COLD_GCS_P95_RE.test(line)) {
    hits.push('trajectdb-superseded-cold-gcs-p95');
  }
  return hits;
}

const TRAJECTDB_CLAIM_MESSAGES = {
  'trajectdb-needle-tail-headline':
    'The 138.6x/138.7x-style TrajectDB vs ClickHouse tail ratio is set by needle queries A5/A6; state that and the measured TrajectDB version (v1.4.0) on the same line, or lead with the 2.01x 24-query median (1.94x 22-query median ex-A5/A6).',
  'trajectdb-unsupported-10x-clickhouse':
    'Do not claim "10x faster than ClickHouse"; the v1.4.0 Hot SSD cohort is 2.01x 24-query median (1.94x 22-query median and 1.84x P95 excluding A5/A6).',
  'unlabelled-competitor-multiplier':
    '"N x faster than <competitor>" claims must name the measured TrajectDB version ("TrajectDB vX.Y.Z" or "measured on vX.Y.Z") and baseline build on the same line.',
  'trajectdb-superseded-cold-gcs-p95':
    'Use the published 616.0 ms Cold GCS stateless P95 from the TrajectDB v1.4.0 benchmark report instead of 431.3 ms.',
};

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
    // Prose mentions of upcoming commands need the notice on the same line or above it, so a reader
    // sees it first: a footnote further down the page must not cover earlier mentions.
    let upcomingNoticeSeen = false;
    let inFence = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (UPCOMING_FAGI_NOTICE_RE.test(line)) upcomingNoticeSeen = true;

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
              'Retired Settings/Gateway/Billing menu path: use AI Gateway → Providers (BYOK), AI Gateway → Connectors & MCP, AI Gateway → Gateway keys, AI Gateway → Gateway settings → Model map, or Settings → Usage & Billing / Plans & Pricing / Billing.',
          });
        }
        if (UNSHIPPED_BILLING_UI_RE.test(cleanedMenuLine)) {
          violations.push({
            rule: 'unshipped-billing-ui',
            file: rel,
            line: i + 1,
            snippet: line.trim().slice(0, 140),
            message:
              'Billing label or flow not in the product: use Settings → Billing → Monthly Spend Limit, Usage Budgets (Add Budget), Data retention & log storage, or Invoice History.',
          });
        }
      }

      for (const ruleId of checkTrajectdbClaimLine(line)) {
        violations.push({
          rule: ruleId,
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: TRAJECTDB_CLAIM_MESSAGES[ruleId],
        });
      }

      if (
        !rel.startsWith('src/pages/docs/omega/') &&
        FI_BASE_URL_COLLECTOR_RULE.pattern.test(line) &&
        !FI_BASE_URL_COLLECTOR_RULE.allow.test(line)
      ) {
        violations.push({
          rule: FI_BASE_URL_COLLECTOR_RULE.id,
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: FI_BASE_URL_COLLECTOR_RULE.message,
        });
      }

      if (RETIRED_PACKAGE_RE.test(line) && !retiredPackageMentionAllowed(rel)) {
        violations.push({
          rule: 'retired-eval-package',
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: 'ai-evaluation, agent-opt and agent-simulate are retired: install agent-learning-kit (Python) or @future-agi/agent-learning-kit (TypeScript). Only the deprecations page, migration guides and release notes may name the old packages.',
        });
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

      if (selfHostingCodeExecutorScope(rel)) {
        for (const rule of SELF_HOSTING_CODE_EXECUTOR_RULES) {
          if (rule.pattern.test(line) && !(rule.allow && rule.allow.test(line))) {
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


      if (
        rel !== 'src/pages/docs/release-notes.mdx' &&
        !rel.startsWith('src/pages/docs/release-notes/') &&
        rel !== 'src/pages/docs/omega/help/changelog.mdx' &&
        rel !== 'src/pages/docs/omega/reference/packages/sandbox-hosted-provider.mdx' &&
        staleSandboxRate(line)
      ) {
        violations.push({
          rule: 'stale-sandbox-rate',
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: 'Use the Standard and Performance sandbox rates.',
        });
      }

      if (CLAUDE_OAUTH_FORBIDDEN_RE.test(line)) {
        violations.push({
          rule: 'no-claude-oauth',
          file: rel,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
          message: 'Docs must not advertise legacy Anthropic OAuth impersonation helpers.',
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

      // Code fences: any `fagi <cmd>` token. Prose: inline code spans that start with `fagi <cmd>`.
      const matches = inFence
        ? line.matchAll(/(?:^|[\s|`'"])fagi\s+([a-z][a-z0-9-]*)/g)
        : line.matchAll(/`fagi\s+([a-z][a-z0-9-]*)[^`]*`/g);
      for (const m of matches) {
        const subcmd = m[1];
        if (PUBLISHED_FAGI_SUBCOMMANDS.has(subcmd)) continue;
        if (inFence) {
          if (UPCOMING_FAGI_SUBCOMMANDS.has(subcmd) && hasUpcomingNotice) continue;
        } else {
          if (UPCOMING_FAGI_NOTICE_RE.test(line) || LINE_UNAVAILABLE_FAGI_RE.test(line)) continue;
          if (UPCOMING_FAGI_SUBCOMMANDS.has(subcmd) && upcomingNoticeSeen) continue;
        }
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
          message: 'Reference JSON must not advertise legacy Anthropic OAuth impersonation helpers.',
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
