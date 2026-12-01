/**
 * Navigation Structure
 * Based on Future AGI documentation structure
 * Migrated from Mintlify docs.json
 *
 * Tab-based navigation: Each tab has its own sidebar groups
 */

import { filterNavigation, isHiddenRoute } from './hidden-routes.mjs';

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
          {
            title: 'Bring your data in',
            items: [
              { title: 'Send your first trace', href: '/docs/get-started/send-your-first-trace' },
              { title: 'Route your first LLM request', href: '/docs/get-started/route-your-first-llm-request' },
              { title: 'Connect no code agents', href: '/docs/get-started/connect-no-code-agents' },
              { title: 'Create your first prompt', href: '/docs/get-started/create-your-first-prompt' },
            ]
          },
          {
            title: 'Migrate',
            items: [
              { title: 'Migrate from Langfuse', href: '/docs/get-started/migrate/langfuse' },
            ]
          },
          {
            title: 'Self-Hosting',
            items: [
              { title: 'Overview', href: '/docs/self-hosting' },
              { title: 'Requirements', href: '/docs/self-hosting/requirements' },
              { title: 'Installation', href: '/docs/self-hosting/installation' },
              { title: 'Helm (Kubernetes)', href: '/docs/self-hosting/helm' },
              { title: 'Container images', href: '/docs/self-hosting/images' },
              {
                title: 'Configuration',
                items: [
                  { title: 'First-run setup', href: '/docs/self-hosting/configuration/launch-mode' },
                  { title: 'System configuration', href: '/docs/self-hosting/configuration/system' },
                  { title: 'Environment variables', href: '/docs/self-hosting/configuration/environment' },
                  { title: 'Configuration reference', href: '/docs/self-hosting/configuration/reference' },
                  { title: 'Profiles', href: '/docs/self-hosting/configuration/profiles' },
                  { title: 'Users & sign-in', href: '/docs/self-hosting/user-management' },
                  { title: 'Telemetry', href: '/docs/self-hosting/configuration/telemetry' },
                ]
              },
              {
                title: 'Production',
                items: [
                  { title: 'Overview', href: '/docs/self-hosting/production' },
                  { title: 'Checklist', href: '/docs/self-hosting/production/checklist' },
                  { title: 'Security & TLS', href: '/docs/self-hosting/production/security-tls' },
                  { title: 'Backups & restore', href: '/docs/self-hosting/production/backups-restore' },
                  { title: 'Monitoring', href: '/docs/self-hosting/production/monitoring' },
                  { title: 'Upgrades & rollback', href: '/docs/self-hosting/production/upgrades-rollback' },
                  { title: 'Automatic updates', href: '/docs/self-hosting/automatic-updates' },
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
          { title: 'Omega Console', href: '/docs/product/console' },
          { title: 'Studio', href: '/docs/product/studio' },
          { title: 'Deployments', href: '/docs/product/deployments' },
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
        group: 'Agent Command Center',
        icon: 'server',
        items: [
          { title: 'Overview', href: '/docs/command-center' },
          {
            title: 'Concepts',
            items: [
              { title: 'How it works', href: '/docs/command-center/concepts/core' },
              { title: 'Virtual keys & access control', href: '/docs/command-center/concepts/virtual-keys' },
              { title: 'Configuration', href: '/docs/command-center/concepts/configuration' },
              { title: 'Platform integration', href: '/docs/command-center/concepts/platform-integration' },
            ]
          },
          {
            title: 'Features',
            items: [
              {
                title: 'Providers',
                items: [
                  { title: 'Supported providers', href: '/docs/command-center/features/providers' },
                  { title: 'Google Vertex AI', href: '/docs/command-center/features/vertex-ai' },
                  { title: 'Decision models', href: '/docs/command-center/features/decision-models' },
                  { title: 'Self-hosted models', href: '/docs/command-center/features/self-hosted-models' },
                ]
              },
              {
                title: 'API Reference',
                items: [
                  { title: 'Endpoints overview', href: '/docs/command-center/api/endpoints' },
                  { title: 'Chat completions', href: '/docs/command-center/api/chat' },
                  { title: 'Embeddings & reranking', href: '/docs/command-center/api/embeddings' },
                  { title: 'Media endpoints', href: '/docs/command-center/api/media' },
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
                ]
              },
              {
                title: 'Performance',
                items: [
                  { title: 'Caching', href: '/docs/command-center/features/caching' },
                  { title: 'Rate limiting', href: '/docs/command-center/features/rate-limiting' },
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
              { title: 'Run a root cause analysis', href: '/docs/error-feed/guides/run-root-cause-analysis' },
              { title: 'Create a Linear issue', href: '/docs/error-feed/guides/create-linear-issue' },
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
              { title: 'Write a code eval', href: '/docs/evaluation/guides/code-evals' },
              { title: 'Build a composite evals', href: '/docs/evaluation/guides/composite-evals' },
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
                    ]
                  },
                  {
                    title: 'Conversation & agents',
                    items: [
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
                      { title: 'Audio & ASR Metrics', href: '/docs/evaluation/builtin/audio-asr-metrics' },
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
              { title: 'Skills', href: '/docs/falcon-ai/concepts/skills' },
              { title: 'MCP Connectors', href: '/docs/falcon-ai/concepts/mcp-connectors' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Chat with Falcon AI', href: '/docs/falcon-ai/guides/chat-with-falcon-ai' },
              { title: 'Manage conversations', href: '/docs/falcon-ai/guides/manage-conversations' },
              { title: 'Create a skill', href: '/docs/falcon-ai/guides/create-skill' },
              { title: 'Connect an MCP server', href: '/docs/falcon-ai/guides/connect-mcp-server' },
              { title: 'Choose connector tools', href: '/docs/falcon-ai/guides/choose-connector-tools' },
              { title: 'Use the MCP Server in your IDE', href: '/docs/falcon-ai/guides/use-the-mcp-server' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'MCP server tool reference', href: '/docs/falcon-ai/reference/mcp-tools' },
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
              { title: 'Setup alerts', href: '/docs/observe/guides/setup-alerts' },
              { title: 'Setup evals', href: '/docs/observe/guides/setup-evals' },
              { title: 'Instant eval', href: '/docs/observe/features/instant-eval' },
              { title: 'Insights', href: '/docs/observe/features/insights' },
              { title: 'Query', href: '/docs/observe/features/query' },
              { title: 'Voice Observability', href: '/docs/observe/features/voice' },
            ]
          },
          {
            title: 'Reference',
            items: [
              { title: 'Filters', href: '/docs/observe/reference/filters' },
              { title: 'Export and endpoints', href: '/docs/observe/reference/export-formats' },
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
              { title: 'Organization Settings', href: '/docs/admin-settings/organization-settings' },
              { title: 'Single Sign-On', href: '/docs/admin-settings/sso' },
              { title: 'User Management', href: '/docs/admin-settings/user-management' },
              { title: 'Workspace Management', href: '/docs/admin-settings/workspace-management' },
              { title: 'AI Providers', href: '/docs/admin-settings/ai-providers' },
              { title: 'Integrations', href: '/docs/admin-settings/integrations' },
              { title: 'Usage Summary', href: '/docs/admin-settings/usage-summary' },
              { title: 'Data Retention', href: '/docs/admin-settings/data-retention' },
              { title: 'Delete Data', href: '/docs/admin-settings/delete-data' },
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
              { title: 'Control spend', href: '/docs/billing/guides/control-spend' },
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
              { title: 'Contracts', href: '/docs/environments/concepts/contracts' },
              { title: 'Scenarios & Trials', href: '/docs/environments/concepts/scenarios-and-trials' },
              { title: 'Chat orchestration', href: '/docs/environments/concepts/chat-orchestration' },
              { title: 'Epoch', href: '/docs/environments/concepts/epoch' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Build an environment', href: '/docs/environments/guides/build-an-environment' },
              { title: 'Review the contract', href: '/docs/environments/guides/review-the-contract' },
              { title: 'Work with scenarios', href: '/docs/environments/guides/work-with-scenarios' },
              { title: 'Import evidence', href: '/docs/environments/guides/import-evidence' },
              { title: 'Add evaluations', href: '/docs/environments/guides/add-evaluations' },
              { title: 'Run a simulation', href: '/docs/environments/guides/run-a-simulation' },
              { title: 'Read run results', href: '/docs/environments/guides/read-run-results' },
              { title: 'Lock versions', href: '/docs/environments/guides/lock-versions' },
              { title: 'Debug failures', href: '/docs/environments/guides/debug-failures' },
              { title: 'Run Epoch', href: '/docs/environments/guides/run-epoch' },
              { title: 'Review an epoch', href: '/docs/environments/guides/review-an-epoch' },
            ]
          },
          {
            title: 'References',
            items: [
              { title: 'Supported agents', href: '/docs/environments/reference/supported-agents' },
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
        group: 'Simulation',
        icon: 'play',
        items: [
          { title: 'Overview', href: '/docs/simulation' },
          {
            title: 'Concepts',
            items: [
              { title: 'Understanding Simulation', href: '/docs/simulation/concepts/understanding-simulation' },
              { title: 'Agent definitions & versions', href: '/docs/simulation/concepts/agent-definitions' },
              { title: 'Scenarios', href: '/docs/simulation/concepts/scenarios' },
              { title: 'Personas', href: '/docs/simulation/concepts/personas' },
              { title: 'Runs & results', href: '/docs/simulation/concepts/runs-and-results' },
              { title: 'Replay', href: '/docs/simulation/concepts/replay' },
              { title: 'Optimization', href: '/docs/simulation/concepts/optimization' },
            ]
          },
          {
            title: 'Guides',
            items: [
              { title: 'Connect your agent', href: '/docs/simulation/guides/connect-your-agent' },
              { title: 'Simulation environments', href: '/docs/simulation/guides/environments' },
              { title: 'Create scenarios', href: '/docs/simulation/guides/create-scenarios' },
              { title: 'Create personas', href: '/docs/simulation/guides/create-personas' },
              {
                title: 'Explore scenarios',
                items: [
                  { title: 'Overview', href: '/docs/simulation/guides/explore-scenarios' },
                  { title: 'Explore scenario graph', href: '/docs/simulation/guides/explore-scenarios/scenario-graph' },
                  { title: 'Add rows', href: '/docs/simulation/guides/explore-scenarios/add-rows' },
                  { title: 'Add columns', href: '/docs/simulation/guides/explore-scenarios/add-columns' },
                ]
              },
              {
                title: 'Running simulations',
                items: [
                  { title: 'Create a simulation', href: '/docs/simulation/guides/create-simulation' },
                  { title: 'Run a voice simulation', href: '/docs/simulation/guides/run-voice-simulation' },
                  { title: 'Run a chat simulation', href: '/docs/simulation/guides/run-chat-simulation' },
                  { title: 'Simulate a prompt', href: '/docs/simulation/guides/prompt-simulation' },
                ]
              },
              {
                title: 'Evaluations in simulation',
                items: [
                  { title: 'Edit evals in a simulation', href: '/docs/simulation/guides/edit-evals' },
                  { title: 'Evaluate tool calls', href: '/docs/simulation/guides/evaluate-tool-calls' },
                ]
              },
              {
                title: 'Replay simulations',
                items: [
                  { title: 'Replay chat sessions', href: '/docs/simulation/guides/replay-chat' },
                  { title: 'Replay voice calls', href: '/docs/simulation/guides/replay-voice' },
                ]
              },
              {
                title: 'Explore results',
                items: [
                  { title: 'Overview', href: '/docs/simulation/guides/explore-results' },
                  { title: 'Calls & transcripts', href: '/docs/simulation/guides/explore-results/calls-and-transcripts' },
                  { title: 'Analytics & metrics', href: '/docs/simulation/guides/explore-results/analytics' },
                ]
              },
              { title: 'Fix My Agent', href: '/docs/simulation/guides/fix-my-agent' },
              {
                title: 'Optimize using simulate',
                items: [
                  { title: 'Running optimizations', href: '/docs/simulation/guides/running-optimizations' },
                  { title: 'Optimization runs', href: '/docs/simulation/guides/optimization-runs' },
                ]
              },
            ]
          },
          {
            title: 'References',
            items: [
              { title: 'Built-in personas', href: '/docs/simulation/reference/built-in-personas' },
              { title: 'Voice providers', href: '/docs/simulation/reference/voice-providers' },
              { title: 'Call metrics', href: '/docs/simulation/reference/call-metrics' },
              { title: 'SDK & API', href: '/docs/simulation/reference/sdk-api' },
            ]
          },
          {
            title: 'Troubleshooting',
            items: [
              { title: 'Simulation FAQ & fixes', href: '/docs/simulation/troubleshooting' },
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
        items: [
          { title: 'Overview', href: '/docs/integrations' },
          { title: 'Omega', href: '/docs/integrations/omega', badge: 'New' },
          { title: 'OpenTelemetry (OTLP)', href: '/docs/integrations/opentelemetry' },
          {
            title: 'LLM Providers',
            items: [
              { title: 'OpenAI', href: '/docs/integrations/traceai/openai' },
              { title: 'Anthropic', href: '/docs/integrations/traceai/anthropic' },
              { title: 'AWS Bedrock', href: '/docs/integrations/traceai/bedrock' },
              { title: 'Vertex AI', href: '/docs/integrations/traceai/vertexai' },
              { title: 'Google GenAI', href: '/docs/integrations/traceai/google_genai' },
              { title: 'Google ADK', href: '/docs/integrations/traceai/google_adk' },
              { title: 'Groq', href: '/docs/integrations/traceai/groq' },
              { title: 'MistralAI', href: '/docs/integrations/traceai/mistralai' },
              { title: 'Together AI', href: '/docs/integrations/traceai/togetherai' },
              { title: 'Ollama', href: '/docs/integrations/traceai/ollama' },
              { title: 'Cerebras', href: '/docs/integrations/traceai/cerebras' },
              { title: 'Cohere', href: '/docs/integrations/traceai/cohere' },
              { title: 'DeepSeek', href: '/docs/integrations/traceai/deepseek' },
              { title: 'Fireworks AI', href: '/docs/integrations/traceai/fireworks' },
              { title: 'Hugging Face', href: '/docs/integrations/traceai/huggingface' },
              { title: 'MiniMax', href: '/docs/integrations/traceai/minimax' },
              { title: 'vLLM', href: '/docs/integrations/traceai/vllm' },
              { title: 'xAI', href: '/docs/integrations/traceai/xai' },
              { title: 'Portkey', href: '/docs/integrations/traceai/portkey' },
            ]
          },
          {
            title: 'Frameworks & Agents',
            items: [
              { title: 'LangChain', href: '/docs/integrations/traceai/langchain' },
              { title: 'LangGraph', href: '/docs/integrations/traceai/langgraph' },
              { title: 'LlamaIndex', href: '/docs/integrations/traceai/llamaindex' },
              { title: 'LlamaIndex Workflows', href: '/docs/integrations/traceai/llamaindex-workflows' },
              { title: 'LiteLLM', href: '/docs/integrations/traceai/litellm' },
              { title: 'CrewAI', href: '/docs/integrations/traceai/crewai' },
              { title: 'AutoGen', href: '/docs/integrations/traceai/autogen' },
              { title: 'Haystack', href: '/docs/integrations/traceai/haystack' },
              { title: 'DSPy', href: '/docs/integrations/traceai/dspy' },
              { title: 'OpenAI Agents', href: '/docs/integrations/traceai/openai_agents' },
              { title: 'Smol Agents', href: '/docs/integrations/traceai/smol_agents' },
              { title: 'Instructor', href: '/docs/integrations/traceai/instructor' },
              { title: 'PromptFlow', href: '/docs/integrations/traceai/promptflow' },
              { title: 'Guardrails', href: '/docs/integrations/traceai/guardrails' },
              { title: 'MCP', href: '/docs/integrations/traceai/mcp' },
              { title: 'Mastra', href: '/docs/integrations/traceai/mastra' },
              { title: 'Vercel AI SDK', href: '/docs/integrations/traceai/vercel' },
              { title: 'A2A', href: '/docs/integrations/traceai/a2a' },
              { title: 'Agno', href: '/docs/integrations/traceai/agno' },
              { title: 'BeeAI', href: '/docs/integrations/traceai/beeai' },
              { title: 'Claude Agent SDK', href: '/docs/integrations/traceai/claude-agent-sdk' },
              { title: 'Pydantic AI', href: '/docs/integrations/traceai/pydantic-ai' },
              { title: 'Strands Agents', href: '/docs/integrations/traceai/strands' },
            ]
          },
          {
            title: 'Vector Databases',
            items: [
              { title: 'Chroma', href: '/docs/integrations/traceai/chromadb' },
              { title: 'LanceDB', href: '/docs/integrations/traceai/lancedb' },
              { title: 'Milvus', href: '/docs/integrations/traceai/milvus' },
              { title: 'MongoDB Atlas', href: '/docs/integrations/traceai/mongodb' },
              { title: 'pgvector', href: '/docs/integrations/traceai/pgvector' },
              { title: 'Pinecone', href: '/docs/integrations/traceai/pinecone' },
              { title: 'Qdrant', href: '/docs/integrations/traceai/qdrant' },
              { title: 'Redis', href: '/docs/integrations/traceai/redis' },
              { title: 'Weaviate', href: '/docs/integrations/traceai/weaviate' },
            ]
          },
          {
            title: 'Voice & Realtime',
            items: [
              { title: 'LiveKit', href: '/docs/integrations/traceai/livekit' },
              { title: 'Pipecat', href: '/docs/integrations/traceai/pipecat' },
            ]
          },
          {
            title: 'Java',
            items: [
              { title: 'Overview', href: '/docs/integrations/traceai/java' },
              { title: 'Spring Boot', href: '/docs/integrations/traceai/spring-boot' },
              { title: 'OpenAI', href: '/docs/integrations/traceai/java/openai' },
              { title: 'Anthropic', href: '/docs/integrations/traceai/java/anthropic' },
              { title: 'AWS Bedrock', href: '/docs/integrations/traceai/java/bedrock' },
              { title: 'Cohere', href: '/docs/integrations/traceai/java/cohere' },
              { title: 'Pinecone', href: '/docs/integrations/traceai/java/pinecone' },
              { title: 'LLM Providers', href: '/docs/integrations/traceai/java/llm-providers' },
              { title: 'Vector Databases', href: '/docs/integrations/traceai/java/vector-databases' },
              { title: 'Frameworks', href: '/docs/integrations/traceai/java/frameworks' },
            ]
          },
          {
            title: 'Other',
            items: [
              { title: 'n8n', href: '/docs/integrations/traceai/n8n' },
            ]
          },
          {
            title: 'Import Traces',
            items: [
              { title: 'Langfuse', href: '/docs/integrations/import/langfuse' },
            ]
          },
          {
            title: 'Export & Alerts',
            items: [
              { title: 'Datadog', href: '/docs/integrations/export/datadog' },
              { title: 'PostHog', href: '/docs/integrations/export/posthog' },
              { title: 'Mixpanel', href: '/docs/integrations/export/mixpanel' },
              { title: 'PagerDuty', href: '/docs/integrations/export/pagerduty' },
              { title: 'Cloud Storage', href: '/docs/integrations/export/cloud-storage' },
              { title: 'Message Queues', href: '/docs/integrations/export/message-queues' },
            ]
          },
        ]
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
              { title: 'Chat Simulation with Personas', href: '/docs/cookbook/quickstart/chat-simulation-personas' },
              { title: 'Chat Simulation & Fix My Agent', href: '/docs/cookbook/chat-simulation-fix-agent' },
              { title: 'Prompt Workbench Simulation', href: '/docs/cookbook/quickstart/prompt-workbench-simulation' },
              { title: 'End-to-End Agent Testing', href: '/docs/cookbook/use-cases/end-to-end-agent-testing' },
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
            title: 'Voice Agents',
            collapsible: true,
            items: [
              { title: 'Voice Simulation', href: '/docs/cookbook/quickstart/voice-simulation' },
              { title: 'Voice Agent Simulate SDK', href: '/docs/cookbook/simulate-sdk' },
            ]
          },
          {
            title: 'Multi-Agent & Tool Use',
            collapsible: true,
            items: [
              { title: 'CrewAI Research Team', href: '/docs/cookbook/crewai-research-team' },
              { title: 'Google ADK Error Feed', href: '/docs/cookbook/error-feed/google-adk-multi-agent' },
              { title: 'Tool-Calling Agent Simulation', href: '/docs/cookbook/quickstart/tool-calling-simulation' },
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
              { title: 'Inline Evals in Tracing', href: '/docs/cookbook/quickstart/inline-evals-tracing' },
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
      {
        group: 'Evaluation',
        icon: 'chart',
        items: [
          { title: 'Overview', href: '/docs/sdk/evals' },
          { title: 'Running Evaluations', href: '/docs/sdk/evals/evaluate' },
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
            ]
          },
        ]
      },
      {
        group: 'Simulation',
        icon: 'play',
        items: [
          { title: 'Overview', href: '/docs/sdk/simulate' },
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
        group: 'Prompt Optimization',
        icon: 'gauge',
        items: [
          { title: 'Overview', href: '/docs/sdk/optimization' },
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
    tab: 'API',
    icon: 'webhook',
    href: '/docs/api',
    groups: [
      {
        group: 'API Reference',
        items: [
          { title: 'Introduction', href: '/docs/api' },
          {
            title: 'Health',
            items: [
              { title: 'Health Check', href: '/docs/api/health/healthcheck' },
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
            title: 'Scenarios',
            items: [
              { title: 'List Scenarios', href: '/docs/api/scenarios/listscenarios' },
              { title: 'Get Scenario Details', href: '/docs/api/scenarios/getscenario' },
              { title: 'Create Scenario', href: '/docs/api/scenarios/createscenario' },
              { title: 'Edit Scenario', href: '/docs/api/scenarios/editscenario' },
              { title: 'Delete Scenario', href: '/docs/api/scenarios/deletescenario' },
              { title: 'Add Rows with AI', href: '/docs/api/scenarios/addscenariorowswithai' },
              { title: 'Add Columns', href: '/docs/api/scenarios/addcolumns' },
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
            title: 'Run Tests',
            items: [
              { title: 'List Test Runs', href: '/docs/api/run-tests/listruntests' },
              { title: 'Create Run Test', href: '/docs/api/run-tests/createruntest' },
              { title: 'Get Test Run Details', href: '/docs/api/run-tests/getruntestdetails' },
              { title: 'Delete Test Run', href: '/docs/api/run-tests/deleteruntest' },
              { title: 'Execute Run Test', href: '/docs/api/run-tests/executeruntest' },
              { title: 'Get Test Executions', href: '/docs/api/run-tests/gettestexecutions' },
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
              { title: 'Get Execution KPIs', href: '/docs/api/test-executions/getkpis' },
              { title: 'Get Performance Summary', href: '/docs/api/test-executions/getperformancesummary' },
              { title: 'Cancel Execution', href: '/docs/api/test-executions/cancelexecution' },
              { title: 'Rerun Calls', href: '/docs/api/test-executions/reruncalls' },
              { title: 'Get Call Details', href: '/docs/api/test-executions/getcallexecutiondetails' },
            ]
          },
          {
            title: 'Simulation Analytics',
            items: [
              { title: 'Get Simulation Metrics', href: '/docs/api/simulation-analytics/metrics' },
              { title: 'Get Simulation Runs', href: '/docs/api/simulation-analytics/runs' },
              { title: 'Get Simulation Analytics', href: '/docs/api/simulation-analytics/analytics' },
            ]
          },
          {
            title: 'Datasets',
            items: [
              { title: 'List Datasets', href: '/docs/api/datasets/list-datasets' },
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
              { title: 'Add Rows from File', href: '/docs/api/datasets/add-rows-from-file' },
              { title: 'Add Empty Rows', href: '/docs/api/datasets/add-empty-rows' },
              { title: 'Add Rows from Existing', href: '/docs/api/datasets/add-rows-from-existing' },
              { title: 'Add Rows from HuggingFace', href: '/docs/api/datasets/add-rows-from-huggingface' },
              { title: 'Duplicate Rows', href: '/docs/api/datasets/duplicate-rows' },
              { title: 'Delete Rows', href: '/docs/api/datasets/delete-rows' },
              { title: 'Update Cell Value', href: '/docs/api/datasets/update-cell-value' },
              { title: 'Dataset Splits', href: '/docs/api/datasets/splits' },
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
  // Check specific tabs first (integrations, cookbook, sdk, api)
  for (const tab of tabNavigation) {
    if (tab.href !== '/docs' && currentPath.startsWith(tab.href)) {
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
    if (!item.items?.length) return { title: item.title, href: normalizeHref(item.href) };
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
      makeTab('Datasets', [platformGroup('Docs', 'Dataset'), platformGroup('Docs', 'Knowledge Base')]),
      makeTab('Environments', [platformGroup('Docs', 'Environments')]),
      makeTab('Simulation', [platformGroup('Docs', 'Simulation')]),
      makeTab('Annotations', [platformGroup('Docs', 'Annotations')]),
      makeTab('Optimization', [platformGroup('Docs', 'Optimization')]),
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
    description: 'Ship agents, route and guard traffic, and serve versioned prompts',
    lifecycle: 'deploy',
    tabs: [
      ...omegaTabs('deploy'),
      // Agent Command Center is Future AGI's LLM gateway (providers, routing,
      // guardrails, caching, cost): it lives under Deploy, not Monitor.
      makeTab('Agent Command Center', [platformGroup('Docs', 'Agent Command Center')]),
      makeTab('Protect', [platformGroup('Docs', 'Protect')]),
      makeTab('Prompts', [platformGroup('Docs', 'Prompt')]),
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
    description: 'Python and TypeScript SDKs, REST API reference',
    lifecycle: 'products',
    tabs: [
      makeTab('SDK reference', tabNavigation.find((t) => t.tab === 'SDK')?.groups ?? []),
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

  const page = normalizeHref(currentPath);
  const trail: Required<Crumb>[] = [];
  for (const c of [{ name: 'Future AGI Docs', href: '/' }, ...eyebrow, { name: title, href: page }]) {
    if (!c.href || isHiddenRoute(c.href)) continue;
    const h = normalizeHref(c.href);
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
