/**
 * Navigation Structure
 * Based on Future AGI documentation structure
 * Migrated from Mintlify docs.json
 *
 * Tab-based navigation: Each tab has its own sidebar groups
 */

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
export const tabNavigation: NavTab[] = [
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
          { title: 'Account setup & onboarding', href: '/docs/get-started/account-and-onboarding' },
          {
            title: 'Bring your data in',
            items: [
              { title: 'Send your first trace', href: '/docs/get-started/send-your-first-trace' },
              { title: 'Set up observability', href: '/docs/quickstart/setup-observability' },
              { title: 'Route your first LLM request', href: '/docs/get-started/route-your-first-llm-request' },
              { title: 'Run your first environment', href: '/docs/get-started/run-your-first-environment' },
              { title: 'Connect no-code agents', href: '/docs/get-started/connect-no-code-agents' },
              { title: 'Create your first prompt', href: '/docs/get-started/create-your-first-prompt' },
            ]
          },
          {
            title: 'Migrate',
            items: [
              { title: 'Migrate from Langfuse', href: '/docs/get-started/migrate/langfuse' },
              { title: 'Migrate from LangSmith', badge: 'Coming soon' },
              { title: 'Migrate from Arize', badge: 'Coming soon' },
            ]
          },
          {
            title: 'Self-Hosting',
            items: [
              { title: 'Overview', href: '/docs/self-hosting' },
              { title: 'Requirements', href: '/docs/self-hosting/requirements' },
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
                  { title: 'Configure an If/Else node', href: '/docs/agent-playground/guides/build-workflow/configure-an-if-else-node' },
                  { title: 'Configure a Code Execution node', href: '/docs/agent-playground/guides/build-workflow/configure-a-code-execution-node' },
                  { title: 'Configure an Evaluation node', href: '/docs/agent-playground/guides/build-workflow/configure-an-evaluation-node' },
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
        group: 'Agent Command Center',
        icon: 'server',
        items: [
          { title: 'Agent Command Center', href: '/docs/command-center' },
          { title: 'Quickstart', href: '/docs/command-center/quickstart' },
          {
            title: 'Concepts',
            items: [
              { title: 'How it works', href: '/docs/command-center/concepts/core' },
              { title: 'Virtual keys & access control', href: '/docs/command-center/concepts/virtual-keys' },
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
                  { title: 'Self-hosted models', href: '/docs/command-center/features/self-hosted-models' },
                  { title: 'Decision models', href: '/docs/command-center/features/decision-models' },
                  { title: 'Google Vertex AI', href: '/docs/command-center/features/vertex-ai' },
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
                      { title: 'One Line', href: '/docs/evaluation/builtin/contain-evals' },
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
                      { title: 'Levenshtein Similarity', href: '/docs/evaluation/builtin/lavenshtein-similarity' },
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
              { title: 'Explore sessions & users', href: '/docs/observe/features/session' },
              { title: 'User dashboard', href: '/docs/observe/features/users' },
              { title: 'Dashboards', href: '/docs/observe/features/dashboard' },
              { title: 'Query a project with MCP SQL', href: '/docs/observe/guides/query-project-sql-with-mcp' },
              { title: 'Buffer bursty trace traffic', href: '/docs/observe/guides/buffer-bursty-traces' },
              { title: 'Fan out traces alongside Jaeger', href: '/docs/observe/guides/otel-collector-jaeger-fanout' },
              { title: 'Setup alerts', href: '/docs/observe/guides/setup-alerts' },
              { title: 'Setup evals', href: '/docs/observe/guides/setup-evals' },
              { title: 'Sample whole contacts', href: '/docs/observe/guides/sample-eval-tasks' },
              { title: 'Share a trace or report link', href: '/docs/observe/guides/share-a-trace' },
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
        group: 'Optimization',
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
              { title: 'Label move webhooks', href: '/docs/skills/guides/label-move-webhooks' },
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
              { title: 'User Management', href: '/docs/admin-settings/user-management' },
              { title: 'Workspace Management', href: '/docs/admin-settings/workspace-management' },
              { title: 'AI Providers', href: '/docs/admin-settings/ai-providers' },
              { title: 'Integrations', href: '/docs/admin-settings/integrations' },
              { title: 'MCP Server', href: '/docs/admin-settings/mcp-server' },
              { title: 'SSO & SAML', href: '/docs/admin-settings/sso-saml' },
              { title: 'Usage & Billing', href: '/docs/admin-settings/usage-summary' },
              { title: 'License', href: '/docs/admin-settings/license' },
            ]
          },
          { title: 'Roles & Permissions', href: '/docs/roles-and-permissions' },
          {
            title: 'Billing',
            items: [
              { title: 'Overview', href: '/docs/billing' },
              { title: 'What you are billed for', href: '/docs/billing/concepts/what-you-are-billed-for' },
              { title: 'Pricing', href: '/docs/billing/reference/pricing' },
              { title: 'Manage your plan', href: '/docs/billing/guides/manage-your-plan' },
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
              { title: 'Ready environments', href: '/docs/environments/concepts/ready-environments' },
              { title: 'Agents & versions', href: '/docs/environments/concepts/agents-and-versions' },
              { title: 'Contracts', href: '/docs/environments/concepts/contracts' },
              { title: 'Scenarios & Trials', href: '/docs/environments/concepts/scenarios-and-trials' },
              { title: 'Chat orchestration', href: '/docs/environments/concepts/chat-orchestration' },
              { title: 'Multi-agent apps', href: '/docs/environments/concepts/multi-agent-apps' },
              { title: 'Actors', href: '/docs/environments/concepts/actors' },
              { title: 'Personas', href: '/docs/environments/concepts/personas' },
              { title: 'Epoch', href: '/docs/environments/concepts/epoch' },
              { title: 'Understanding RL training', href: '/docs/environments/concepts/understanding-rl-training' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Connect your agent', href: '/docs/environments/guides/connect-your-agent' },
              { title: 'Build an environment', href: '/docs/environments/guides/build-an-environment' },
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
              { title: 'Train with RL', href: '/docs/environments/guides/train-with-rl' },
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
              { title: 'Sandbox network access', href: '/docs/environments/reference/sandbox-network-access' },
              { title: 'Agents API', href: '/docs/environments/reference/agents-api' },
              { title: 'Environments API', href: '/docs/environments/reference/environments-api' },
              { title: 'Scenarios API', href: '/docs/environments/reference/scenarios-api' },
              { title: 'Evidence imports API', href: '/docs/environments/reference/evidence-imports-api' },
              { title: 'Public benchmarks API', href: '/docs/environments/reference/public-benchmarks-api' },
              { title: 'Harness configuration', href: '/docs/environments/reference/harness-configuration' },
              { title: 'Call receipts and voice metrics', href: '/docs/environments/reference/call-metrics' },
              { title: 'Run call scoring', href: '/docs/environments/reference/run-call-scoring' },
              { title: 'Evaluation API', href: '/docs/environments/reference/evaluation-api' },
              { title: 'RL API', href: '/docs/environments/reference/rl-api' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Environment FAQ & fixes', href: '/docs/environments/troubleshooting' },
            ]
          },
        ]
      },
      {
        group: 'Omega Swarm',
        icon: 'layers',
        items: [
          { title: 'Overview & Quickstart', href: '/docs/omega-swarm' },
          { title: '35-Tool MCP Control', href: '/docs/omega-swarm/mcp-control' },
          { title: 'Compute Mesh & 7 Inventions', href: '/docs/omega-swarm/compute-and-inventions' },
          { title: 'Dual-Arch CI Benchmarks', href: '/docs/omega-swarm/benchmarks' },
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
        icon: 'robot',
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
            title: 'Protocols, Benchmarks, RL & CUA',
            collapsible: true,
            items: [
              { title: 'Test and fix a custom HTTP chat agent', href: '/docs/cookbook/environments/http-endpoint-chat' },
              { title: 'Drive Environments and fix failures from a coding agent', href: '/docs/cookbook/environments/coding-agent-mcp-cli' },
              { title: 'Import and run a public benchmark', href: '/docs/cookbook/environments/public-benchmark-run' },
              { title: 'Train agent weights with RL using Environments', href: '/docs/cookbook/environments/rl-trainer-ors' },
              { title: 'Evaluate and iterate on a browser or computer-use agent', href: '/docs/cookbook/environments/browser-cua-agent' },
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
          { title: 'How Kestrel Logistics trained an 8B tool-calling policy with RL on Environments', href: '/docs/cookbook/case-studies/kestrel-logistics-rl-policy-training' },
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
              { title: 'Haystack RAG', href: '/docs/cookbook/haystack-rag' },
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
              { title: 'Golden Datasets from Traces', href: '/docs/cookbook/falcon-ai/eval-datasets-from-traces' },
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
          { title: 'Run and verify a manifest', href: '/docs/sdk/agent-learning-kit/cli' },
          { title: 'Run on the platform', href: '/docs/sdk/agent-learning-kit/platform-runs' },
          { title: 'LangChain and LangGraph targets', href: '/docs/sdk/agent-learning-kit/framework-adapters' },
          { title: 'RL trainer SDK', href: '/docs/sdk/agent-learning-kit/rl-trainer-sdk' },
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
            ]
          },
        ]
      },
      {
        group: 'Simulation',
        icon: 'play',
        items: [
          { title: 'Change and re-test an environment', href: '/docs/sdk/simulate/change-and-re-test-an-environment' },
        ]
      },
      {
        group: 'Datasets',
        icon: 'table',
        items: [
          { title: 'Overview', href: '/docs/sdk/datasets' },
        ]
      },
      {
        group: 'Prompt Optimization',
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
            title: 'Simulate',
            items: [
              { title: 'Simulate quickstart', href: '/docs/cli/simulate-quickstart' },
              { title: 'Agents', href: '/docs/cli/agents' },
              { title: 'Environments', href: '/docs/cli/environments' },
              { title: 'Scenarios, suites and personas', href: '/docs/cli/scenarios-suites-and-personas' },
              { title: 'Runs', href: '/docs/cli/runs' },
              { title: 'RL', href: '/docs/cli/rl' },
              { title: 'Epoch', href: '/docs/cli/epoch' },
              { title: 'Actors and evaluations', href: '/docs/cli/actors-and-evaluations' },
            ]
          },
          {
            title: 'Automate',
            items: [
              { title: 'Coding agents', href: '/docs/cli/coding-agents' },
              { title: 'Skills', href: '/docs/cli/skills' },
              { title: 'Settings as code', href: '/docs/cli/settings-as-code' },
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
              { title: 'Tracing config file', href: '/docs/cli/config-file' },
              { title: 'Call any endpoint', href: '/docs/cli/api' },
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
          {
            title: 'Health',
            items: [
              { title: 'Health Check', href: '/docs/api/health/healthcheck' },
            ]
          },
          {
            title: 'Audit Logs',
            items: [
              { title: 'List Audit Log Events', href: '/docs/api/audit-logs/listauditlogs' },
            ]
          },
          {
            title: 'Observability',
            items: [
              { title: 'OTLP Trace Ingestion', href: '/docs/api/observability/otlp-ingestion' },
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
            ]
          },
          {
            title: 'Harness Environments',
            items: [
              { title: 'Upload Environment Bundle', href: '/docs/api/harness-environments/upload-bundle' },
              { title: 'Compare Environment Secrets', href: '/docs/api/harness-environments/compare-secrets' },
            ]
          },
          {
            title: 'Run Tests',
            items: [
              { title: 'List Test Runs', href: '/docs/api/run-tests/listruntests' },
              { title: 'Create Run Test', href: '/docs/api/run-tests/createruntest' },
              { title: 'Get Test Run Details', href: '/docs/api/run-tests/getruntestdetails' },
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
              { title: 'Rerun Calls', href: '/docs/api/test-executions/reruncalls' },
              { title: 'Get Call Details', href: '/docs/api/test-executions/getcallexecutiondetails' },
            ]
          },
          {
            title: 'Datasets',
            items: [
              { title: 'List Datasets', href: '/docs/api/datasets/list-datasets' },
              { title: 'Get Dataset Table', href: '/docs/api/datasets/get-dataset-table' },
              { title: 'List Dataset Versions', href: '/docs/api/datasets/list-dataset-versions' },
              { title: 'Get Dataset Version', href: '/docs/api/datasets/get-dataset-version' },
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
            title: 'Annotation Scores',
            items: [
              { title: 'Create Score', href: '/docs/api/annotations/scores/create-score' },
              { title: 'Bulk Create Scores', href: '/docs/api/annotations/scores/bulk-create-scores' },
              { title: 'Get Scores for Source', href: '/docs/api/annotations/scores/get-scores-for-source' },
              { title: 'List Scores', href: '/docs/api/annotations/scores/list-scores' },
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
];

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
