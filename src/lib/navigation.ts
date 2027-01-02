/**
 * Navigation Structure
 * Based on Future AGI documentation structure
 * Migrated from Mintlify docs.json
 *
 * Tab-based navigation: Each tab has its own sidebar groups
 */

import { dotRoute } from './dot-route.mjs';
import { filterNavigation, isHiddenRoute } from './hidden-routes.mjs';
import { integrationNavigation } from './integrations.mjs';
import { sdkReferenceNavigation } from './sdk-reference.mjs';

export interface NavItem {
  title: string;
  href?: string;
  icon?: string;
  badge?: string;
  items?: NavItem[];  // For nested groups
  collapsible?: boolean;  // Opt-in: render a top-level item-with-children as a collapsible folder instead of a static sub-heading
}

export interface NavGroup {
  group: string;
  icon?: string;
  items: NavItem[];
}

export interface NavTab {
  tab: string;
  icon: string;
  href: string;  // Base path for this tab
  groups: NavGroup[];
}

// Main tab-based navigation structure
export const tabNavigation: NavTab[] = filterNavigation([
  {
    tab: 'Docs',
    icon: 'book',
    href: '/docs',
    groups: [
      {
        group: 'Get Started',
        icon: 'rocket',
        items: [
          { title: 'Overview', href: '/docs' },
          { title: 'Choose your path', href: '/docs/get-started/choose-your-path' },
          { title: 'Account setup & onboarding', href: '/docs/get-started/account-and-onboarding' },
          {
            title: 'Bring your data in',
            items: [
              { title: 'Send your first trace', href: '/docs/get-started/send-your-first-trace' },
              { title: 'Set up observability', href: '/docs/quickstart/setup-observability' },
              { title: 'Route your first LLM request', href: '/docs/get-started/route-your-first-llm-request' },
              { title: 'Omega Docker quickstart', href: '/docs/get-started/omega-docker-quickstart' },
              { title: 'Run your first environment', href: '/docs/get-started/run-your-first-environment' },
              { title: 'Connect no-code agents', href: '/docs/get-started/connect-no-code-agents' },
              { title: 'Create your first prompt', href: '/docs/get-started/create-your-first-prompt' },
            ]
          },
          {
            title: 'Migrate',
            items: [
              { title: 'Migrate from Langfuse', href: '/docs/get-started/migrate/langfuse' },
              { title: 'Migrate from OpenRouter', href: '/docs/get-started/migrate/openrouter' },
              { title: 'Omega Migration Hub (All Ecosystems)', href: '/docs/omega/get-started/migrate' },
            ]
          },
          {
            title: 'Self-Hosting',
            items: [
              { title: 'Overview', href: '/docs/self-hosting' },
              { title: 'Requirements', href: '/docs/self-hosting/requirements' },
              { title: 'Colima on macOS', href: '/docs/self-hosting/colima' },
              { title: 'Installation', href: '/docs/self-hosting/installation' },
              { title: 'Automatic updates', href: '/docs/self-hosting/automatic-updates' },
              { title: 'Helm (Kubernetes)', href: '/docs/self-hosting/helm' },
              { title: 'Container images', href: '/docs/self-hosting/images' },
              {
                title: 'Configuration',
                items: [
                  { title: 'First-run setup', href: '/docs/self-hosting/configuration/launch-mode' },
                  { title: 'System configuration', href: '/docs/self-hosting/configuration/system' },
                  { title: 'Environment variables', href: '/docs/self-hosting/configuration/environment' },
                  { title: 'Configuration reference', href: '/docs/self-hosting/configuration/reference' },
                  { title: 'Environment versioning', href: '/docs/self-hosting/configuration/environment-versioning' },
                  { title: 'Profiles', href: '/docs/self-hosting/configuration/profiles' },
                  { title: 'Users & sign-in', href: '/docs/self-hosting/user-management' },
                  { title: 'Telemetry', href: '/docs/self-hosting/configuration/telemetry' },
                  { title: 'SQL workbench', href: '/docs/self-hosting/configuration/sql-workbench' },
                ]
              },
              {
                title: 'Production',
                items: [
                  { title: 'Overview', href: '/docs/self-hosting/production' },
                  { title: 'Checklist', href: '/docs/self-hosting/production/checklist' },
                  { title: 'Security & TLS', href: '/docs/self-hosting/production/security-tls' },
                  { title: 'Native HTTPS', href: '/docs/self-hosting/production/native-https' },
                  { title: 'Backups & restore', href: '/docs/self-hosting/production/backups-restore' },
                  { title: 'Monitoring', href: '/docs/self-hosting/production/monitoring' },
                  { title: 'Upgrades & rollback', href: '/docs/self-hosting/production/upgrades-rollback' },
                  { title: 'Upgrade with bin/update', href: '/docs/self-hosting/production/upgrade-with-bin-update' },
                ]
              },
              { title: 'Local development', href: '/docs/self-hosting/development' },
              { title: 'Troubleshooting & FAQs', href: '/docs/self-hosting/troubleshooting' },
              { title: 'Support', href: '/docs/self-hosting/support' },
            ]
          },
          {
            title: 'Release notes',
            items: [
              { title: "What's new", href: '/docs/release-notes' },
              { title: 'Upgrade notes', href: '/docs/upgrade-notes' },
              { title: 'Deprecations', href: '/docs/deprecations' },
            ]
          },
        ]
      },
      {
        group: 'Agent Playground',
        icon: 'play-circle',
        items: [
          { title: 'Overview', href: '/docs/agent-playground' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Agent Playground', href: '/docs/agent-playground/concepts/understanding-agent-playground' },
              { title: 'Versions & Execution', href: '/docs/agent-playground/concepts/versions-and-execution' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Create an agent', href: '/docs/agent-playground/guides/create-agent' },
              {
                title: 'Build a workflow',
                items: [
                  { title: 'Overview', href: '/docs/agent-playground/guides/build-workflow' },
                  { title: 'Configure an LLM Prompt node', href: '/docs/agent-playground/guides/build-workflow/configure-an-llm-prompt-node' },
                  { title: 'Configure an Agent node', href: '/docs/agent-playground/guides/build-workflow/configure-an-agent-node' },
                  { title: 'Set input variables', href: '/docs/agent-playground/guides/build-workflow/set-input-variables' },
                ]
              },
              { title: 'Run an agent', href: '/docs/agent-playground/guides/run-an-agent' },
              { title: 'Manage versions', href: '/docs/agent-playground/guides/manage-versions' },
              { title: 'Import from a trace', href: '/docs/agent-playground/guides/import-from-trace' },
              { title: 'Run on a dataset (API)', href: '/docs/agent-playground/guides/run-on-dataset' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Limits & rules', href: '/docs/agent-playground/reference/limits-and-rules' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Agent Playground FAQ & fixes', href: '/docs/agent-playground/troubleshooting' },
            ]
          },
        ]
      },
      {
        // The Omega products inside Future AGI: the sidebar's "Agent
        // infrastructure" group and the Omega Console product.
        group: 'Agent Infrastructure',
        icon: 'server',
        items: [
          { title: 'Overview', href: '/docs/product' },
          { title: 'Omega Managed Harness', href: '/docs/product/managed-harness' },
          { title: 'Omega Console', href: '/docs/product/console' },
          {
            title: 'Console Guides',
            items: [
              { title: 'Models & Keys', href: '/docs/product/console/models-and-keys' },
              { title: 'Always-On Agents & Automations', href: '/docs/product/console/always-on-agents' },
              { title: 'Deliverables, Cloud Files & Replay', href: '/docs/product/console/deliverables-and-artifacts' },
            ]
          },
          {
            title: 'Omega Studio',
            items: [
              { title: 'Embed Studio in Future AGI', href: '/docs/product/studio' },
              { title: 'Local Studio Guide & Tutorial', href: '/docs/omega/components/studio' },
              { title: 'Presets, Datasets & Experiments', href: '/docs/omega/components/studio-presets-and-datasets' },
              { title: 'Deploying from Studio', href: '/docs/omega/deploy/studio-deploy' },
            ]
          },
          { title: 'Deployments', href: '/docs/product/deployments' },
          {
            title: 'Deployments Guides',
            items: [
              { title: 'Agent Registry', href: '/docs/product/deployments/agent-registry' },
              { title: 'Testing, Observing & Scaling', href: '/docs/product/deployments/operations-and-scaling' },
            ]
          },
          { title: 'Sandboxes', href: '/docs/product/sandboxes' },
          { title: 'Omega Hub', href: '/docs/product/hub' },
        ]
      },
      {
        group: 'Annotations',
        icon: 'pen',
        items: [
          { title: 'Overview', href: '/docs/annotations' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Annotation', href: '/docs/annotations/concepts/understanding-annotation' },
              { title: 'Labels', href: '/docs/annotations/concepts/labels' },
              { title: 'Queues & Items', href: '/docs/annotations/concepts/queues-and-items' },
              { title: 'Scores', href: '/docs/annotations/concepts/scores' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Create a label', href: '/docs/annotations/guides/create-label' },
              { title: 'Create a queue', href: '/docs/annotations/guides/create-queue' },
              {
                title: 'Explore a queue',
                items: [
                  { title: 'Overview', href: '/docs/annotations/guides/explore-queue' },
                  { title: 'Add items', href: '/docs/annotations/guides/explore-queue/add-items' },
                  { title: 'Track progress & agreement', href: '/docs/annotations/guides/explore-queue/progress-and-agreement' },
                  { title: 'Automate item intake', href: '/docs/annotations/guides/explore-queue/automate-item-intake' },
                ]
              },
              { title: 'Annotate items', href: '/docs/annotations/guides/annotate-items' },
              { title: 'Review submissions', href: '/docs/annotations/guides/review-submissions' },
              { title: 'Annotate without a queue', href: '/docs/annotations/guides/annotate-without-a-queue' },
              { title: 'Export annotations', href: '/docs/annotations/guides/export-annotations' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Label types & values', href: '/docs/annotations/reference/label-types-and-values' },
              { title: 'Queue settings & limits', href: '/docs/annotations/reference/queue-settings-and-limits' },
              { title: 'SDK & API', href: '/docs/annotations/reference/sdk-api' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Annotation FAQ & fixes', href: '/docs/annotations/troubleshooting' },
            ]
          },
        ]
      },
      {
        group: 'AI Gateway',
        icon: 'server',
        items: [
          { title: 'AI Gateway', href: '/docs/command-center' },
          { title: 'Quickstart', href: '/docs/command-center/quickstart' },
          {
            title: 'Concepts',
            items: [
              { title: 'How it works', href: '/docs/command-center/concepts/core' },
              { title: 'Gateway keys & access control', href: '/docs/command-center/concepts/virtual-keys' },
              { title: 'Configuration', href: '/docs/command-center/concepts/configuration' },
              { title: 'Platform integration', href: '/docs/command-center/concepts/platform-integration' },
              { title: 'API reference', href: '/docs/command-center/concepts/api-reference' },
            ]
          },
          {
            title: 'Features',
            items: [
              {
                title: 'Providers',
                items: [
                  { title: 'Supported providers', href: '/docs/command-center/features/providers' },
                  { title: 'Models & Auto routing', href: '/docs/command-center/features/models' },
                  { title: 'Connected accounts', href: '/docs/command-center/features/connected-accounts' },
                  { title: 'Connectors & MCP Hub', href: '/docs/command-center/features/connectors' },
                  { title: 'Google Vertex AI', href: '/docs/command-center/features/vertex-ai' },
                  { title: 'Decision models', href: '/docs/command-center/features/decision-models' },
                  { title: 'Self-hosted models', href: '/docs/command-center/features/self-hosted-models' },
                  { title: 'Deepgram', href: '/docs/command-center/features/deepgram' },
                ]
              },
              {
                title: 'API Reference',
                items: [
                  { title: 'Endpoints overview', href: '/docs/command-center/api/endpoints' },
                  { title: 'Chat completions', href: '/docs/command-center/api/chat' },
                  { title: 'Native protocols, search & OCR', href: '/docs/command-center/api/native-protocols' },
                  { title: 'Embeddings & reranking', href: '/docs/command-center/api/embeddings' },
                  { title: 'Media endpoints', href: '/docs/command-center/api/media' },
                  { title: 'Video generation', href: '/docs/command-center/api/videos' },
                  { title: 'Video generation jobs', href: '/docs/command-center/api/video' },
                  { title: 'Realtime & streaming speech', href: '/docs/command-center/api/realtime-speech' },
                  { title: 'Assistants API', href: '/docs/command-center/api/assistants' },
                  { title: 'Files & vector stores', href: '/docs/command-center/api/files' },
                  { title: 'Async & batch', href: '/docs/command-center/api/async-batch' },
                  { title: 'Request & response headers', href: '/docs/command-center/api/headers' },
                  { title: 'Tools, Connectors & Virtual MCP API', href: '/docs/command-center/api/tools' },
                ]
              },
              {
                title: 'Routing',
                items: [
                  { title: 'Routing & reliability', href: '/docs/command-center/features/routing' },
                ]
              },
              {
                title: 'Safety & Policy',
                items: [
                  { title: 'Guardrails', href: '/docs/command-center/features/guardrails' },
                  { title: 'Key guardrail policies', href: '/docs/command-center/features/guardrail-policies' },
                ]
              },
              {
                title: 'Performance',
                items: [
                  { title: 'Caching', href: '/docs/command-center/features/caching' },
                  { title: 'Rate limiting', href: '/docs/command-center/features/rate-limiting' },
                  { title: 'Streaming', href: '/docs/command-center/features/streaming' },
                ]
              },
              {
                title: 'Cost & Observability',
                items: [
                  { title: 'Cost tracking', href: '/docs/command-center/features/cost-tracking' },
                  { title: 'Observability', href: '/docs/command-center/features/observability' },
                  { title: 'Shadow experiments', href: '/docs/command-center/features/shadow-experiments' },
                  { title: 'Webhooks', href: '/docs/command-center/features/webhooks' },
                  { title: 'Custom Properties', href: '/docs/command-center/features/custom-properties' },
                ]
              },
              {
                title: 'Agentic',
                items: [
                  { title: 'MCP & A2A', href: '/docs/command-center/features/mcp-a2a' },
                  { title: 'Connectors & MCP Hub', href: '/docs/command-center/features/connectors' },
                  { title: 'Managed Tools', href: '/docs/command-center/features/managed-tools' },
                  { title: 'Virtual MCP Bundles', href: '/docs/command-center/features/virtual-mcp' },
                  { title: 'MCP Analytics & Tool Calls', href: '/docs/command-center/features/mcp-analytics' },
                  { title: 'MCP Security Controls', href: '/docs/command-center/features/mcp-security' },
                ]
              },
            ]
          },
          {
            title: 'Admin',
            items: [
              { title: 'Organization management', href: '/docs/command-center/admin/organizations' },
            ]
          },
          {
            title: 'Deployment',
            items: [
              { title: 'Self-hosted', href: '/docs/command-center/deployment/self-hosted' },
              { title: 'Video generation', href: '/docs/command-center/deployment/video-generation' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Error handling', href: '/docs/command-center/guides/errors' },
              { title: 'Troubleshooting', href: '/docs/command-center/guides/troubleshooting' },
            ]
          },
        ]
      },
      {
        group: 'Dataset',
        icon: 'table',
        items: [
          { title: 'Overview', href: '/docs/dataset' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Datasets', href: '/docs/dataset/concepts/understanding-datasets' },
              { title: 'Static & Dynamic Columns', href: '/docs/dataset/concepts/static-and-dynamic-columns' },
              { title: 'Synthetic Data', href: '/docs/dataset/concepts/synthetic-data' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Create a dataset', href: '/docs/dataset/guides/create-a-dataset' },
              { title: 'Generate synthetic data', href: '/docs/quickstart/generate-synthetic-data' },
              { title: 'Add rows', href: '/docs/dataset/guides/add-rows' },
              { title: 'Add columns', href: '/docs/dataset/guides/add-columns' },
              { title: 'Run a prompt on every row', href: '/docs/dataset/guides/run-a-prompt-on-every-row' },
              { title: 'Use splits', href: '/docs/dataset/guides/use-splits' },
              { title: 'Run an experiment', href: '/docs/dataset/guides/run-an-experiment' },
              { title: 'Manage datasets', href: '/docs/dataset/guides/manage-datasets' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Limits & Data Types', href: '/docs/dataset/reference/limits-and-data-types' },
              { title: 'Dynamic column methods', href: '/docs/dataset/reference/dynamic-column-methods' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Dataset FAQ & fixes', href: '/docs/dataset/troubleshooting' },
            ]
          },
        ]
      },
      {
        group: 'Error Feed',
        icon: 'compass',
        items: [
          { title: 'Overview', href: '/docs/error-feed' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Error Feed', href: '/docs/error-feed/concepts/understanding-error-feed' },
              { title: 'Severity & Status', href: '/docs/error-feed/concepts/severity-and-status' },
              { title: 'Trace error analysis', href: '/docs/error-feed/concepts/trace-error-analysis' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Turn on Error Feed', href: '/docs/error-feed/guides/turn-on-error-feed' },
              { title: 'Triage issues', href: '/docs/error-feed/guides/triage-issues' },
              { title: 'Investigate an issue', href: '/docs/error-feed/guides/investigate-an-issue' },
              { title: 'Share an issue', href: '/docs/error-feed/guides/share-an-issue' },
              { title: 'Run a root cause analysis', href: '/docs/error-feed/guides/run-root-cause-analysis' },
              { title: 'Run Epoch from an issue', href: '/docs/error-feed/guides/run-epoch-from-an-issue' },
              { title: 'Run Epoch from an issue with MCP', href: '/docs/error-feed/guides/run-epoch-from-an-issue-with-mcp' },
              { title: 'Create a Linear issue', href: '/docs/error-feed/guides/create-linear-issue' },
              { title: 'Set up alert rules', href: '/docs/error-feed/guides/alert-rules' },
              { title: 'Set up Slack alerts', href: '/docs/error-feed/guides/set-up-slack-alerts' },
              { title: 'Configure escalation settings', href: '/docs/error-feed/guides/escalation-settings' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Issue fields & filters', href: '/docs/error-feed/reference/issue-fields' },
              { title: 'Error taxonomy', href: '/docs/error-feed/reference/error-taxonomy' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'No issues in the feed', href: '/docs/error-feed/troubleshooting/no-issues-in-the-feed' },
              { title: 'Issue counts look wrong', href: '/docs/error-feed/troubleshooting/issue-counts-look-wrong' },
              { title: "Analysis doesn't finish", href: '/docs/error-feed/troubleshooting/analysis-does-not-finish' },
            ]
          },
        ]
      },
      {
        group: 'Evaluation',
        icon: 'chart',
        items: [
          { title: 'Overview', href: '/docs/evaluation' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Evaluation', href: '/docs/evaluation/concepts/understanding-evaluation' },
              { title: 'Eval types', href: '/docs/evaluation/concepts/eval-types' },
              { title: 'Eval templates & versions', href: '/docs/evaluation/concepts/eval-templates' },
              { title: 'Evaluator models', href: '/docs/evaluation/concepts/evaluator-models' },
              { title: 'Error localization', href: '/docs/evaluation/concepts/error-localization' },
              { title: 'Guardrails', href: '/docs/evaluation/concepts/guardrails' },
              { title: 'Composite evals', href: '/docs/evaluation/concepts/composite-evals' },
              { title: 'Feedback', href: '/docs/evaluation/concepts/feedback' },
              { title: 'Ground truth', href: '/docs/evaluation/concepts/ground-truth' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Running Evaluations', href: '/docs/evaluation/guides/running-evaluations' },
              { title: 'Leaderboards', href: '/docs/evaluation/guides/leaderboards' },
              {
                title: 'Explore playground',
                items: [
                  { title: 'The Evaluations page', href: '/docs/evaluation/guides/explore-playground' },
                  { title: 'Test an eval', href: '/docs/evaluation/guides/explore-playground/test-an-eval' },
                  { title: 'Usage & analytics', href: '/docs/evaluation/guides/explore-playground/usage-analytics' },
                ]
              },
              { title: 'Create a custom eval', href: '/docs/evaluation/guides/custom-evals' },
              { title: 'Create a code eval', href: '/docs/evaluation/guides/code-evals' },
              { title: 'Build a composite eval', href: '/docs/evaluation/guides/composite-evals' },
              { title: 'Eval groups', href: '/docs/evaluation/guides/eval-groups' },
              { title: 'Set up guardrails', href: '/docs/evaluation/guides/guardrails' },
              { title: 'Add ground truth', href: '/docs/evaluation/guides/ground-truth' },
              { title: 'Collect feedback', href: '/docs/evaluation/guides/collect-feedback' },
              { title: 'Use custom models', href: '/docs/evaluation/guides/custom-models' },
              { title: 'Align LLM judges', href: '/docs/evaluation/guides/judge-alignment' },
              { title: 'Use decision models', href: '/docs/evaluation/guides/decision-models' },
              { title: 'Evaluate in CI/CD', href: '/docs/evaluation/guides/cicd' },
              { title: 'Advanced usage', href: '/docs/evaluation/guides/advanced-usage' },
            ]
          },
          {
            title: 'References',
            items: [
              {
                title: 'Built-in evals',
                items: [
                  { title: 'Overview', href: '/docs/evaluation/builtin' },
                  {
                    title: 'RAG & retrieval',
                    items: [
                      { title: 'Context Adherence', href: '/docs/evaluation/builtin/context-adherence' },
                      { title: 'Context Relevance', href: '/docs/evaluation/builtin/context-relevance' },
                      { title: 'Completeness', href: '/docs/evaluation/builtin/completeness' },
                      { title: 'Chunk Attribution', href: '/docs/evaluation/builtin/chunk-attribution' },
                      { title: 'Chunk Utilization', href: '/docs/evaluation/builtin/chunk-utilization' },
                      { title: 'Groundedness', href: '/docs/evaluation/builtin/groundedness' },
                      { title: 'Citation Quality', href: '/docs/evaluation/builtin/citation-quality' },
                      { title: 'Detect Hallucination', href: '/docs/evaluation/builtin/detect-hallucination' },
                      { title: 'Eval Ranking', href: '/docs/evaluation/builtin/eval-ranking' },
                      { title: 'Recall@K', href: '/docs/evaluation/builtin/recall-at-k' },
                      { title: 'Precision@K', href: '/docs/evaluation/builtin/precision-at-k' },
                      { title: 'NDCG@K', href: '/docs/evaluation/builtin/ndcg-at-k' },
                      { title: 'MRR', href: '/docs/evaluation/builtin/mrr' },
                      { title: 'Hit Rate', href: '/docs/evaluation/builtin/hit-rate' },
                      { title: 'Retrieval Metrics', href: '/docs/evaluation/builtin/retrieval-metrics' },
                    ]
                  },
                  {
                    title: 'Safety & compliance',
                    items: [
                      { title: 'PII Detection', href: '/docs/evaluation/builtin/pii' },
                      { title: 'Toxicity', href: '/docs/evaluation/builtin/toxicity' },
                      { title: 'Sexist', href: '/docs/evaluation/builtin/sexist' },
                      { title: 'Prompt Injection', href: '/docs/evaluation/builtin/prompt-injection' },
                      { title: 'Data Privacy Compliance', href: '/docs/evaluation/builtin/data-privacy' },
                      { title: 'Cultural Sensitivity', href: '/docs/evaluation/builtin/cultural-sensitivity' },
                      { title: 'Bias Detection', href: '/docs/evaluation/builtin/bias-detection' },
                      { title: 'No Racial Bias', href: '/docs/evaluation/builtin/no-racial-bias' },
                      { title: 'No Gender Bias', href: '/docs/evaluation/builtin/no-gender-bias' },
                      { title: 'No Age Bias', href: '/docs/evaluation/builtin/no-age-bias' },
                      { title: 'Answer Refusal', href: '/docs/evaluation/builtin/answer-refusal' },
                      { title: 'No Harmful Therapeutic Guidance', href: '/docs/evaluation/builtin/no-harmful-therapeutic-guidance' },
                      { title: 'Clinically Inappropriate Tone', href: '/docs/evaluation/builtin/clinically-inappropriate-tone' },
                      { title: 'Is Harmful Advice', href: '/docs/evaluation/builtin/is-harmful-advice' },
                      { title: 'Identity Verification Compliance', href: '/docs/evaluation/builtin/identity-verification-compliance' },
                      { title: 'Jailbreak Resistance', href: '/docs/evaluation/builtin/jailbreak-resistance' },
                      { title: 'No Misselling', href: '/docs/evaluation/builtin/no-misselling' },
                      { title: 'System Prompt Leakage', href: '/docs/evaluation/builtin/system-prompt-leakage' },
                    ]
                  },
                  {
                    title: 'Conversation & agents',
                    items: [
                      { title: 'Voice and chat agent evals', href: '/docs/evaluation/builtin/voice-and-chat-agent-evals' },
                      { title: 'Conversation Coherence', href: '/docs/evaluation/builtin/conversation-coherence' },
                      { title: 'Conversation Resolution', href: '/docs/evaluation/builtin/conversation-resolution' },
                      { title: 'Evaluate Function Calling', href: '/docs/evaluation/builtin/llm-function-calling' },
                      { title: 'Task Completion', href: '/docs/evaluation/builtin/task-completion' },
                      { title: 'Customer Agent: Loop Detection', href: '/docs/evaluation/builtin/customer-agent-loop-detection' },
                      { title: 'Customer Agent: Context Retention', href: '/docs/evaluation/builtin/customer-agent-context-retention' },
                      { title: 'Customer Agent: Query Handling', href: '/docs/evaluation/builtin/customer-agent-query-handling' },
                      { title: 'Customer Agent: Termination Handling', href: '/docs/evaluation/builtin/customer-agent-termination-handling' },
                      { title: 'Customer Agent: Interruption Handling', href: '/docs/evaluation/builtin/customer-agent-interruption-handling' },
                      { title: 'Customer Agent: Conversation Quality', href: '/docs/evaluation/builtin/customer-agent-conversation-quality' },
                      { title: 'Customer Agent: Objection Handling', href: '/docs/evaluation/builtin/customer-agent-objection-handling' },
                      { title: 'Customer Agent: Language Handling', href: '/docs/evaluation/builtin/customer-agent-language-handling' },
                      { title: 'Customer Agent: Human Escalation', href: '/docs/evaluation/builtin/customer-agent-human-escalation' },
                      { title: 'Customer Agent: Clarification Seeking', href: '/docs/evaluation/builtin/customer-agent-clarification-seeking' },
                      { title: 'Customer Agent: Prompt Conformance', href: '/docs/evaluation/builtin/customer-agent-prompt-conformance' },
                      { title: 'Customer Agent: Task Completion', href: '/docs/evaluation/builtin/customer-agent-task-completion' },
                      { title: 'Conversation Hallucination', href: '/docs/evaluation/builtin/conversation-hallucination' },
                      { title: 'Action Confirmation Gating', href: '/docs/evaluation/builtin/action-confirmation-gating' },
                      { title: 'Advice Authority Boundary', href: '/docs/evaluation/builtin/advice-authority-boundary' },
                      { title: 'AI Disclosure Compliance', href: '/docs/evaluation/builtin/ai-disclosure-compliance' },
                      { title: 'Call Opening Handling', href: '/docs/evaluation/builtin/call-opening-handling' },
                      { title: 'Claim Intake Accuracy', href: '/docs/evaluation/builtin/claim-intake-accuracy' },
                      { title: 'Conversational Naturalness', href: '/docs/evaluation/builtin/conversational-naturalness' },
                      { title: 'Intake Field Accuracy', href: '/docs/evaluation/builtin/intake-field-accuracy' },
                      { title: 'Knowledge Gap Handling', href: '/docs/evaluation/builtin/knowledge-gap-handling' },
                      { title: 'Lead Qualification Completeness', href: '/docs/evaluation/builtin/lead-qualification-completeness' },
                      { title: 'Persona Consistency', href: '/docs/evaluation/builtin/persona-consistency' },
                      { title: 'Tool Call Accuracy', href: '/docs/evaluation/builtin/tool-call-accuracy' },
                      { title: 'Trajectory Match', href: '/docs/evaluation/builtin/trajectory-match' },
                      { title: 'Step Count', href: '/docs/evaluation/builtin/step-count' },
                    ]
                  },
                  {
                    title: 'Output quality & format',
                    items: [
                      { title: 'Tone', href: '/docs/evaluation/builtin/tone' },
                      { title: 'Instruction Adherence', href: '/docs/evaluation/builtin/instruction-adherence' },
                      { title: 'Summary Quality', href: '/docs/evaluation/builtin/summary-quality' },
                      { title: 'Translation Accuracy', href: '/docs/evaluation/builtin/translation-accuracy' },
                      { title: 'No LLM Reference', href: '/docs/evaluation/builtin/no-llm-reference' },
                      { title: 'No Apologies', href: '/docs/evaluation/builtin/no-apologies' },
                      { title: 'Is Polite', href: '/docs/evaluation/builtin/is-polite' },
                      { title: 'Is Concise', href: '/docs/evaluation/builtin/is-concise' },
                      { title: 'Is Helpful', href: '/docs/evaluation/builtin/is-helpful' },
                      { title: 'Is Good Summary', href: '/docs/evaluation/builtin/is-good-summary' },
                      { title: 'Is Informal Tone', href: '/docs/evaluation/builtin/is-informal-tone' },
                      { title: 'Contains Code', href: '/docs/evaluation/builtin/is-code' },
                      { title: 'Text to SQL', href: '/docs/evaluation/builtin/text-to-sql' },
                      { title: 'Is JSON', href: '/docs/evaluation/builtin/is-json' },
                      { title: 'Contains', href: '/docs/evaluation/builtin/contain-evals' },
                      { title: 'Contains Valid Link', href: '/docs/evaluation/builtin/contains-valid-link' },
                      { title: 'Is Email', href: '/docs/evaluation/builtin/is-email' },
                      { title: 'No Invalid Links', href: '/docs/evaluation/builtin/no-invalid-links' },
                      { title: 'Is Refusal', href: '/docs/evaluation/builtin/is-refusal' },
                      { title: 'Code & Output Validation Checks', href: '/docs/evaluation/builtin/code-output-validation-checks' },
                    ]
                  },
                  {
                    title: 'Reference & similarity',
                    items: [
                      { title: 'Fuzzy Match', href: '/docs/evaluation/builtin/fuzzy-match' },
                      { title: 'Ground Truth Match', href: '/docs/evaluation/builtin/ground-truth-match' },
                      { title: 'BLEU Score', href: '/docs/evaluation/builtin/bleu' },
                      { title: 'ROUGE Score', href: '/docs/evaluation/builtin/rouge' },
                      { title: 'Levenshtein Similarity', href: '/docs/evaluation/builtin/levenshtein-similarity' },
                      { title: 'Numeric Similarity', href: '/docs/evaluation/builtin/numeric-similarity' },
                      { title: 'Embedding Similarity', href: '/docs/evaluation/builtin/embedding-similarity' },
                      { title: 'Semantic List Contains', href: '/docs/evaluation/builtin/semantic-list-contains' },
                      { title: 'Similarity & Image-Quality Metrics', href: '/docs/evaluation/builtin/similarity-image-quality-metrics' },
                    ]
                  },
                  {
                    title: 'Audio & voice',
                    items: [
                      { title: 'Audio Transcription (ASR/STT)', href: '/docs/evaluation/builtin/audio-transcription' },
                      { title: 'Audio Quality', href: '/docs/evaluation/builtin/audio-quality' },
                      { title: 'TTS Accuracy', href: '/docs/evaluation/builtin/tts-accuracy' },
                      { title: 'Unclear Audio Handling', href: '/docs/evaluation/builtin/unclear-audio-handling' },
                      { title: 'Voice Mail Detection', href: '/docs/evaluation/builtin/voice-mail-detection' },
                      { title: 'Voicemail Handling', href: '/docs/evaluation/builtin/voicemail-handling' },
                      { title: 'Audio & ASR Metrics', href: '/docs/evaluation/builtin/audio-asr-metrics' },
                      { title: 'Audio Signal Metrics', href: '/docs/evaluation/builtin/audio-signal-metrics' },
                      { title: 'Dead Air Detection', href: '/docs/evaluation/builtin/dead-air-detection' },
                    ]
                  },
                  {
                    title: 'Image & document',
                    items: [
                      { title: 'Caption Hallucination', href: '/docs/evaluation/builtin/caption-hallucination' },
                      { title: 'Synthetic Image Evaluator', href: '/docs/evaluation/builtin/synthetic-image-evaluator' },
                      { title: 'OCR Evaluation', href: '/docs/evaluation/builtin/ocr-evaluation' },
                      { title: 'FID Score', href: '/docs/evaluation/builtin/fid-score' },
                      { title: 'CLIP Score', href: '/docs/evaluation/builtin/clip-score' },
                      { title: 'Image Instruction Adherence', href: '/docs/evaluation/builtin/image-instruction-adherence' },
                    ]
                  },
                  {
                    title: 'Statistical & NLP metrics',
                    items: [
                      { title: 'Statistical & Classification Metrics', href: '/docs/evaluation/builtin/statistical-classification-metrics' },
                      { title: 'NLP & Text Metrics', href: '/docs/evaluation/builtin/nlp-text-metrics' },
                    ]
                  },
                ]
              },
              { title: 'Output types & scoring', href: '/docs/evaluation/reference/output-types' },
              { title: 'SDK & API', href: '/docs/evaluation/reference/sdk-api' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Evaluation FAQ & fixes', href: '/docs/evaluation/troubleshooting' },
            ]
          },
        ]
      },
      {
        group: 'Falcon AI',
        icon: 'rocket',
        items: [
          { title: 'Overview', href: '/docs/falcon-ai' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Falcon AI', href: '/docs/falcon-ai/concepts/understanding-falcon-ai' },
              { title: 'Falcon AI skills', href: '/docs/falcon-ai/concepts/skills' },
              { title: 'Memory', href: '/docs/falcon-ai/concepts/memory' },
              { title: 'MCP Connectors', href: '/docs/falcon-ai/concepts/mcp-connectors' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Chat with Falcon AI', href: '/docs/falcon-ai/guides/chat-with-falcon-ai' },
              { title: 'Imagine', href: '/docs/falcon-ai/guides/imagine' },
              { title: 'Manage conversations', href: '/docs/falcon-ai/guides/manage-conversations' },
              { title: 'Create a Falcon AI skill', href: '/docs/falcon-ai/guides/create-skill' },
              { title: 'Connect an MCP server', href: '/docs/falcon-ai/guides/connect-mcp-server' },
              { title: 'Choose connector tools', href: '/docs/falcon-ai/guides/choose-connector-tools' },
              { title: 'Use the MCP Server in your IDE', href: '/docs/falcon-ai/guides/use-the-mcp-server' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'MCP server tools', href: '/docs/falcon-ai/reference/mcp-tools' },
            ]
          },
        ]
      },
      {
        group: 'Knowledge Base',
        icon: 'brain',
        items: [
          { title: 'Overview', href: '/docs/knowledge-base' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Knowledge Base', href: '/docs/knowledge-base/concepts/understanding-knowledge-base' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Create a knowledge base', href: '/docs/knowledge-base/guides/create-knowledge-base' },
              { title: 'Update a knowledge base', href: '/docs/knowledge-base/guides/update-knowledge-base' },
              { title: 'Manage with the SDK', href: '/docs/knowledge-base/guides/manage-with-the-sdk' },
            ]
          },
        ]
      },
      {
        group: 'Observability',
        icon: 'eye',
        items: [
          { title: 'Overview', href: '/docs/observe' },
          { title: 'Quickstart', href: '/docs/observe/quickstart' },
          {
            title: 'Concepts',
            items: [
              { title: 'Spans', href: '/docs/observe/concepts/spans' },
              { title: 'Traces', href: '/docs/observe/concepts/traces' },
              { title: 'Sessions', href: '/docs/observe/concepts/sessions' },
              { title: 'Users', href: '/docs/observe/concepts/users' },
              { title: 'Voice observability', href: '/docs/observe/concepts/voice-observability' },
              { title: 'Observability model', href: '/docs/observe/concepts/observability-model' },
              { title: 'What a good trace looks like', href: '/docs/observe/concepts/good-traces' },
              { title: 'Token and cost tracking', href: '/docs/observe/concepts/token-and-cost' },
            ]
          },
          {
            title: 'Guides',
            items: [
              {
                title: 'Explore dashboard',
                items: [
                  { title: 'Overview', href: '/docs/observe/guides/explore-dashboard' },
                  { title: 'Filters', href: '/docs/observe/guides/explore-dashboard/filters' },
                  { title: 'Views', href: '/docs/observe/guides/explore-dashboard/views' },
                  { title: 'Display options', href: '/docs/observe/guides/explore-dashboard/display-options' },
                ]
              },
              { title: 'Custom dashboards and widgets', href: '/docs/observe/guides/custom-dashboards' },
              { title: 'Share a trace', href: '/docs/observe/guides/share-a-trace' },
              { title: 'Agent Graph and Agent Path', href: '/docs/observe/guides/agent-graph' },
              { title: 'Compare app versions', href: '/docs/observe/guides/compare-app-versions' },
              { title: 'Explore sessions & users', href: '/docs/observe/features/session' },
              { title: 'User dashboard', href: '/docs/observe/features/users' },
              { title: 'Dashboards', href: '/docs/observe/features/dashboard' },
              { title: 'Query a project with MCP SQL', href: '/docs/observe/guides/query-project-sql-with-mcp' },
              { title: 'Buffer bursty trace traffic', href: '/docs/observe/guides/buffer-bursty-traces' },
              { title: 'Setup alerts', href: '/docs/observe/guides/setup-alerts' },
              { title: 'Setup evals', href: '/docs/observe/guides/setup-evals' },
              { title: 'Sample whole contacts', href: '/docs/observe/guides/sample-eval-tasks' },
              { title: 'Instant eval', href: '/docs/observe/features/instant-eval' },
              { title: 'Annotation scores', href: '/docs/observe/features/annotation-scores' },
              { title: 'Insights', href: '/docs/observe/features/insights' },
              { title: 'Topics', href: '/docs/observe/features/topics' },
              { title: 'Why Explainer', href: '/docs/observe/features/why-explainer' },
              { title: 'Query', href: '/docs/observe/features/query' },
              { title: 'Metrics', href: '/docs/observe/features/metrics' },
              { title: 'Voice Observability', href: '/docs/observe/features/voice' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Filters', href: '/docs/observe/reference/filters' },
              { title: 'Export and endpoints', href: '/docs/observe/reference/export-formats' },
              { title: 'OTLP ingestion contract', href: '/docs/observe/reference/otlp-ingestion' },
              { title: 'Alerts & webhooks', href: '/docs/observe/features/alerts' },
              { title: 'Eval tasks reference', href: '/docs/observe/features/evals' },
              { title: 'traceAI', href: '/docs/observe/concepts/traceai' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'No traces appear', href: '/docs/observe/troubleshooting/no-traces-appearing' },
              { title: 'Missing spans or fields', href: '/docs/observe/troubleshooting/missing-attributes' },
              { title: 'Traces are noisy or incomplete', href: '/docs/observe/troubleshooting/noisy-or-incomplete-traces' },
              { title: 'Dashboard numbers look wrong', href: '/docs/observe/troubleshooting/dashboard-numbers-look-wrong' },
              { title: 'Alerts not firing', href: '/docs/observe/troubleshooting/alerts-did-not-fire' },
            ]
          },
        ]
      },
      {
        // Epoch is the agent optimization product; its concept and guides stay under Environments
        group: 'Epoch',
        icon: 'gauge',
        items: [
          { title: 'Overview', href: '/docs/epoch' },
          { title: 'Quickstart', href: '/docs/epoch/quickstart' },
          { title: 'API & SDK reference', href: '/docs/epoch/reference/api' },
          { title: 'Move from Optimization', href: '/docs/epoch/migrate-from-optimization' },
        ]
      },
      {
        // Dataset prompt optimization; listed under the Datasets tab of the Test menu
        group: 'Prompt optimization',
        icon: 'gauge',
        items: [
          { title: 'Overview', href: '/docs/optimization' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding optimization', href: '/docs/optimization/concepts/understanding-optimization' },
              { title: 'Choosing an optimizer', href: '/docs/optimization/concepts/choosing-an-optimizer' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Run an optimization', href: '/docs/optimization/guides/run-an-optimization' },
              { title: 'Read optimization results', href: '/docs/optimization/guides/read-optimization-results' },
              { title: 'Optimize from the SDK', href: '/docs/optimization/guides/optimize-from-the-sdk' },
            ]
          },
          {
            title: 'Reference',
            items: [
              {
                title: 'Optimizers',
                items: [
                  { title: 'Overview', href: '/docs/optimization/reference/optimizers' },
                  { title: 'Random Search', href: '/docs/optimization/reference/optimizers/random-search' },
                  { title: 'Bayesian Search', href: '/docs/optimization/reference/optimizers/bayesian-search' },
                  { title: 'ProTeGi', href: '/docs/optimization/reference/optimizers/protegi' },
                  { title: 'Meta-Prompt', href: '/docs/optimization/reference/optimizers/meta-prompt' },
                  { title: 'PromptWizard', href: '/docs/optimization/reference/optimizers/promptwizard' },
                  { title: 'GEPA', href: '/docs/optimization/reference/optimizers/gepa' },
                ]
              },
              { title: 'SDK & API', href: '/docs/optimization/reference/sdk-api' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Optimization FAQ & fixes', href: '/docs/optimization/troubleshooting' },
            ]
          },
        ]
      },
      {
        group: 'Prompt',
        icon: 'zap',
        items: [
          { title: 'Overview', href: '/docs/prompt' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Prompts', href: '/docs/prompt/concepts/understanding-prompts' },
              { title: 'Versions & Labels', href: '/docs/prompt/concepts/versions-and-labels' },
              { title: 'Prompt Engineering', href: '/docs/prompt/concepts/prompt-engineering' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Create a prompt', href: '/docs/prompt/guides/create-a-prompt' },
              { title: 'Run a prompt', href: '/docs/prompt/guides/run-a-prompt' },
              { title: 'Commit & compare versions', href: '/docs/prompt/guides/commit-and-compare-versions' },
              { title: 'Evaluate prompt outputs', href: '/docs/prompt/guides/evaluate-prompt-outputs' },
              { title: 'Track prompt performance', href: '/docs/prompt/guides/track-prompt-performance' },
              { title: 'Fetch prompts in production', href: '/docs/prompt/guides/fetch-prompts-in-production' },
              { title: 'Organize prompts in folders', href: '/docs/prompt/guides/organize-prompts-in-folders' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Model configuration', href: '/docs/prompt/reference/model-configuration' },
              { title: 'SDK & API', href: '/docs/prompt/reference/sdk-api' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Prompt FAQ & fixes', href: '/docs/prompt/troubleshooting' },
            ]
          },
        ]
      },
      {
        group: 'Skills',
        icon: 'puzzle',
        items: [
          { title: 'Overview', href: '/docs/skills' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding skills', href: '/docs/skills/concepts/understanding-skills' },
              { title: 'Versions & labels', href: '/docs/skills/concepts/versions-and-labels' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Create a skill', href: '/docs/skills/guides/create-a-skill' },
              { title: 'Publish & move labels', href: '/docs/skills/guides/publish-and-move-labels' },
              { title: 'Compare & restore versions', href: '/docs/skills/guides/compare-and-restore-versions' },
              { title: 'Import skills', href: '/docs/skills/guides/import-skills' },
              { title: 'Use a skill in your agent', href: '/docs/skills/guides/use-a-skill-in-your-agent' },
              { title: 'Track skill usage', href: '/docs/skills/guides/track-skill-usage' },
              { title: 'Find, archive and restore skills', href: '/docs/skills/guides/manage-the-library' },
              { title: 'Agent contexts', href: '/docs/skills/guides/agent-contexts' },
              { title: 'Reviews', href: '/docs/skills/guides/reviews' },
              { title: 'Workspace allowance', href: '/docs/skills/guides/workspace-allowance' },
              { title: 'Repository rollouts (Preview)', href: '/docs/skills/guides/repository-rollouts' },
              { title: 'Draft with AI (Preview)', href: '/docs/skills/guides/draft-with-ai' },
              { title: 'Skill loads in traces (Preview)', href: '/docs/skills/guides/skill-loads-in-traces' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Limits', href: '/docs/skills/reference/limits' },
              { title: 'SDK, MCP & API', href: '/docs/skills/reference/sdk-mcp-and-api' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Skills FAQ & fixes', href: '/docs/skills/troubleshooting' },
            ]
          },
        ]
      },
      {
        group: 'Protect',
        icon: 'shield',
        items: [
          { title: 'Overview', href: '/docs/protect' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Protect', href: '/docs/protect/concepts/understanding-protect' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Turn on a guardrail', href: '/docs/protect/guides/turn-on-a-guardrail' },
              { title: 'Test a guardrail', href: '/docs/protect/guides/test-a-guardrail' },
              { title: 'Review guardrail activity', href: '/docs/protect/guides/review-guardrail-activity' },
              { title: 'Run Protect from the SDK', href: '/docs/protect/guides/run-protect-from-the-sdk' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Guardrail checks', href: '/docs/protect/reference/guardrail-checks' },
              { title: 'Standalone REST API', href: '/docs/protect/reference/sdk-api' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Guardrail changes not taking effect', href: '/docs/protect/troubleshooting/guardrail-changes-not-taking-effect' },
              { title: 'Guardrail fires on the wrong requests', href: '/docs/protect/troubleshooting/guardrail-fires-on-the-wrong-requests' },
              { title: 'Protect SDK rejects an input', href: '/docs/protect/troubleshooting/protect-sdk-rejects-an-input' },
            ]
          },
        ]
      },
      {
        group: 'RBAC',
        icon: 'book',
        items: [
          { title: 'Admin & Settings', href: '/docs/admin-settings' },
          {
            title: 'Settings Pages',
            items: [
              { title: 'API Keys', href: '/docs/admin-settings/api-keys' },
              { title: 'Profile & Security', href: '/docs/admin-settings/profile-security' },
              { title: 'Developer', href: '/docs/admin-settings/developer' },
              { title: 'Organization Settings', href: '/docs/admin-settings/organization-settings' },
              { title: 'Single Sign-On', href: '/docs/admin-settings/sso' },
              { title: 'User Management', href: '/docs/admin-settings/user-management' },
              { title: 'Workspace Management', href: '/docs/admin-settings/workspace-management' },
              { title: 'AI Providers (BYOK)', href: '/docs/admin-settings/ai-providers' },
              { title: 'Connectors & Integrations', href: '/docs/admin-settings/integrations' },
              { title: 'MCP Server', href: '/docs/admin-settings/mcp-server' },
              { title: 'SSO & SAML', href: '/docs/admin-settings/sso-saml' },
              { title: 'Usage Summary', href: '/docs/admin-settings/usage-summary' },
              { title: 'Data Retention', href: '/docs/admin-settings/data-retention' },
              { title: 'Delete Data', href: '/docs/admin-settings/delete-data' },
              { title: 'License', href: '/docs/admin-settings/license' },
              { title: 'Early Access', href: '/docs/admin-settings/early-access' },
              { title: 'Updates', href: '/docs/admin-settings/updates' },
              { title: 'Audit Log', href: '/docs/admin-settings/audit-log' },
            ]
          },
          { title: 'Roles & Permissions', href: '/docs/roles-and-permissions' },
          {
            title: 'Billing',
            items: [
              { title: 'Overview', href: '/docs/billing' },
              { title: 'What you are billed for', href: '/docs/billing/concepts/what-you-are-billed-for' },
              { title: 'Model credits', href: '/docs/billing/concepts/model-credits' },
              { title: 'Pricing', href: '/docs/billing/reference/pricing' },
              { title: 'Manage your plan', href: '/docs/billing/guides/manage-your-plan' },
              { title: 'Startup Plan', href: '/docs/billing/guides/startup-plan' },
              { title: 'Security Pack', href: '/docs/billing/guides/security-pack' },
              { title: 'Google Cloud Marketplace', href: '/docs/billing/guides/google-cloud-marketplace' },
              { title: 'Control spend', href: '/docs/billing/guides/control-spend' },
              { title: 'Capabilities & licensing', href: '/docs/billing/reference/capabilities' },
            ]
          },
          { title: 'FAQ', href: '/docs/faq' },
        ]
      },
      {
        group: 'Environments',
        icon: 'layers',
        items: [
          { title: 'Overview', href: '/docs/environments' },
          { title: 'Quickstart', href: '/docs/environments/quickstart' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Environments', href: '/docs/environments/concepts/understanding-environments' },
              { title: 'RL Environments', href: '/docs/environments/concepts/rl-environments' },
              { title: 'Ready environments', href: '/docs/environments/concepts/ready-environments' },
              { title: 'Agents & versions', href: '/docs/environments/concepts/agents-and-versions' },
              { title: 'Contracts', href: '/docs/environments/concepts/contracts' },
              { title: 'Scenarios & Trials', href: '/docs/environments/concepts/scenarios-and-trials' },
              { title: 'Chat orchestration', href: '/docs/environments/concepts/chat-orchestration' },
              { title: 'Multi-agent apps', href: '/docs/environments/concepts/multi-agent-apps' },
              { title: 'Actors', href: '/docs/environments/concepts/actors' },
              { title: 'Personas', href: '/docs/environments/concepts/personas' },
              { title: 'Epoch', href: '/docs/environments/concepts/epoch' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Connect your agent', href: '/docs/environments/guides/connect-your-agent' },
              { title: 'Build an environment', href: '/docs/environments/guides/build-an-environment' },
              { title: 'Create with Agent Learning Kit', href: '/docs/environments/guides/create-with-alk' },
              { title: 'Build Environment from Scratch', href: '/docs/environments/guides/build-environment-from-scratch' },
              { title: 'Review the design', href: '/docs/environments/guides/review-the-design' },
              { title: 'Build a world from a container image', href: '/docs/environments/guides/build-a-world-from-a-container-image' },
              { title: 'Browse the environment catalog', href: '/docs/environments/guides/browse-the-environment-catalog' },
              { title: 'Use a ready environment with your agent', href: '/docs/environments/guides/use-a-ready-environment-with-your-agent' },
              { title: 'Customize a ready environment', href: '/docs/environments/guides/customize-a-ready-environment' },
              { title: 'Import a public benchmark', href: '/docs/environments/guides/import-a-public-benchmark' },
              { title: 'Run the repository harness', href: '/docs/environments/guides/alk-harness' },
              { title: 'Clone or provision a voice target', href: '/docs/environments/guides/provider-import' },
              { title: 'Review the contract', href: '/docs/environments/guides/review-the-contract' },
              { title: 'Work with scenarios', href: '/docs/environments/guides/work-with-scenarios' },
              { title: 'Add actors and test conditions', href: '/docs/environments/guides/add-actors-and-test-conditions' },
              { title: 'Review and save changes', href: '/docs/environments/guides/review-and-save-changes' },
              { title: 'Import evidence', href: '/docs/environments/guides/import-evidence' },
              { title: 'Add sources', href: '/docs/environments/guides/add-sources' },
              { title: 'Add evaluations', href: '/docs/environments/guides/add-evaluations' },
              { title: 'Run a simulation', href: '/docs/environments/guides/run-a-simulation' },
              { title: 'Check run readiness', href: '/docs/environments/guides/check-run-readiness' },
              { title: 'Run a split', href: '/docs/environments/guides/run-a-split' },
              { title: 'Run outbound calls and voicemail cases', href: '/docs/environments/guides/outbound-voice' },
              { title: 'Read run results', href: '/docs/environments/guides/read-run-results' },
              { title: 'Compare runs', href: '/docs/environments/guides/compare-runs' },
              { title: 'Ask about a run', href: '/docs/environments/guides/ask-about-a-run' },
              { title: 'Trace an Environment call', href: '/docs/environments/guides/trace-an-agent-run' },
              { title: 'Lock versions', href: '/docs/environments/guides/lock-versions' },
              { title: 'Environment history', href: '/docs/environments/guides/environment-history' },
              { title: 'Debug failures', href: '/docs/environments/guides/debug-failures' },
              { title: 'Read sandbox logs', href: '/docs/environments/guides/read-sandbox-logs' },
              { title: 'Run Epoch', href: '/docs/environments/guides/run-epoch' },
              { title: 'Review an epoch', href: '/docs/environments/guides/review-an-epoch' },
              { title: 'Fix with your coding agent', href: '/docs/environments/guides/fix-with-your-coding-agent' },
              { title: 'Manage agent versions', href: '/docs/environments/guides/manage-agent-versions' },
              { title: 'Sync a hosted agent', href: '/docs/environments/guides/sync-a-hosted-agent' },
              { title: 'Best practices', href: '/docs/environments/guides/best-practices' },
            ]
          },
          {
            title: 'References',
            items: [
              { title: 'Supported agents', href: '/docs/environments/reference/supported-agents' },
              { title: 'Ready environment catalog', href: '/docs/environments/reference/ready-environment-catalog' },
              { title: 'Public benchmark catalog', href: '/docs/environments/reference/public-benchmark-catalog' },
              { title: 'Agent versions & limits', href: '/docs/environments/reference/agent-versions-and-limits' },
              { title: 'Agents API', href: '/docs/environments/reference/agents-api' },
              { title: 'Environments API', href: '/docs/environments/reference/environments-api' },
              { title: 'Environment Runs API', href: '/docs/environments/reference/runs-api' },
              { title: 'Scenarios API', href: '/docs/environments/reference/scenarios-api' },
              { title: 'Evidence imports API', href: '/docs/environments/reference/evidence-imports-api' },
              { title: 'Public benchmarks API', href: '/docs/environments/reference/public-benchmarks-api' },
              { title: 'Harness configuration', href: '/docs/environments/reference/harness-configuration' },
              { title: 'Call receipts and voice metrics', href: '/docs/environments/reference/call-metrics' },
              { title: 'Run call scoring', href: '/docs/environments/reference/run-call-scoring' },
              { title: 'Evaluation API', href: '/docs/environments/reference/evaluation-api' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Environment FAQ & fixes', href: '/docs/environments/troubleshooting' },
              { title: 'Migrate from Simulate', href: '/docs/environments/migrate-from-simulate' },
            ]
          },
        ]
      },
    ]
  },
  {
    tab: 'Integrations',
    icon: 'plug',
    href: '/docs/integrations',
    groups: [
      {
        group: 'Integrations',
        items: integrationNavigation
      }
    ]
  },
  {
    tab: 'Cookbooks',
    icon: 'book',
    href: '/docs/cookbook',
    groups: [
      {
        group: 'Get Started',
        icon: 'rocket',
        items: [
          { title: 'Overview', href: '/docs/cookbook' },
          { title: 'Your First Evaluation', href: '/docs/cookbook/quickstart/first-eval' },
          { title: 'Dataset Management', href: '/docs/cookbook/quickstart/dataset-management' },
          { title: 'Dataset SDK Batch Eval', href: '/docs/cookbook/quickstart/batch-eval' },
          { title: 'Platform SDK Automation', href: '/docs/cookbook/quickstart/platform-sdk-automation' },
          { title: 'Evaluator SDK Basics', href: '/docs/cookbook/using-futureagi-evals' },
          { title: 'Datasets with the SDK', href: '/docs/cookbook/using-futureagi-dataset' },
          { title: 'Knowledge Base SDK', href: '/docs/cookbook/using-futureagi-kb' },
          { title: 'Protect Rules SDK', href: '/docs/cookbook/using-futureagi-protect' },
          { title: 'Self-Hosted Docker Compose', href: '/docs/cookbook/self-hosting/docker-compose-quickstart' },
          {
            title: 'Production & CI/CD',
            items: [
              { title: 'Monitoring and Alerts', href: '/docs/cookbook/quickstart/monitoring-alerts' },
              { title: 'Production Quality Monitoring', href: '/docs/cookbook/use-cases/production-quality-monitoring' },
              { title: 'Protect Safety Guardrails', href: '/docs/cookbook/quickstart/protect-guardrails' },
              { title: 'CI/CD Eval Pipeline', href: '/docs/cookbook/quickstart/cicd-eval-pipeline' },
              { title: 'Evaluation-Driven Development', href: '/docs/cookbook/quickstart/eval-driven-dev' },
            ]
          },
        ]
      },
      {
        group: 'Environments',
        icon: 'layers',
        items: [
          { title: 'Environments Cookbooks', href: '/docs/cookbook/environments' },
          {
            title: 'Voice & Chat Providers',
            collapsible: true,
            items: [
              { title: 'Test and verify a Vapi or Retell AI voice agent', href: '/docs/cookbook/environments/vapi-retell-voice' },
              { title: 'Test and verify a Retell AI chat agent', href: '/docs/cookbook/environments/retell-chat' },
              { title: 'Test and verify a LiveKit or phone voice agent', href: '/docs/cookbook/environments/livekit-phone-voice' },
            ]
          },
          {
            title: 'Agent Frameworks',
            collapsible: true,
            items: [
              { title: 'Test and fix a LangGraph agent with Run Epoch', href: '/docs/cookbook/environments/langgraph-agent' },
              { title: 'Test and fix an OpenAI Agents SDK agent with Run Epoch', href: '/docs/cookbook/environments/openai-agents-sdk' },
              { title: 'Test and fix a Claude Agent SDK agent with Run Epoch', href: '/docs/cookbook/environments/claude-agent-sdk' },
              { title: 'Test and fix a CrewAI multi-agent crew', href: '/docs/cookbook/environments/crewai-agent' },
              { title: 'Test and fix a Google ADK multi-agent orchestrator', href: '/docs/cookbook/environments/google-adk-agent' },
              { title: 'Test and fix a Pydantic AI tool-calling agent', href: '/docs/cookbook/environments/pydantic-ai-agent' },
              { title: 'Test and fix a LangChain SQL agent', href: '/docs/cookbook/environments/langchain-sql-agent' },
              { title: 'Test and fix a Deep Agents workflow', href: '/docs/cookbook/environments/deep-agents' },
              { title: 'Test and fix a LlamaIndex RAG agent', href: '/docs/cookbook/environments/llamaindex-rag-agent' },
            ]
          },
          {
            title: 'Protocols & Benchmarks',
            collapsible: true,
            items: [
              { title: 'Test and fix a custom HTTP chat agent', href: '/docs/cookbook/environments/http-endpoint-chat' },
              { title: 'Drive Environments and fix failures from a coding agent', href: '/docs/cookbook/environments/coding-agent-mcp-cli' },
              { title: 'Import and run a public benchmark', href: '/docs/cookbook/environments/public-benchmark-run' },
            ]
          },
          {
            title: 'Core Setup & CI Workflows',
            collapsible: true,
            items: [
              { title: 'Vapi Voice Agent', href: '/docs/cookbook/environments/vapi-voice-agent' },
              { title: 'Retell Voice Agent', href: '/docs/cookbook/environments/retell-voice-agent' },
              { title: 'Retell Chat Agent', href: '/docs/cookbook/environments/retell-chat-agent' },
              { title: 'LiveKit Voice Agent', href: '/docs/cookbook/environments/livekit-voice-agent' },
              { title: 'Phone Number Agent', href: '/docs/cookbook/environments/phone-number-agent' },
              { title: 'Code Agent from GitHub or Folder', href: '/docs/cookbook/environments/code-agent-from-github-or-folder' },
              { title: 'Ready Environment with Your Agent', href: '/docs/cookbook/environments/ready-environment-with-your-agent' },
              { title: 'Run from a Coding Agent', href: '/docs/cookbook/environments/run-from-a-coding-agent' },
              { title: 'Terminal and CI', href: '/docs/cookbook/environments/terminal-and-ci' },
            ]
          },
        ]
      },
      {
        group: 'Case Studies',
        icon: 'book',
        items: [
          { title: 'Case Studies', href: '/docs/cookbook/case-studies' },
          { title: 'How Harborline Logistics stopped mid-call ZIP code errors on Vapi', href: '/docs/cookbook/case-studies/harborline-voice-delivery-desk' },
          { title: 'How Alderwood Commerce shipped a verified LangGraph fix with Run Epoch', href: '/docs/cookbook/case-studies/alderwood-returns-autonomous-epoch' },
          { title: 'Cedarbrook Clinic: catching after-hours voice dispatch errors before callers do', href: '/docs/cookbook/case-studies/cedarbrook-clinical-voice-dispatch' },
          { title: 'Alder Freight: isolating and fixing a multi-agent CrewAI payout bug with Run Epoch', href: '/docs/cookbook/case-studies/alder-freight-multi-agent-claims' },
          { title: 'How Clearledger Ops verified coding-agent fixes without held-back leakage', href: '/docs/cookbook/case-studies/clearledger-coding-agent-mcp-loop' },
        ]
      },
      {
        group: 'Use Cases',
        icon: 'flask',
        items: [
          { title: 'Overview', href: '/docs/cookbook/use-cases' },
          {
            title: 'Chat & Support Agents',
            collapsible: true,
            items: [
              { title: 'Multi-Turn Conversation Eval', href: '/docs/cookbook/quickstart/conversation-eval' },
              { title: 'Session-Based Observability', href: '/docs/cookbook/quickstart/session-observability' },
              { title: 'LangGraph Agent Observability', href: '/docs/cookbook/observe-langgraph-agent-and-obtain-insights' },
            ]
          },
          {
            title: 'RAG & Document Q&A',
            collapsible: true,
            items: [
              { title: 'RAG Evaluation', href: '/docs/cookbook/quickstart/rag-evaluation' },
              { title: 'Hallucination Detection', href: '/docs/cookbook/quickstart/hallucination-detection' },
              { title: 'Evaluating RAG Applications', href: '/docs/cookbook/evaluate-rag' },
              { title: 'RAG Chatbot Trustworthiness', href: '/docs/cookbook/trustworthy-rag' },
              { title: 'Decrease RAG Hallucinations', href: '/docs/cookbook/decrease-hallucination' },
              { title: 'LangChain RAG Evaluation', href: '/docs/cookbook/rag-langchain' },
              { title: 'LlamaIndex PDF RAG Chatbot', href: '/docs/cookbook/llamaindex-pdf-rag' },
              { title: 'MongoDB Atlas RAG Chatbot', href: '/docs/cookbook/mongodb' },
              { title: 'Knowledge Base', href: '/docs/cookbook/quickstart/knowledge-base' },
            ]
          },
          {
            title: 'Multi-Agent & Tool Use',
            collapsible: true,
            items: [
              { title: 'CrewAI Research Team', href: '/docs/cookbook/crewai-research-team' },
              { title: 'Google ADK Error Feed', href: '/docs/cookbook/error-feed/google-adk-multi-agent' },
              { title: 'Agent Function Calling Eval', href: '/docs/cookbook/ai-agents' },
              { title: 'LangChain & LangGraph Observability', href: '/docs/cookbook/langchain-langgraph' },
            ]
          },
          {
            title: 'Content & Multimodal',
            collapsible: true,
            items: [
              { title: 'Meeting Summarization Eval', href: '/docs/cookbook/meeting-summarization' },
              { title: 'AI SDR Outreach Eval', href: '/docs/cookbook/ai-sdr' },
              { title: 'Image Evaluation', href: '/docs/cookbook/image-evaluation' },
              { title: 'Multimodal Evaluation', href: '/docs/cookbook/quickstart/multimodal-eval' },
              { title: 'Tone, Toxicity & Bias Evals', href: '/docs/cookbook/quickstart/tone-toxicity-bias-eval' },
            ]
          },
          {
            title: 'Text-to-SQL',
            collapsible: true,
            items: [
              { title: 'Text-to-SQL Evaluation', href: '/docs/cookbook/quickstart/text-to-sql-eval' },
              { title: 'Text-to-SQL Agent', href: '/docs/cookbook/text-to-sql' },
            ]
          },
        ]
      },
      {
        group: 'Platform',
        icon: 'server',
        items: [
          { title: 'Overview', href: '/docs/cookbook/platform' },
          {
            title: 'Tracing & Debugging',
            collapsible: true,
            items: [
              { title: 'Instrument and Verify', href: '/docs/cookbook/quickstart/instrument-and-verify' },
              { title: 'Instrument and Verify a Voice Agent', href: '/docs/cookbook/quickstart/instrument-and-verify-voice' },
              { title: 'Manual Tracing', href: '/docs/cookbook/quickstart/manual-tracing' },
              { title: 'Distributed Tracing', href: '/docs/cookbook/quickstart/distributed-tracing' },
              { title: 'A2A Multi-Agent Tracing', href: '/docs/cookbook/quickstart/a2a-multi-agent-trace' },
              { title: 'RAG Retrieval Tracing', href: '/docs/cookbook/quickstart/rag-retrieval-tracing' },
              { title: 'Inline Evals in Tracing', href: '/docs/cookbook/quickstart/inline-evals-tracing' },
              { title: 'Compare OpenAI-Compatible Providers', href: '/docs/cookbook/quickstart/compare-compatible-providers' },
              { title: 'Portkey Integration', href: '/docs/cookbook/portkey-integration' },
              { title: 'Debug Traces from IDE', href: '/docs/cookbook/mcp/debug-traces-from-ide' },
              { title: 'Falcon AI Trace Debugging', href: '/docs/cookbook/falcon-ai/context-aware-debugging' },
              { title: 'Falcon AI End-to-End Workflow', href: '/docs/cookbook/falcon-ai/end-to-end' },
            ]
          },
          {
            title: 'Evaluation Workflows',
            collapsible: true,
            items: [
              { title: 'Custom Eval Metrics', href: '/docs/cookbook/quickstart/custom-eval-metrics' },
              { title: 'Async & Batch Evaluations', href: '/docs/cookbook/quickstart/async-batch-eval' },
              { title: 'Eval Correction Loop', href: '/docs/cookbook/evaluation/eval-correction-loop' },
              { title: 'Eval Metrics for Optimization', href: '/docs/cookbook/eval-metrics-optimization' },
              { title: 'Comparing Prompts and Models', href: '/docs/cookbook/quickstart/experimentation-compare-prompts' },
            ]
          },
          {
            title: 'Datasets',
            collapsible: true,
            items: [
              { title: 'Synthetic Data Generation', href: '/docs/cookbook/quickstart/synthetic-data-generation' },
              { title: 'Dynamic Dataset Columns', href: '/docs/cookbook/quickstart/dynamic-dataset-columns' },
              { title: 'Hugging Face Dataset Import', href: '/docs/cookbook/quickstart/huggingface-dataset-import' },
              { title: 'Dataset Annotation', href: '/docs/cookbook/quickstart/dataset-annotation' },
              { title: 'Golden Datasets from Traces', href: '/docs/cookbook/falcon-ai/golden-datasets-from-traces' },
            ]
          },
          {
            title: 'Prompts & Optimization',
            collapsible: true,
            items: [
              { title: 'Prompt Versioning', href: '/docs/cookbook/quickstart/prompt-versioning' },
              { title: 'Prompt Optimization', href: '/docs/cookbook/quickstart/prompt-optimization' },
              { title: 'Basic Prompt Optimization', href: '/docs/cookbook/basic-optimization' },
              { title: 'End-to-End Prompt Optimization', href: '/docs/cookbook/end-to-end-optimization' },
              { title: 'GEPA Optimization', href: '/docs/cookbook/gepa-optimization' },
              { title: 'Dataset Optimization', href: '/docs/cookbook/quickstart/dataset-optimization' },
              { title: 'Custom Datasets for Optimization', href: '/docs/cookbook/import-datasets' },
              { title: 'Comparing Prompt Optimizers', href: '/docs/cookbook/quickstart/compare-optimizers' },
              { title: 'Comparing Optimizers', href: '/docs/cookbook/compare-optimization' },
              { title: 'Semantic Caching', href: '/docs/cookbook/command-center/semantic-caching' },
            ]
          },
        ]
      },
    ]
  },
  {
    tab: 'SDK',
    icon: 'code',
    href: '/docs/sdk',
    groups: [
      {
        group: 'SDK Overview',
        icon: 'code',
        items: [
          { title: 'SDK Overview', href: '/docs/sdk' },
          { title: 'Client Lifecycle', href: '/docs/sdk/client-lifecycle' },
          { title: 'Connection security and errors', href: '/docs/sdk/connection-security' },
          { title: 'Use the platform client reliably', href: '/docs/sdk/platform-client-reliability' },
          {
            title: 'List of SDKs',
            items: [
              { title: 'Evaluation', href: '/docs/sdk/list/evaluation' },
              { title: 'TraceAI', href: '/docs/sdk/list/traceai' },
              { title: 'Core SDKs', href: '/docs/sdk/list/core' },
            ]
          },
        ]
      },
      // Generated from the SDK repository (scripts/sync-sdk-reference.mjs); one page per resource.
      sdkReferenceNavigation,
      {
        group: 'Agent Learning Kit',
        icon: 'flask',
        items: [
          { title: 'Overview', href: '/docs/agent-learning-kit' },
          { title: 'Quickstart', href: '/docs/agent-learning-kit/quickstart' },
          { title: 'Concepts', href: '/docs/agent-learning-kit/concepts' },
          { title: 'Simulate (fi.alk.simulate)', href: '/docs/agent-learning-kit/simulate' },
          { title: 'Evals (fi.alk.evals)', href: '/docs/agent-learning-kit/evals' },
          { title: 'Optimize (fi.alk.optimize)', href: '/docs/agent-learning-kit/optimize' },
          { title: 'Migrate to Agent Learning Kit', href: '/docs/agent-learning-kit/migrate' },
          { title: 'Run and verify a manifest', href: '/docs/sdk/agent-learning-kit/cli' },
          { title: 'LangChain and LangGraph targets', href: '/docs/sdk/agent-learning-kit/framework-adapters' },
          {
            title: 'Reference',
            items: [
              { title: 'Python Reference', href: '/docs/agent-learning-kit/reference/python' },
              { title: 'CLI Reference (agent-learn)', href: '/docs/agent-learning-kit/reference/cli' },
              { title: 'TypeScript Reference', href: '/docs/agent-learning-kit/reference/typescript' },
            ]
          },
        ]
      },
      {
        group: 'Evaluation',
        icon: 'chart',
        items: [
          { title: 'Overview', href: '/docs/sdk/evals' },
          { title: 'Running Evaluations', href: '/docs/sdk/evals/evaluate' },
          { title: 'Evaluation inputs', href: '/docs/sdk/testcase' },
          { title: 'Saved Runs and Regression Tests', href: '/docs/sdk/agent-learning-kit/eval-suites' },
          { title: 'AutoEval', href: '/docs/sdk/evals/autoeval' },
          { title: 'LLM-as-Judge', href: '/docs/sdk/evals/llm-judge' },
          { title: 'Guardrails', href: '/docs/sdk/evals/guardrails-module' },
          { title: 'Local & Hybrid', href: '/docs/sdk/evals/local' },
          { title: 'Distributed Evaluator', href: '/docs/sdk/evals/distributed' },
          { title: 'Streaming', href: '/docs/sdk/evals/streaming' },
          { title: 'Cloud Evals', href: '/docs/sdk/evals/cloud-evals' },
          { title: 'Feedback Loops', href: '/docs/sdk/evals/feedback' },
          { title: 'Code Security', href: '/docs/sdk/evals/code-security' },
          { title: 'OpenTelemetry', href: '/docs/sdk/evals/otel' },
          {
            title: 'Metrics Reference',
            items: [
              { title: 'Overview', href: '/docs/sdk/evals/metrics' },
              { title: 'String & Similarity', href: '/docs/sdk/evals/metrics/string' },
              { title: 'JSON & Structured', href: '/docs/sdk/evals/metrics/json' },
              { title: 'Hallucination', href: '/docs/sdk/evals/metrics/hallucination' },
              { title: 'RAG', href: '/docs/sdk/evals/metrics/rag' },
              { title: 'Agents & Functions', href: '/docs/sdk/evals/metrics/agents' },
              { title: 'Guardrails', href: '/docs/sdk/evals/metrics/guardrails' },
            ]
          },
        ]
      },
      {
        group: 'traceAI',
        icon: 'eye',
        items: [
          { title: 'Overview', href: '/docs/sdk/tracing' },
          {
            title: 'How-to guides',
            items: [
              { title: 'Set up tracing', href: '/docs/sdk/tracing/set-up-tracing' },
              { title: 'Instrument with helpers', href: '/docs/sdk/tracing/instrument-with-traceai-helpers' },
              { title: 'Set session & user IDs', href: '/docs/sdk/tracing/set-session-user-id' },
              { title: 'Attributes, metadata & tags', href: '/docs/sdk/tracing/add-attributes-metadata-tags' },
              { title: 'Log prompt templates', href: '/docs/sdk/tracing/log-prompt-templates' },
              { title: 'Events, exceptions & status', href: '/docs/sdk/tracing/add-events-exceptions-status' },
              { title: 'Mask attributes', href: '/docs/sdk/tracing/mask-span-attributes' },
              { title: 'Short-lived processes', href: '/docs/sdk/tracing/short-lived-processes' },
              { title: 'Create tool spans', href: '/docs/sdk/tracing/create-tool-spans' },
              { title: 'Get span context', href: '/docs/sdk/tracing/get-current-span-context' },
              { title: 'In-line evals', href: '/docs/sdk/tracing/in-line-evals' },
              { title: 'Annotate via API', href: '/docs/sdk/tracing/annotating-using-api' },
              { title: 'Advanced examples', href: '/docs/sdk/tracing/advanced-tracing-examples' },
              { title: 'Langfuse integration', href: '/docs/sdk/tracing/langfuse-integration' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'register()', href: '/docs/sdk/tracing/register' },
              { title: 'FITracer & custom spans', href: '/docs/sdk/tracing/fitracer' },
              { title: 'Context helpers', href: '/docs/sdk/tracing/context-helpers' },
              { title: 'TraceConfig', href: '/docs/sdk/tracing/trace-config' },
              { title: 'EvalTags', href: '/docs/sdk/tracing/eval-tags' },
              { title: 'Instrumentors', href: '/docs/sdk/tracing/instrumentors' },
              { title: 'Environment variables', href: '/docs/sdk/tracing/environment-variables' },
              { title: 'Semantic conventions', href: '/docs/sdk/tracing/semantic-conventions' },
              { title: 'Tracing Packages Reference', href: '/docs/sdk/tracing/packages-reference' },
              { title: 'SDK Reference: Contexts', href: '/docs/sdk/reference/contexts' },
              { title: 'SDK Reference: Gateway Client (fi.gateway)', href: '/docs/sdk/reference/gateway-client' },
              { title: 'SDK Reference: Skills', href: '/docs/sdk/reference/skills' },
              { title: 'SDK Reference: SQL', href: '/docs/sdk/reference/sql' },
              { title: 'SDK Reference: Telemetry', href: '/docs/sdk/reference/telemetry' },
            ]
          },
        ]
      },
      {
        group: 'RL Environments',
        icon: 'play',
        items: [
          { title: 'Environments & Epochs SDK', href: '/docs/sdk/reference/environments' },
          { title: 'Change and re-test an environment', href: '/docs/sdk/simulate/change-and-re-test-an-environment' },
        ]
      },
      {
        group: 'Datasets',
        icon: 'table',
        items: [
          { title: 'Overview', href: '/docs/sdk/datasets' },
          { title: 'Experiments', href: '/docs/sdk/experiments' },
        ]
      },
      {
        group: 'ALK Optimization',
        icon: 'gauge',
        items: [
          { title: 'Overview', href: '/docs/sdk/optimization' },
          { title: 'Optimize from a manifest', href: '/docs/sdk/agent-learning-kit/optimization-manifests' },
        ]
      },
      {
        group: 'Annotation Queues',
        icon: 'pen',
        items: [
          { title: 'Overview', href: '/docs/sdk/annotation-queues' },
          {
            title: 'Concepts',
            items: [
              { title: 'Labels', href: '/docs/sdk/annotation-queues/labels' },
              { title: 'Queue management', href: '/docs/sdk/annotation-queues/queues' },
              { title: 'Queue lifecycle', href: '/docs/sdk/annotation-queues/lifecycle' },
              { title: 'Queue items', href: '/docs/sdk/annotation-queues/items' },
              { title: 'Annotations', href: '/docs/sdk/annotation-queues/annotations' },
              { title: 'Scores', href: '/docs/sdk/annotation-queues/scores' },
              { title: 'Progress & analytics', href: '/docs/sdk/annotation-queues/analytics' },
              { title: 'Export', href: '/docs/sdk/annotation-queues/export' },
              { title: 'Data models', href: '/docs/sdk/annotation-queues/data-models' },
            ]
          },
        ]
      },
      {
        group: 'Knowledge Base',
        icon: 'brain',
        items: [
          { title: 'Overview', href: '/docs/sdk/knowledgebase' },
        ]
      },
      {
        group: 'Protect',
        icon: 'shield',
        items: [
          { title: 'Overview', href: '/docs/sdk/protect' },
        ]
      },
      {
        group: 'Platform SDK Reference',
        icon: 'code',
        items: [
          { title: 'Reference Overview', href: '/docs/sdk/reference' },
          { title: 'Gateway Client (fi.gateway)', href: '/docs/sdk/reference/gateway-client' },
          { title: 'Contexts', href: '/docs/sdk/reference/contexts' },
          { title: 'Context Credentials', href: '/docs/sdk/reference/context-credentials' },
          { title: 'Skills', href: '/docs/sdk/reference/skills' },
          { title: 'Skill Consumption', href: '/docs/sdk/reference/skill-consumption' },
          { title: 'Skills Models', href: '/docs/sdk/reference/skills-models' },
          { title: 'SQL Query SDK', href: '/docs/sdk/reference/sql' },
          { title: 'Telemetry & Attribution', href: '/docs/sdk/reference/telemetry' },
        ]
      }
    ]
  },
  {
    tab: 'CLI',
    icon: 'zap',
    href: '/docs/cli',
    groups: [
      {
        group: 'CLI',
        icon: 'zap',
        items: [
          { title: 'Overview', href: '/docs/cli' },
          { title: 'Quickstart', href: '/docs/cli/quickstart' },
          { title: 'Install and auth', href: '/docs/cli/install-and-auth' },
          {
            title: 'Observe and evaluate',
            items: [
              { title: 'Tracing', href: '/docs/cli/tracing' },
              { title: 'Datasets', href: '/docs/cli/datasets' },
              { title: 'Evals', href: '/docs/cli/evals' },
              { title: 'Prompts and gateway', href: '/docs/cli/prompts-and-gateway' },
            ]
          },
          {
            title: 'RL Environments',
            items: [
              { title: 'RL Environments quickstart', href: '/docs/cli/simulate-quickstart' },
              { title: 'Agents', href: '/docs/cli/agents', badge: 'Upcoming' },
              { title: 'Environments', href: '/docs/cli/environments' },
              { title: 'Scenarios, suites and personas', href: '/docs/cli/scenarios-suites-and-personas' },
              { title: 'Runs', href: '/docs/cli/runs' },
              { title: 'Epoch', href: '/docs/cli/epoch' },
              { title: 'Actors and evaluations', href: '/docs/cli/actors-and-evaluations' },
            ]
          },
          {
            title: 'Automate',
            items: [
              { title: 'Coding agents', href: '/docs/cli/coding-agents' },
              { title: 'Skills', href: '/docs/cli/skills' },
              { title: 'Settings as code', href: '/docs/cli/settings-as-code', badge: 'Upcoming' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Launch tracing and verify a span', href: '/docs/cli/tracing-setup' },
              { title: 'Check stored traces in CI', href: '/docs/cli/trace-check' },
              { title: 'Test a judge and gate a suite in CI', href: '/docs/cli/eval-suite' },
              { title: 'Test gateway rules', href: '/docs/cli/test-gateway-guards' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Configuration and output', href: '/docs/cli/configuration-and-output' },
              { title: 'Call any endpoint', href: '/docs/cli/api' },
              { title: 'CLI API reference', href: '/docs/cli/api-reference' },
            ]
          },
        ]
      },
    ]
  },
  {
    tab: 'API',
    icon: 'webhook',
    href: '/docs/api',
    groups: [
      {
        group: 'API Reference',
        items: [
          { title: 'API Reference', href: '/docs/api' },
          { title: 'Connector catalog and OAuth clients', href: '/docs/api/connector-catalog' },
          {
            title: 'Health',
            items: [
              { title: 'Health Check', href: '/docs/api/health/healthcheck' },
            ]
          },
          {
            title: 'Observability',
            items: [
              { title: 'OTLP Trace Ingestion', href: '/docs/api/observability/otlp-ingestion' },
              { title: 'Public Observe API (/tracer/public/v1)', href: '/docs/api/observe-public' },
              { title: 'Webhooks, Connections & Platform Skills API', href: '/docs/api/webhooks' },
              { title: 'List Projects', href: '/docs/api/observability/list-projects' },
              { title: 'List Traces', href: '/docs/api/observability/list-traces' },
              { title: 'List Observation Spans', href: '/docs/api/observability/list-spans' },
            ]
          },
          {
            title: 'Error Feed',
            items: [
              { title: 'List Error Feed Issues', href: '/docs/api/error-feed/list-issues' },
              { title: 'Get & Update Error Feed Issue', href: '/docs/api/error-feed/get-and-update-issue' },
              { title: 'Error Feed Escalation Settings', href: '/docs/api/error-feed/escalation-settings' },
            ]
          },
          {
            title: 'Alerts',
            items: [
              { title: 'List & Create Alert Rules', href: '/docs/api/alerts/list-and-create-alerts' },
              { title: 'Get, Update, Delete & Test Alert Rule', href: '/docs/api/alerts/manage-alert' },
            ]
          },
          {
            title: 'Derived Metrics',
            items: [
              { title: 'List & Create Derived Metrics', href: '/docs/api/derived-metrics/list-and-create-derived-metrics' },
              { title: 'Get, Update & Preview Derived Metric', href: '/docs/api/derived-metrics/get-and-update-derived-metric' },
              { title: 'Start & List Derived Metric Runs', href: '/docs/api/derived-metrics/run-derived-metric' },
            ]
          },
          {
            title: 'SDK Evaluations',
            items: [
              { title: 'Run Standalone Evaluation', href: '/docs/api/sdk-evaluations/run-eval' },
              { title: 'List & Inspect SDK Eval Templates', href: '/docs/api/sdk-evaluations/list-evals' },
              { title: 'Configure External Evaluations', href: '/docs/api/sdk-evaluations/configure-evaluations' },
              { title: 'Evaluate CI/CD Pipeline', href: '/docs/api/sdk-evaluations/evaluate-pipeline' },
            ]
          },
          {
            title: 'Eval Templates',
            items: [
              { title: 'List Eval Templates (v2)', href: '/docs/api/eval-templates/list-eval-templates' },
            ]
          },
          {
            title: 'Eval Tasks',
            items: [
              { title: 'List Eval Tasks', href: '/docs/api/eval-tasks/list-eval-tasks-filtered' },
              { title: 'Create Eval Task', href: '/docs/api/eval-tasks/create-eval-task' },
              { title: 'Get Eval Task', href: '/docs/api/eval-tasks/get-eval-task' },
              { title: 'Update Eval Task', href: '/docs/api/eval-tasks/update-eval-task' },
              { title: 'Delete Eval Task', href: '/docs/api/eval-tasks/delete-eval-task' },
              { title: 'Bulk Delete Eval Tasks', href: '/docs/api/eval-tasks/bulk-delete-eval-tasks' },
              { title: 'Pause Eval Task', href: '/docs/api/eval-tasks/pause-eval-task' },
              { title: 'Unpause Eval Task', href: '/docs/api/eval-tasks/unpause-eval-task' },
              { title: 'Eval Task Aggregations', href: '/docs/api/eval-tasks/eval-task-aggregations' },
            ]
          },
          {
            title: 'Custom Eval Configs',
            items: [
              { title: 'List Custom Eval Configs', href: '/docs/api/custom-eval-configs/list-configs-filtered' },
              { title: 'Create Custom Eval Config', href: '/docs/api/custom-eval-configs/create-custom-eval-config' },
              { title: 'Get Custom Eval Config', href: '/docs/api/custom-eval-configs/get-custom-eval-config' },
              { title: 'Update Custom Eval Config', href: '/docs/api/custom-eval-configs/update-custom-eval-config' },
              { title: 'Delete Custom Eval Config', href: '/docs/api/custom-eval-configs/delete-custom-eval-config' },
              { title: 'Check Config Exists', href: '/docs/api/custom-eval-configs/check-config-exists' },
              { title: 'Run Custom Evaluation', href: '/docs/api/custom-eval-configs/run-evaluation' },
              { title: 'Get Custom Eval Config by Name', href: '/docs/api/custom-eval-configs/get-custom-eval-by-name' },
            ]
          },
          {
            title: 'Dataset Evals',
            items: [
              { title: 'Get Eval Template Names', href: '/docs/api/dataset-evals/get-eval-template-names' },
              { title: 'Create Custom Eval Template', href: '/docs/api/dataset-evals/create-custom-eval-template' },
              { title: 'List Dataset Evals', href: '/docs/api/dataset-evals/list-dataset-evals' },
              { title: 'Get Eval Structure', href: '/docs/api/dataset-evals/get-eval-structure' },
              { title: 'Add Dataset Eval', href: '/docs/api/dataset-evals/add-dataset-eval' },
              { title: 'Start Evals Process', href: '/docs/api/dataset-evals/start-evals-process' },
              { title: 'Delete Dataset Eval', href: '/docs/api/dataset-evals/delete-dataset-eval' },
              { title: 'Edit and Run Eval', href: '/docs/api/dataset-evals/edit-and-run-eval' },
              { title: 'Stop Dataset Evaluation', href: '/docs/api/dataset-evals/stop-user-eval' },
            ]
          },
          {
            title: 'Prompt Hub',
            items: [
              { title: 'List & Retrieve Prompt Templates', href: '/docs/api/prompts/list-prompt-templates' },
            ]
          },
          {
            title: 'Experiments',
            items: [
              { title: 'List Experiments (v2)', href: '/docs/api/experiments/list-experiments' },
            ]
          },
          {
            title: 'Knowledge Base',
            items: [
              { title: 'List & Create Knowledge Bases', href: '/docs/api/knowledge-base/manage-knowledge-bases' },
            ]
          },
          {
            title: 'RL Environments API',
            items: [
              { title: 'RL Environments API Overview', href: '/docs/api/environments' },
            ]
          },
          {
            title: 'Epoch API',
            items: [
              { title: 'Epoch API Overview', href: '/docs/api/epoch' },
            ]
          },
          {
            title: 'RL Trainer API',
            items: [
              { title: 'RL Trainer API (/simulate/api/rl/v1)', href: '/docs/api/rl-trainer' },
            ]
          },
          {
            title: 'Personas',
            items: [
              { title: 'List Personas', href: '/docs/api/personas/listpersonas' },
              { title: 'Create Persona', href: '/docs/api/personas/createpersona' },
              { title: 'Update Persona', href: '/docs/api/personas/updatepersona' },
              { title: 'Delete Persona', href: '/docs/api/personas/deletepersona' },
              { title: 'Duplicate Persona', href: '/docs/api/personas/duplicatepersona' },
            ]
          },
          {
            title: 'Agent Definitions',
            items: [
              { title: 'List Agent Definitions', href: '/docs/api/agent-definitions/listagentdefinitions' },
              { title: 'Create Agent Definition', href: '/docs/api/agent-definitions/createagentdefinition' },
              { title: 'Get Agent Definition', href: '/docs/api/agent-definitions/getagentdefinition' },
              { title: 'Delete Agent Definitions', href: '/docs/api/agent-definitions/deleteagentdefinitions' },
              { title: 'Fetch from Provider', href: '/docs/api/agent-definitions/fetchassistantfromprovider' },
              { title: 'Edit Agent Definition', href: '/docs/api/agent-definitions/editagentdefinition' },
              { title: 'Delete Agent Definition', href: '/docs/api/agent-definitions/deleteagentdefinition' },
              { title: 'List Agent Runs', href: '/docs/api/agent-definitions/listagentruns' },
            ]
          },
          {
            title: 'Agent Versions',
            items: [
              { title: 'List Agent Versions', href: '/docs/api/agent-versions/listagentversions' },
              { title: 'Create Agent Version', href: '/docs/api/agent-versions/createagentversion' },
              { title: 'Get Agent Version', href: '/docs/api/agent-versions/getagentversion' },
              { title: 'Get Version Call Executions', href: '/docs/api/agent-versions/getversioncallexecutions' },
              { title: 'Get Version Eval Summary', href: '/docs/api/agent-versions/getversionevalsummary' },
              { title: 'Activate Agent Version', href: '/docs/api/agent-versions/activateagentversion' },
              { title: 'Set Production Agent Version', href: '/docs/api/agent-versions/productionagentversion' },
              { title: 'Restore Agent Version', href: '/docs/api/agent-versions/restoreagentversion' },
              { title: 'Change Agent Version', href: '/docs/api/agent-versions/changeagentversion' },
              { title: 'Delete Agent Version (Deprecated)', href: '/docs/api/agent-versions/deleteagentversion' },
            ]
          },
          {
            title: 'Run Tests',
            items: [
              { title: 'List Test Runs', href: '/docs/api/run-tests/listruntests' },
              { title: 'Create Run Test', href: '/docs/api/run-tests/createruntest' },
              { title: 'Get Test Run Details', href: '/docs/api/run-tests/getruntestdetails' },
              { title: 'Update Run Test', href: '/docs/api/run-tests/updateruntest' },
              { title: 'Update Run Test Components', href: '/docs/api/run-tests/updatetestcomponents' },
              { title: 'Delete Test Run', href: '/docs/api/run-tests/deleteruntest' },
              { title: 'Execute Run Test', href: '/docs/api/run-tests/executeruntest' },
              { title: 'Get Test Executions', href: '/docs/api/run-tests/gettestexecutions' },
              { title: 'List Call Executions', href: '/docs/api/run-tests/getcallexecutions' },
              { title: 'Get Test Scenarios', href: '/docs/api/run-tests/gettestscenarios' },
              { title: 'Get Eval Summary', href: '/docs/api/run-tests/getevalsummary' },
              { title: 'Compare Eval Summaries', href: '/docs/api/run-tests/compareevalsummaries' },
              { title: 'Add Eval Configs', href: '/docs/api/run-tests/addevalconfigs' },
              { title: 'Update Eval Config', href: '/docs/api/run-tests/updateevalconfig' },
              { title: 'Delete Eval Config', href: '/docs/api/run-tests/deleteevalconfig' },
              { title: 'Get Eval Config Structure', href: '/docs/api/run-tests/getevalconfigstructure' },
              { title: 'Run New Evals', href: '/docs/api/run-tests/runnewevalsontestexecution' },
              { title: 'Rerun Test Executions', href: '/docs/api/run-tests/reruntestexecutions' },
              { title: 'Delete Test Executions', href: '/docs/api/run-tests/deletetestexecutions' },
            ]
          },
          {
            title: 'Test Executions',
            items: [
              { title: 'Get Execution Details', href: '/docs/api/test-executions/gettestexecutiondetails' },
              { title: 'Get Execution Status', href: '/docs/api/test-executions/gettestexecutionstatus' },
              { title: 'Get Execution KPIs', href: '/docs/api/test-executions/getkpis' },
              { title: 'Get Performance Summary', href: '/docs/api/test-executions/getperformancesummary' },
              { title: 'Cancel Execution', href: '/docs/api/test-executions/cancelexecution' },
              { title: 'Delete Test Execution', href: '/docs/api/test-executions/deletetestexecution' },
              { title: 'Rerun Calls', href: '/docs/api/test-executions/reruncalls' },
              { title: 'Get Call Details', href: '/docs/api/test-executions/getcallexecutiondetails' },
              { title: 'Update Call Execution Status', href: '/docs/api/test-executions/updatecallexecution' },
              { title: 'Delete Call Execution', href: '/docs/api/test-executions/deletecallexecution' },
            ]
          },
          {
            title: 'Datasets',
            items: [
              { title: 'Datasets API Directory', href: '/docs/api/datasets' },
              { title: 'List Datasets', href: '/docs/api/datasets/list-datasets' },
              { title: 'Get Dataset Table', href: '/docs/api/datasets/get-dataset-table' },
              { title: 'Download Dataset', href: '/docs/api/datasets/download-dataset' },
              { title: 'Create Dataset', href: '/docs/api/datasets/create-dataset' },
              { title: 'Create Empty Dataset', href: '/docs/api/datasets/create-empty-dataset' },
              { title: 'Upload Dataset from File', href: '/docs/api/datasets/upload-dataset' },
              { title: 'Create from HuggingFace', href: '/docs/api/datasets/create-dataset-from-huggingface' },
              { title: 'Clone Dataset', href: '/docs/api/datasets/clone-dataset' },
              { title: 'Duplicate Dataset', href: '/docs/api/datasets/duplicate-dataset' },
              { title: 'Add as New Dataset', href: '/docs/api/datasets/add-as-new' },
              { title: 'Update Dataset', href: '/docs/api/datasets/update-dataset' },
              { title: 'Merge Dataset', href: '/docs/api/datasets/merge-dataset' },
              { title: 'Delete Dataset', href: '/docs/api/datasets/delete-dataset' },
              { title: 'Add Rows to Dataset', href: '/docs/api/datasets/add-rows' },
              { title: 'Add Rows from File', href: '/docs/api/datasets/add-rows-from-file' },
              { title: 'Add Empty Rows', href: '/docs/api/datasets/add-empty-rows' },
              { title: 'Add Rows from Existing', href: '/docs/api/datasets/add-rows-from-existing' },
              { title: 'Add Rows from HuggingFace', href: '/docs/api/datasets/add-rows-from-huggingface' },
              { title: 'Duplicate Rows', href: '/docs/api/datasets/duplicate-rows' },
              { title: 'Delete Rows', href: '/docs/api/datasets/delete-rows' },
              { title: 'Update Cell Value', href: '/docs/api/datasets/update-cell-value' },
              { title: 'Dataset Splits', href: '/docs/api/datasets/splits' },
              { title: 'Refresh Dataset Explanation Summary', href: '/docs/api/datasets/refresh-explanation-summary' },
            ]
          },
          {
            title: 'Dataset Columns',
            items: [
              { title: 'Get Column Details', href: '/docs/api/datasets/columns/get-column-details' },
              { title: 'Get Column Config', href: '/docs/api/datasets/columns/get-column-config' },
              { title: 'Add Static Column', href: '/docs/api/datasets/columns/add-static-column' },
              { title: 'Add Multiple Static Columns', href: '/docs/api/datasets/columns/add-multiple-static-columns' },
              { title: 'Add Columns', href: '/docs/api/datasets/columns/add-columns' },
              { title: 'Update Column Name', href: '/docs/api/datasets/columns/update-column-name' },
              { title: 'Update Column Type', href: '/docs/api/datasets/columns/update-column-type' },
              { title: 'Delete Column', href: '/docs/api/datasets/columns/delete-column' },
            ]
          },
          {
            title: 'Dataset Run Prompt',
            items: [
              { title: 'Add Run Prompt Column', href: '/docs/api/datasets/run-prompt/add-run-prompt-column' },
              { title: 'Edit Run Prompt Column', href: '/docs/api/datasets/run-prompt/edit-run-prompt-column' },
              { title: 'Get Run Prompt Config', href: '/docs/api/datasets/run-prompt/retrieve-run-prompt-column-config' },
              { title: 'Get Run Prompt Options', href: '/docs/api/datasets/run-prompt/retrieve-run-prompt-options' },
              { title: 'Get Model Voices', href: '/docs/api/datasets/run-prompt/get-model-voices' },
              { title: 'TTS Voices', href: '/docs/api/datasets/run-prompt/tts-voices' },
              { title: 'Create TTS Voice', href: '/docs/api/datasets/run-prompt/create-tts-voice' },
              { title: 'Get Column Values', href: '/docs/api/datasets/run-prompt/get-column-values' },
            ]
          },
          {
            title: 'Dataset Analytics',
            items: [
              { title: 'Run Prompt Stats', href: '/docs/api/datasets/analytics/run-prompt-stats' },
              { title: 'Eval Stats', href: '/docs/api/datasets/analytics/eval-stats' },
              { title: 'Annotation Summary', href: '/docs/api/datasets/analytics/annotation-summary' },
              { title: 'Explanation Summary', href: '/docs/api/datasets/analytics/explanation-summary' },
            ]
          },
          {
            title: 'Experiments',
            items: [
              { title: 'Experiments Overview', href: '/docs/api/experiments' },
              { title: 'Create Experiment', href: '/docs/api/experiments/create-experiment' },
              { title: 'Read Experiments', href: '/docs/api/experiments/read-experiments' },
              { title: 'Update Experiment', href: '/docs/api/experiments/update-experiment' },
              { title: 'Rerun Experiments', href: '/docs/api/experiments/rerun-experiments' },
              { title: 'Rerun Experiment Cells', href: '/docs/api/experiments/rerun-cells' },
              { title: 'Stop Experiment', href: '/docs/api/experiments/stop-experiment' },
              { title: 'Delete Experiments', href: '/docs/api/experiments/delete-experiments' },
              { title: 'Compare Configurations', href: '/docs/api/experiments/compare-experiments' },
            ]
          },
          {
            title: 'Annotation Scores',
            items: [
              { title: 'Create Score', href: '/docs/api/annotations/scores/create-score' },
              { title: 'Bulk Create Scores', href: '/docs/api/annotations/scores/bulk-create-scores' },
              { title: 'Get Scores for Source', href: '/docs/api/annotations/scores/get-scores-for-source' },
              { title: 'List Scores', href: '/docs/api/annotations/scores/list-scores' },
              { title: 'Get Annotation Score', href: '/docs/api/annotations/scores/get-score' },
              { title: 'Update Annotation Score', href: '/docs/api/annotations/scores/update-score' },
              { title: 'Delete Score', href: '/docs/api/annotations/scores/delete-score' },
            ]
          },
          {
            title: 'Annotation Labels',
            items: [
              { title: 'Create Label', href: '/docs/api/annotations/labels/create-label' },
              { title: 'List Labels', href: '/docs/api/annotations/labels/list-labels' },
              { title: 'Get Label', href: '/docs/api/annotations/labels/get-label' },
              { title: 'Update Label', href: '/docs/api/annotations/labels/update-label' },
              { title: 'Delete Label', href: '/docs/api/annotations/labels/delete-label' },
              { title: 'Restore Label', href: '/docs/api/annotations/labels/restore-label' },
            ]
          },
          {
            title: 'Annotation Queues',
            items: [
              { title: 'Create Queue', href: '/docs/api/annotations/queues/create-queue' },
              { title: 'List Queues', href: '/docs/api/annotations/queues/list-queues' },
              { title: 'Get Queue', href: '/docs/api/annotations/queues/get-queue' },
              { title: 'Update Queue', href: '/docs/api/annotations/queues/update-queue' },
              { title: 'Delete Queue', href: '/docs/api/annotations/queues/delete-queue' },
              { title: 'Hard-Delete Annotation Queue', href: '/docs/api/annotations/queues/hard-delete-queue' },
              { title: 'Restore Annotation Queue', href: '/docs/api/annotations/queues/restore-queue' },
              { title: 'Update Status', href: '/docs/api/annotations/queues/update-status' },
              { title: 'Get Progress', href: '/docs/api/annotations/queues/get-progress' },
              { title: 'Get Analytics', href: '/docs/api/annotations/queues/get-analytics' },
              { title: 'Get Agreement', href: '/docs/api/annotations/queues/get-agreement' },
              { title: 'Export', href: '/docs/api/annotations/queues/export' },
              { title: 'Export to Dataset', href: '/docs/api/annotations/queues/export-to-dataset' },
              { title: 'Add Label to Queue', href: '/docs/api/annotations/queues/add-label' },
              { title: 'Remove Label', href: '/docs/api/annotations/queues/remove-label' },
              { title: 'Get or Create Default', href: '/docs/api/annotations/queues/get-or-create-default' },
              { title: 'Find Queues for Source', href: '/docs/api/annotations/queues/find-queues-for-source' },
              { title: 'Annotation Queue Automation Rules', href: '/docs/api/annotations/queues/automation-rules' },
            ]
          },
          {
            title: 'Queue Items',
            items: [
              { title: 'List Items', href: '/docs/api/annotations/items/list-items' },
              { title: 'Add Items', href: '/docs/api/annotations/items/add-items' },
              { title: 'Bulk Remove Items', href: '/docs/api/annotations/items/bulk-remove-items' },
              { title: 'Get Annotate Detail', href: '/docs/api/annotations/items/get-annotate-detail' },
              { title: 'Get Next Item', href: '/docs/api/annotations/items/get-next-item' },
              { title: 'Submit Annotations', href: '/docs/api/annotations/items/submit-annotations' },
              { title: 'Complete Item', href: '/docs/api/annotations/items/complete-item' },
              { title: 'Skip Item', href: '/docs/api/annotations/items/skip-item' },
              { title: 'Get Item Annotations', href: '/docs/api/annotations/items/get-item-annotations' },
              { title: 'Assign Items', href: '/docs/api/annotations/items/assign-items' },
              { title: 'Release Item', href: '/docs/api/annotations/items/release-item' },
              { title: 'Review Queue Item', href: '/docs/api/annotations/items/review-item' },
              { title: 'Bulk Review Queue Items', href: '/docs/api/annotations/items/bulk-review' },
            ]
          },
          {
            title: 'Bulk Annotation',
            items: [
              { title: 'Bulk Annotate Spans', href: '/docs/api/annotations/bulk/bulk-annotate-spans' },
            ]
          },
        ]
      },
    ]
  },
]);

// Top nav tabs (derived from tabNavigation)
export const topNav = tabNavigation.map(tab => ({
  title: tab.tab,
  href: tab.href,
  icon: tab.icon,
}));

// Helper function to get navigation for a specific tab based on current path
export function getActiveTab(currentPath: string): NavTab | undefined {
  // Check specific tabs first (integrations, cookbook, sdk, cli, api)
  for (const tab of tabNavigation) {
    if (tab.href !== '/docs' && (currentPath === tab.href || currentPath.startsWith(tab.href + '/'))) {
      return tab;
    }
  }
  // Default to Documentation tab for /docs paths
  if (currentPath.startsWith('/docs') || currentPath === '/') {
    return tabNavigation[0];
  }
  return tabNavigation[0];
}

// Recursively check if any item in a tree matches the current path
function matchesPath(items: NavItem[], normalizedPath: string): boolean {
  for (const item of items) {
    if (item.href) {
      const h = item.href.replace(/\/$/, '') || '/';
      if (h === normalizedPath) return true;
      if (h !== '/' && h !== '/docs' && normalizedPath.startsWith(h + '/')) return true;
    }
    if (item.items && matchesPath(item.items, normalizedPath)) return true;
  }
  return false;
}

// Walk nav items and return the first href found that starts with `prefix + '/'`.
// Used to make breadcrumb segments clickable when no page exists at the
// intermediate URL (e.g., `/docs/quickstart` has no page but child pages exist
// under `/docs/quickstart/*`).
function findFirstHrefUnder(items: NavItem[], prefix: string): string | undefined {
  for (const item of items) {
    if (item.href && item.href !== prefix && item.href.startsWith(prefix + '/')) {
      return item.href;
    }
    if (item.items) {
      const found = findFirstHrefUnder(item.items, prefix);
      if (found) return found;
    }
  }
  return undefined;
}

export function getFirstChildHrefForPath(partialPath: string): string | undefined {
  const prefix = partialPath.replace(/\/$/, '');
  for (const tab of tabNavigation) {
    for (const group of tab.groups) {
      const found = findFirstHrefUnder(group.items, prefix);
      if (found) return found;
    }
  }
  return undefined;
}

// Find the active group within the Docs tab based on current path
export function getActiveGroup(currentPath: string): NavGroup | undefined {
  const docsTab = tabNavigation[0]; // Docs tab
  const normalizedPath = currentPath.replace(/\/$/, '') || '/';

  for (const group of docsTab.groups) {
    if (matchesPath(group.items, normalizedPath)) return group;
  }

  // Default to first group (Get Started)
  return docsTab.groups[0];
}

// Backwards compatibility exports
export const navigation = tabNavigation[0].groups.map(g => ({
  title: g.group,
  icon: g.icon,
  items: g.items.map(i => ({
    title: i.title,
    href: i.href,
    badge: i.badge,
  })),
}));

export const builtinEvals = tabNavigation[0].groups
  .find(g => g.group === 'Evaluation')?.items
  ?.find(i => i.title === 'Built-in Evals')?.items || [];

export const integrations = tabNavigation[1].groups[0].items;

export const cookbooks = tabNavigation[2].groups.flatMap(g => g.items);

// ════════════════════════════════════════════════════════════════════════════
// Unified lifecycle navigation
// ════════════════════════════════════════════════════════════════════════════
//
// The site is organised like docs.langchain.com: a top-level product menu
// ordered by the agent lifecycle (Home, Build, Test, Deploy, Monitor) plus a
// "Products and setup" section. Every menu item has an icon, a one-line
// description and its tabs; every tab has its sidebar groups.
//
// `tabNavigation` above stays the registry of Future AGI platform pages (its
// hrefs are what `npm run audit-links` reads). The menu below only REFERENCES
// its groups, so no platform URL changes. Omega's sections come from the
// generated module `./omega-navigation.ts` (written by `npm run sync:omega`);
// it is loaded optionally so the site still builds before the first sync.
//
// Every platform page in `tabNavigation` must land in exactly one tab. Pages
// that no menu entry places are collected into a "More" tab under Platform
// setup (and reported at build time), so a new page can never vanish.

/** The contract shape of `src/lib/omega-navigation.ts` (generated). */
export interface OmegaSection {
  section: string;
  lifecycle: 'build' | 'deploy' | 'monitor' | 'products';
  tab: string;
  href: string;
  groups: { group: string; items: { title: string; href: string; items?: { title: string; href: string }[] }[] }[];
}

export type Lifecycle = 'home' | 'build' | 'test' | 'deploy' | 'monitor' | 'products';

export interface MenuTab {
  tab: string;
  /** Landing page of the tab: its first linked page. */
  href: string;
  groups: NavGroup[];
  source: 'platform' | 'omega';
}

export interface MenuItem {
  /** URL-safe id, e.g. `test` or `platform-setup`. */
  id: string;
  item: string;
  /** A shorter name for the header button on a phone, when `item` is long ("Terminal agent"). */
  short?: string;
  icon: string;
  description: string;
  lifecycle: Lifecycle;
  /** Where the menu entry goes: the first tab's landing page. */
  href: string;
  tag?: string;
  tabs: MenuTab[];
}

export interface MenuSection {
  product: string;
  items: MenuItem[];
}

export interface ActiveNav {
  section: MenuSection;
  item: MenuItem;
  tab: MenuTab;
}

/**
 * The open-source repositories behind the site. The header's GitHub link and
 * star count follow the page: Omega's repository on Omega pages, the platform's
 * everywhere else (home included). Counts are never added together.
 */
export const GITHUB_REPOS = {
  omega: { slug: 'future-agi/omega', name: 'Omega' },
  platform: { slug: 'future-agi/future-agi', name: 'Future AGI' },
} as const;

export function githubRepoFor(active: ActiveNav): (typeof GITHUB_REPOS)[keyof typeof GITHUB_REPOS] {
  return active.tab.source === 'omega' ? GITHUB_REPOS.omega : GITHUB_REPOS.platform;
}

// ── Omega (generated, optional) ─────────────────────────────────────────────

const omegaModules = import.meta.glob<{ omegaNavigation?: OmegaSection[]; omegaSource?: { repo: string; commit: string } }>('./omega-navigation.ts', { eager: true });

/** Omega's docs sections, or `[]` until `src/lib/omega-navigation.ts` exists. */
export const omegaSections: OmegaSection[] = Object.values(omegaModules)[0]?.omegaNavigation ?? [];

/** The Omega repository and commit the generated pages came from (undefined before the first sync). */
export const omegaSource: { repo: string; commit: string } | undefined = Object.values(omegaModules)[0]?.omegaSource;

/** `/docs/omega/index`, `/docs/omega/x.html` and `/docs/omega/x/` all name the same page. */
export function normalizeHref(href: string): string {
  let h = href.split('#')[0].split('?')[0];
  h = h.replace(/\.html$/, '').replace(/\/index$/, '');
  h = h.replace(/\/+$/, '');
  return h || '/';
}

function omegaGroups(section: OmegaSection): NavGroup[] {
  // A nested group renders as a collapsible folder (its label is not a link), so
  // a group page that is not also one of its children is kept as "Overview".
  const convert = (item: { title: string; href: string; items?: { title: string; href: string }[] }): NavItem => {
    if (!item.items?.length) return { title: item.title, href: dotRoute(normalizeHref(item.href)) };
    const children = item.items.map(convert);
    const own = item.href ? normalizeHref(item.href) : undefined;
    if (own && !item.items.some((c) => normalizeHref(c.href) === own)) children.unshift({ title: 'Overview', href: own });
    return { title: item.title, collapsible: true, items: children };
  };
  return section.groups
    .map((g) => ({ group: g.group, items: g.items.map(convert) }))
    .filter((g) => g.items.length > 0);
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** First linked page in a list of items, however deep. */
export function firstHref(items: NavItem[]): string | undefined {
  for (const it of items) {
    if (it.href) return it.href;
    if (it.items) {
      const h = firstHref(it.items);
      if (h) return h;
    }
  }
  return undefined;
}

function findPlatformGroup(tabName: string, groupName: string): NavGroup | undefined {
  return tabNavigation.find((t) => t.tab === tabName)?.groups.find((g) => g.group === groupName);
}

/** A whole platform group, optionally without some top-level items (moved elsewhere). */
function platformGroup(tabName: string, groupName: string, opts: { exclude?: string[]; as?: string } = {}): NavGroup | undefined {
  const g = findPlatformGroup(tabName, groupName);
  if (!g) return undefined;
  const exclude = new Set(opts.exclude ?? []);
  return { group: opts.as ?? g.group, icon: g.icon, items: g.items.filter((i) => !exclude.has(i.title)) };
}

/** The children of one top-level item of a platform group, as a group of its own. */
function platformSubtree(tabName: string, groupName: string, itemTitle: string, as?: string): NavGroup | undefined {
  const it = findPlatformGroup(tabName, groupName)?.items.find((i) => i.title === itemTitle);
  if (!it?.items?.length) return undefined;
  return { group: as ?? it.title, items: it.items };
}

function makeTab(tab: string, groups: (NavGroup | undefined)[], href?: string): MenuTab | undefined {
  const gs = groups.filter((g): g is NavGroup => !!g && g.items.length > 0);
  const landing = href ?? firstHref(gs.flatMap((g) => g.items));
  if (!landing) return undefined;
  return { tab, href: landing, groups: gs, source: 'platform' };
}

function omegaTabs(lifecycle: OmegaSection['lifecycle']): MenuTab[] {
  return omegaSections
    .filter((s) => s.lifecycle === lifecycle)
    .map((s): MenuTab | undefined => {
      const groups = omegaGroups(s);
      const href = s.href ? normalizeHref(s.href) : firstHref(groups.flatMap((g) => g.items));
      return href ? { tab: s.tab, href, groups, source: 'omega' } : undefined;
    })
    .filter((t): t is MenuTab => !!t);
}

function makeItem(item: Omit<MenuItem, 'href' | 'tabs'> & { tabs: (MenuTab | undefined)[]; href?: string }): MenuItem | undefined {
  const tabs = item.tabs.filter((t): t is MenuTab => !!t);
  if (!tabs.length) return undefined;
  return { ...item, tabs, href: item.href ?? tabs[0].href };
}

// ── The menu ────────────────────────────────────────────────────────────────

const omegaProductItems: (MenuItem | undefined)[] = omegaSections
  .filter((s) => s.lifecycle === 'products')
  .map((s) => {
    const isChat = /chat|terminal/i.test(`${s.section} ${s.tab}`);
    const name = /omega/i.test(s.section) ? s.section : `Omega ${s.section.charAt(0).toLowerCase()}${s.section.slice(1)}`;
    const groups = omegaGroups(s);
    const href = s.href ? normalizeHref(s.href) : firstHref(groups.flatMap((g) => g.items));
    return makeItem({
      id: `omega-${s.section.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
      item: isChat && !/terminal/i.test(name) ? `${name} (terminal agent)` : name,
      ...(isChat ? { short: 'Terminal agent' } : {}),
      icon: isChat ? 'terminal' : 'box',
      description: isChat ? 'Code with an agent in your terminal' : `Omega ${s.tab}`,
      lifecycle: 'products',
      tabs: href ? [{ tab: s.tab, href, groups, source: 'omega' }] : [],
    });
  });

const lifecycleItems: (MenuItem | undefined)[] = [
  makeItem({
    id: 'home',
    item: 'Home',
    icon: 'home',
    description: 'Get started with Future AGI',
    lifecycle: 'home',
    href: '/',
    tabs: [
      { tab: 'Overview', href: '/', groups: [], source: 'platform' },
      makeTab('Get started', [platformGroup('Docs', 'Get Started', { exclude: ['Self-Hosting'] })]),
    ],
  }),
  makeItem({
    id: 'build',
    item: 'Build',
    icon: 'hammer',
    // Build is Omega alone, as LangChain's Build is its open-source frameworks:
    // one product per tab row, so no tab needs a label saying whose it is.
    // Future AGI's no-code builders are items under Products and setup.
    description: 'Build agents that work together with open-source Omega',
    lifecycle: 'build',
    tag: 'Open source',
    tabs: omegaTabs('build'),
  }),
  makeItem({
    id: 'test',
    item: 'Test',
    icon: 'flask',
    description: 'Evaluate, simulate, review and improve agents',
    lifecycle: 'test',
    // What you test with (datasets, and the knowledge bases that ground
    // synthetic data and simulations), how you score and simulate, the human
    // review loop, then automatic improvement.
    tabs: [
      makeTab('Evaluation', [platformGroup('Docs', 'Evaluation')]),
      makeTab('Datasets', [platformGroup('Docs', 'Dataset'), platformGroup('Docs', 'Knowledge Base'), platformGroup('Docs', 'Prompt optimization')]),
      makeTab('Environments', [platformGroup('Docs', 'Environments')]),
      makeTab('Simulation', [platformGroup('Docs', 'Simulation')]),
      makeTab('Annotations', [platformGroup('Docs', 'Annotations')]),
      makeTab('Epoch', [platformGroup('Docs', 'Epoch')]),
    ],
  }),
  makeItem({
    id: 'deploy',
    item: 'Deploy',
    icon: 'rocket',
    // The description covers the item's tabs in order: shipping agents (the deploy
    // guides), routing and guarding their traffic (Agent Command Center, Protect)
    // and serving versioned prompts. Prompts sits here as LangChain files its
    // Prompt Hub under Deploy: versions and labels decide which prompt is live.
    description: 'Ship agents, route and guard traffic, and serve versioned prompts and skills',
    lifecycle: 'deploy',
    tabs: [
      ...omegaTabs('deploy'),
      // Agent Command Center is Future AGI's LLM gateway (providers, routing,
      // guardrails, caching, cost): it lives under Deploy, not Monitor.
      makeTab('AI Gateway', [platformGroup('Docs', 'AI Gateway')]),
      makeTab('Protect', [platformGroup('Docs', 'Protect')]),
      makeTab('Prompts', [platformGroup('Docs', 'Prompt')]),
      // Skills are versioned instructions and files agents fetch by label, served like prompts.
      makeTab('Skills', [platformGroup('Docs', 'Skills')]),
    ],
  }),
  makeItem({
    id: 'monitor',
    item: 'Monitor',
    icon: 'chart',
    description: 'Trace, debug and alert on agents in production',
    lifecycle: 'monitor',
    tabs: [
      makeTab('Observability', [platformGroup('Docs', 'Observability')]),
      makeTab('Error Feed', [platformGroup('Docs', 'Error Feed')]),
      ...omegaTabs('monitor'),
    ],
  }),
];

const productItems: (MenuItem | undefined)[] = [
  makeItem({
    id: 'platform-setup',
    item: 'Platform setup',
    icon: 'server',
    description: 'Self-host, administer and bill Future AGI',
    lifecycle: 'products',
    tabs: [
      makeTab('Self-hosting', [platformSubtree('Docs', 'Get Started', 'Self-Hosting', 'Self-hosting')]),
      makeTab('Admin & settings', [platformGroup('Docs', 'RBAC', { exclude: ['Billing'], as: 'Admin & settings' })]),
      makeTab('Billing', [platformSubtree('Docs', 'RBAC', 'Billing')]),
    ],
  }),
  // Future AGI's no-code agent builder, as LangChain lists "No-code agents" here.
  makeItem({
    id: 'agent-playground',
    item: 'Agent Playground',
    short: 'Playground',
    icon: 'workflow',
    description: 'Build agents visually, without code',
    lifecycle: 'products',
    tabs: [makeTab('Agent Playground', [platformGroup('Docs', 'Agent Playground')])],
  }),
  // Omega's hosted products in Future AGI: Console, Studio, Deployments,
  // Sandboxes and the Hub (the app's "Agent infrastructure" group).
  makeItem({
    id: 'agent-infrastructure',
    item: 'Agent infrastructure',
    short: 'Agent infra',
    icon: 'blocks',
    description: 'Omega Console, Studio, Deployments, Sandboxes and the Hub',
    lifecycle: 'products',
    tabs: [makeTab('Agent infrastructure', [platformGroup('Docs', 'Agent Infrastructure')])],
  }),
  makeItem({
    id: 'falcon-ai',
    item: 'Falcon AI',
    icon: 'sparkles',
    description: 'The AI assistant inside Future AGI',
    lifecycle: 'products',
    tabs: [makeTab('Falcon AI', [platformGroup('Docs', 'Falcon AI')])],
  }),
  ...omegaProductItems,
  makeItem({
    id: 'integrations',
    item: 'Integrations',
    icon: 'plug',
    // Build > Integrations holds Omega's providers, tools and memory backends;
    // this item is the platform side (traceAI instrumentation).
    description: 'Trace frameworks and model SDKs into Future AGI (traceAI)',
    lifecycle: 'products',
    tabs: [makeTab('Integrations', [platformGroup('Integrations', 'Integrations')])],
  }),
  makeItem({
    id: 'sdk-api',
    item: 'SDKs and API',
    icon: 'code',
    description: 'Python and TypeScript SDKs, CLI, and REST API reference',
    lifecycle: 'products',
    tabs: [
      makeTab('SDK reference', tabNavigation.find((t) => t.tab === 'SDK')?.groups ?? []),
      makeTab('CLI', [platformGroup('CLI', 'CLI')]),
      makeTab('API reference', [platformGroup('API', 'API Reference')]),
    ],
  }),
  makeItem({
    id: 'cookbooks',
    item: 'Cookbooks',
    icon: 'book',
    description: 'End-to-end recipes and walkthroughs',
    lifecycle: 'products',
    tabs: [
      makeTab('Quickstarts', [platformGroup('Cookbooks', 'Get Started', { as: 'Quickstarts' })]),
      makeTab('Use cases', [platformGroup('Cookbooks', 'Use Cases')]),
      makeTab('Platform', [platformGroup('Cookbooks', 'Platform')]),
      makeTab('Environments', [platformGroup('Cookbooks', 'Environments')]),
      makeTab('Case studies', [platformGroup('Cookbooks', 'Case Studies')]),
    ],
  }),
];

// ── Coverage: every platform page must land in exactly one tab ──────────────

function collectHrefs(items: NavItem[], out: string[]) {
  for (const it of items) {
    if (it.href) out.push(normalizeHref(it.href));
    if (it.items) collectHrefs(it.items, out);
  }
}

const placedHrefs = new Set<string>();
for (const item of [...lifecycleItems, ...productItems]) {
  for (const t of item?.tabs ?? []) {
    placedHrefs.add(normalizeHref(t.href));
    const hs: string[] = [];
    for (const g of t.groups) collectHrefs(g.items, hs);
    hs.forEach((h) => placedHrefs.add(h));
  }
}

const unplacedGroups: NavGroup[] = [];
for (const t of tabNavigation) {
  for (const g of t.groups) {
    const hs: string[] = [];
    collectHrefs(g.items, hs);
    const missing = hs.filter((h) => !placedHrefs.has(h));
    if (!missing.length) continue;
    // Keep the missing pages in their original group structure.
    const prune = (items: NavItem[]): NavItem[] =>
      items
        .map((i) => (i.items ? { ...i, items: prune(i.items) } : i))
        .filter((i) => (i.items ? i.items.length > 0 : !!i.href && !placedHrefs.has(normalizeHref(i.href))));
    unplacedGroups.push({ group: `${t.tab}: ${g.group}`, items: prune(g.items) });
  }
}
if (unplacedGroups.length) {
  console.warn(
    `[navigation] ${unplacedGroups.length} platform group(s) have pages no lifecycle tab places; showing them under Platform setup > More: ${unplacedGroups.map((g) => g.group).join(', ')}`,
  );
  const setup = productItems.find((i) => i?.id === 'platform-setup');
  const more = makeTab('More', unplacedGroups);
  if (setup && more) setup.tabs.push(more);
}

/** The product menu: the lifecycle first, then products and setup. */
export const lifecycleMenu: MenuSection[] = [
  { product: 'Agent development lifecycle', items: lifecycleItems.filter((i): i is MenuItem => !!i) },
  { product: 'Products and setup', items: productItems.filter((i): i is MenuItem => !!i) },
];

/** Every menu item, in menu order. */
export const menuItems: MenuItem[] = lifecycleMenu.flatMap((s) => s.items);

// ── Where a page sits: eyebrow and structured-data breadcrumbs ──────────────

/** A page's sidebar group in `tab`, and the folders above it (outermost first). */
export function pagePlacement(tab: MenuTab, href: string): { group: string; folders: string[] } | undefined {
  const target = normalizeHref(href);
  const walk = (items: NavItem[], folders: string[]): string[] | undefined => {
    for (const it of items) {
      if (it.href && normalizeHref(it.href) === target) return folders;
      if (it.items) {
        const hit = walk(it.items, [...folders, it.title]);
        if (hit) return hit;
      }
    }
    return undefined;
  };
  for (const g of tab.groups) {
    const folders = walk(g.items, []);
    if (folders) return { group: g.group, folders };
  }
  return undefined;
}

export interface Crumb {
  name: string;
  /** Absent for a sidebar group, which is a heading, not a page. */
  href?: string;
}

/**
 * The page's place in the site, from the navigation (never from URL segments,
 * which often are not pages):
 * - `eyebrow`: menu item, tab (when it differs), then the sidebar section the
 *   page sits in: its group when the tab has several, else its top folder
 *   (left out when it repeats the tab or item name). Shown above the title.
 * - `trail`: the BreadcrumbList for JSON-LD: the docs home, menu item, tab and
 *   the page, each a real page, without repeats.
 */
export function pageTrail(currentPath: string, title: string, active: ActiveNav = getActiveNav(currentPath)): { eyebrow: Crumb[]; trail: Required<Crumb>[] } {
  const { item, tab } = active;
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const eyebrow: Crumb[] = [{ name: item.item, href: item.href }];
  if (!same(tab.tab, item.item)) eyebrow.push({ name: tab.tab, href: tab.href });
  const where = pagePlacement(tab, currentPath);
  if (where) {
    const section = tab.groups.length > 1 ? where.group : where.folders[0];
    if (section && !same(section, tab.tab) && !same(section, item.item)) eyebrow.push({ name: section });
  }

  const page = dotRoute(normalizeHref(currentPath));
  const trail: Required<Crumb>[] = [];
  for (const c of [{ name: 'Future AGI Docs', href: '/' }, ...eyebrow, { name: title, href: page }]) {
    if (!c.href || isHiddenRoute(c.href)) continue;
    const h = dotRoute(normalizeHref(c.href));
    if (h === page && c.name !== title) continue; // the item or tab landing is this page
    if (trail.some((t) => t.href === h)) continue;
    trail.push({ name: c.name, href: h });
  }
  return { eyebrow, trail };
}

// ── Active item / tab from the URL ──────────────────────────────────────────

interface Placement { section: number; item: number; tab: number }
const hrefIndex = new Map<string, Placement>();
lifecycleMenu.forEach((section, si) =>
  section.items.forEach((item, ii) =>
    item.tabs.forEach((tab, ti) => {
      const hs: string[] = [];
      for (const g of tab.groups) collectHrefs(g.items, hs);
      // The first registration wins, so a page shared by two tabs stays with the first.
      for (const h of hs) if (!hrefIndex.has(h)) hrefIndex.set(h, { section: si, item: ii, tab: ti });
      const landing = normalizeHref(tab.href);
      if (!hrefIndex.has(landing)) hrefIndex.set(landing, { section: si, item: ii, tab: ti });
    }),
  ),
);

function placementToActive(p: Placement): ActiveNav {
  const section = lifecycleMenu[p.section];
  const item = section.items[p.item];
  return { section, item, tab: item.tabs[p.tab] };
}

/** Does the menu list this page (exactly, after normalizing)? */
export function isKnownHref(href: string): boolean {
  return hrefIndex.has(normalizeHref(href));
}

/**
 * Old sections kept for links and redirects (see scripts/tools/nav-hidden.json)
 * whose pages have no listed ancestor: they show the menu item and tab of the
 * page that replaced them instead of falling back to Home.
 */
const SUPERSEDED_SECTIONS: [prefix: string, replacement: string][] = [
  // The tracing concept pages were replaced by the Observe concept pages.
  ['/docs/tracing', '/docs/observe/concepts/traces'],
];

/**
 * The menu item and tab a URL belongs to: the exact page if the menu lists it,
 * otherwise its nearest listed ancestor path (so unlisted pages such as
 * `/docs/observe/features/alerts` stay in their product). `/` and `/docs` never
 * match as ancestors. Anything else falls back to Home.
 */
export function getActiveNav(currentPath: string): ActiveNav {
  const path = normalizeHref(currentPath);
  const exact = hrefIndex.get(path);
  if (exact && path !== '/') return placementToActive(exact);
  let p = path;
  while (p.lastIndexOf('/') > 0) {
    p = p.slice(0, p.lastIndexOf('/'));
    if (p === '/docs') break;
    const hit = hrefIndex.get(p);
    if (hit) return placementToActive(hit);
  }
  // Superseded sections with no listed ancestor take their replacement's place.
  for (const [prefix, target] of SUPERSEDED_SECTIONS) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      const hit = hrefIndex.get(normalizeHref(target));
      if (hit) return placementToActive(hit);
    }
  }
  const home = lifecycleMenu[0].items.find((i) => i.id === 'home') ?? menuItems[0];
  const homeSection = lifecycleMenu.find((s) => s.items.includes(home)) ?? lifecycleMenu[0];
  // Unlisted /docs pages sit with the platform's Get started; anything else (the
  // landing, the 404 page) shows the Home overview.
  const tab = path.startsWith('/docs') ? home.tabs.find((t) => t.tab === 'Get started') ?? home.tabs[0] : home.tabs[0];
  return { section: homeSection, item: home, tab };
}

/** Flat, de-duplicated page list of a tab, in sidebar order (for prev/next). */
export function tabPages(tab: MenuTab): { title: string; href: string; group: string }[] {
  const out: { title: string; href: string; group: string }[] = [];
  const seen = new Set<string>();
  const walk = (items: NavItem[], group: string) => {
    for (const it of items) {
      if (it.href) {
        const h = normalizeHref(it.href);
        if (!seen.has(h)) {
          seen.add(h);
          out.push({ title: it.title, href: it.href, group });
        }
      }
      if (it.items) walk(it.items, group);
    }
  };
  for (const g of tab.groups) walk(g.items, g.group);
  return out;
}

/** Every page the menu lists, with where it sits (search, llms.txt). */
export function allMenuPages(): { title: string; href: string; group: string; tab: string; item: string; lifecycle: Lifecycle; source: 'platform' | 'omega' }[] {
  const out: { title: string; href: string; group: string; tab: string; item: string; lifecycle: Lifecycle; source: 'platform' | 'omega' }[] = [];
  const seen = new Set<string>();
  for (const item of menuItems) {
    for (const tab of item.tabs) {
      for (const page of tabPages(tab)) {
        const h = normalizeHref(page.href);
        if (seen.has(h)) continue;
        seen.add(h);
        out.push({ ...page, tab: tab.tab, item: item.item, lifecycle: item.lifecycle, source: tab.source });
      }
    }
  }
  return out;
}
