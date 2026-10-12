/**
 * Data for the home page, read from the navigation model (src/lib/navigation.ts).
 *
 * - Links: every docs link comes from the menu, and a curated link is kept only
 *   when the menu lists it (isKnownHref), so the page never points at a missing page.
 * - Numbers: every number on the page is counted here from the menu at build
 *   time, never typed in.
 * - Names: a page is shown by its menu title (a cookbook recipe by its real name,
 *   never a number or a label made from its URL).
 *
 * The topic directory under the hero ("Find anything") is `topics` at the end of
 * this file. The directory below the fold (products, recipes, popular pages)
 * lives in ./directory-model.ts and the Omega ladder in ./ladder-model.ts.
 */
import {
  menuItems,
  allMenuPages,
  isKnownHref,
  normalizeHref,
  tabPages,
  type MenuItem,
} from '../../lib/navigation';

export type StageId = 'build' | 'test' | 'deploy' | 'monitor';
/** A lifecycle stage, or "setup" for pages under Products and setup. */
export type Lc = StageId | 'setup';
export const STAGE_IDS: StageId[] = ['build', 'test', 'deploy', 'monitor'];

export const pages = allMenuPages();
export const pageInfo = new Map(pages.map((p) => [normalizeHref(p.href), p]));
export const itemById = (id: string): MenuItem | undefined => menuItems.find((i) => i.id === id);

/** Every page the menu lists (the same list search and llms.txt use). */
export const totalPages = pages.length;

/** The first of `hrefs` the menu lists, else `fallback`. */
export const firstKnown = (hrefs: string[], fallback?: string): string | undefined =>
  hrefs.find((h) => isKnownHref(h)) ?? fallback;

/** Pages whose menu item is `item` (each page counts once, in its first tab). */
export const pagesInItem = (item: MenuItem) => pages.filter((p) => p.item === item.item).length;

/** The lifecycle stage a listed page belongs to ("setup" for Products and setup). */
export function stageOf(href: string): Lc {
  const p = pageInfo.get(normalizeHref(href));
  return p && (STAGE_IDS as string[]).includes(p.lifecycle) ? (p.lifecycle as StageId) : 'setup';
}

/**
 * A listed page's menu title without an ordinal prefix ("A · First agents",
 * "1 · Quickstart"), split at the first ": " into a name and a note. "Overview"
 * becomes the tab or item it opens. Undefined when the menu does not list it.
 */
export function pageTitle(href: string): { name: string; note?: string } | undefined {
  const p = pageInfo.get(normalizeHref(href));
  if (!p) return undefined;
  let t = p.title.replace(/^(?:[A-Z]|\d+)\s*[·.]\s+/, '').trim();
  if (/^overview$/i.test(t)) t = p.tab === 'Overview' ? p.item : p.tab;
  const cut = t.indexOf(': ');
  if (cut <= 0) return { name: t };
  const note = t.slice(cut + 2);
  return { name: t.slice(0, cut), note: note.charAt(0).toUpperCase() + note.slice(1) };
}

// ── The loop: Build, Test, Deploy, Monitor ──────────────────────────────────

/** "Omega", "Future AGI" or both, from where the item's tabs come from. */
function ownerOf(item: MenuItem): string {
  const sources = new Set(item.tabs.map((t) => t.source));
  if (sources.size > 1) return 'Omega and Future AGI';
  return sources.has('omega') ? 'Omega' : 'Future AGI';
}

export interface StationRun {
  /** A heading for the run (unused: tab names say whose each tab is). */
  label?: string;
  tabs: { tab: string; href: string }[];
}

export interface Station {
  id: StageId;
  name: string;
  icon: string;
  href: string;
  description: string;
  owner: string;
  pageCount: number;
  runs: StationRun[];
}

export const stations: Station[] = STAGE_IDS.map((id) => itemById(id))
  .filter((item): item is MenuItem => !!item)
  .map((item) => {
    // One run of tabs: each tab's name says whose it is (Deploy Omega, Agent
    // Command Center, Protect), so the panel shows no source headings.
    const runs: StationRun[] = [{ tabs: item.tabs.map((t) => ({ tab: t.tab, href: t.href })) }];
    return {
      id: item.id as StageId,
      name: item.item,
      icon: item.icon,
      href: item.href,
      description: item.description,
      owner: ownerOf(item),
      pageCount: pagesInItem(item),
      runs,
    };
  });

/**
 * How a production failure becomes a test: the pages that do it, in order.
 * Shown under the ring beside its return lane.
 */
export const failureChain = (
  [
    ['/docs/error-feed', 'Error Feed'],
    ['/docs/cookbook/falcon-ai/eval-datasets-from-traces', 'Golden datasets from traces'],
    ['/docs/dataset', 'Datasets'],
    ['/docs/evaluation', 'Evaluation'],
  ] as [string, string][]
)
  .filter(([href]) => isKnownHref(href))
  .map(([href, label]) => ({ href, label }));

// ── Hero ─────────────────────────────────────────────────────────────────────

const build = itemById('build');
export const omegaHref = build?.href;
export const platformHome = firstKnown(['/docs']);
export const omegaQuickstart = firstKnown(['/docs/omega/get-started/quickstart'], build?.href);
export const platformQuickstart = firstKnown(['/docs/get-started/send-your-first-trace', '/docs'], '/docs') as string;
export const choosePath = firstKnown(['/docs/get-started/choose-your-path']);

/** "Start from what you are doing" shortcuts, kept only when the menu lists the page. */
export const intents = (
  [
    { label: 'Build an agent that calls tools', href: '/docs/omega/get-started/quickstart' },
    { label: 'Build a supervisor with specialist agents', href: '/docs/omega/tutorials/supervisor-team' },
    { label: 'Build a chatbot that remembers', href: '/docs/omega/tutorials/chatbot-with-memory' },
    { label: 'Coordinate a team of agents', href: '/docs/omega/concepts/multi-agent-patterns' },
    { label: "Score my agent's outputs", href: '/docs/evaluation' },
    { label: 'Test with simulated users', href: '/docs/simulation' },
    { label: 'Block unsafe inputs and outputs', href: '/docs/protect' },
    { label: 'Trace production traffic', href: '/docs/observe/quickstart' },
    { label: 'Plan, execute and check a task tree', href: '/docs/omega/tutorials/plan-and-execute' },
    { label: 'Self-host Future AGI', href: '/docs/self-hosting' },
  ] as { label: string; href: string }[]
)
  .filter((i) => isKnownHref(i.href))
  .map((i) => ({ ...i, stage: stageOf(i.href), where: pageInfo.get(normalizeHref(i.href))?.item ?? '' }))
  .slice(0, 9);

// ── Search-first home ───────────────────────────────────────────────────────

/**
 * The common tasks under the home search (at most five), each kept only when
 * the menu lists its page. The first two are the first-run starts: build an
 * agent with Omega, and send a first trace to Future AGI.
 */
export const heroTasks = (
  [
    ['Build an agent with Omega', omegaQuickstart],
    // A first trace lands in Monitor, though the page sits under Get started.
    ['Send your first trace', platformQuickstart, 'monitor'],
    ['Detect hallucination', '/docs/evaluation/builtin/detect-hallucination'],
    ['Connect an MCP server', '/docs/omega/how-to/tools/connect-an-mcp-server'],
    ['Block prompt injection', '/docs/protect/guides/turn-on-a-guardrail'],
  ] as [string, string | undefined, StageId?][]
)
  .filter((t): t is [string, string, StageId?] => !!t[1] && isKnownHref(t[1]))
  .map(([label, href, stage]) => ({ label, href, stage: stage ?? stageOf(href) }))
  .slice(0, 5);

/**
 * One sentence per lifecycle card on the home page. Build names Omega as one
 * way to build; Deploy says what the stage does without splitting it by
 * product. Test and Monitor use their menu descriptions.
 */
const stationSummary: Partial<Record<StageId, string>> = {
  build: 'Build with Omega, our open-source framework, or your own.',
  deploy: 'Ship agents, route and guard their traffic, and serve versioned prompts.',
};
export const summaryOf = (s: Station) => stationSummary[s.id] ?? `${s.description.replace(/\.$/, '')}.`;

/** Secondary destinations under the lifecycle cards, kept only when they resolve. */
export const moreLinks = (
  [
    ['Hub', '/hub', 'box'],
    ['Reference', itemById('sdk-api')?.href, 'code'],
    ['Community', '/community', 'message'],
    ['Changelog', firstKnown(['/docs/release-notes']), 'tag'],
    ['Status', 'https://status.futureagi.com', 'gauge'],
  ] as [string, string | undefined, string][]
)
  .filter((l): l is [string, string, string] => !!l[1])
  .map(([label, href, icon]) => ({ label, href, icon, external: /^https?:/.test(href) }));

/** Every use case in one place (Omega's "What you can build" hub), when the menu lists it. */
export const useCasesHub = firstKnown(['/docs/omega/get-started/use-cases']);

/** The community strip: the Built with Omega gallery, the share tutorial and where people talk. */
export const community = {
  gallery: '/hub',
  share: firstKnown(['/docs/omega/tutorials/share-your-agent']),
  discussions: 'https://github.com/future-agi/omega/discussions',
  hub: '/community',
};

/** "Jump to" chips under the search: what people type, each landing on the page that answers it. */
export const suggestions = (
  [
    // The hero shows the first four: one each for memory, tools, models and
    // evals, since multi-agent has the ladder right below. Then more.
    ['memory in Postgres', '/docs/omega/integrations/memory/pgvector'],
    ['connect an MCP server', '/docs/omega/how-to/tools/connect-an-mcp-server'],
    ['use a local model', '/docs/omega/how-to/models/use-a-local-model'],
    ['detect hallucination', '/docs/evaluation/builtin/detect-hallucination'],
    ['verify a task tree', '/docs/omega/how-to/multi-agent/verify-a-task-tree'],
    ['block prompt injection', '/docs/protect/guides/turn-on-a-guardrail'],
    ['trace an OpenAI app', '/docs/observe/quickstart'],
    ['multi-agent patterns', '/docs/omega/concepts/multi-agent-patterns'],
    ['evaluate in CI/CD', '/docs/evaluation/guides/cicd'],
    ['model fallbacks', '/docs/command-center/features/routing'],
  ] as [string, string][]
)
  .filter(([, href]) => isKnownHref(href))
  .map(([q, href]) => {
    const p = pageInfo.get(normalizeHref(href));
    return { q, href, stage: stageOf(href), where: p ? `${p.item} / ${p.tab}` : '' };
  });

// ── Footer (docs links go through the menu too) ─────────────────────────────

export const footerLinks = [
  { label: 'API reference', href: firstKnown(['/docs/api']) },
  { label: 'SDK', href: firstKnown(['/docs/sdk']) },
  { label: 'Omega Hub', href: '/hub' },
  { label: 'GitHub', href: 'https://github.com/future-agi' },
  { label: 'Support', href: 'https://futureagi.com/contact-us' },
  { label: 'Status', href: 'https://status.futureagi.com' },
  { label: 'Community', href: '/community' },
  { label: 'llms.txt', href: '/llms.txt' },
].filter((l): l is { label: string; href: string } => !!l.href);

/** Copyright year, taken at build time. */
export const year = new Date().getFullYear();

// ── Topic directory ("Find anything") ───────────────────────────────────────
//
// One card per area people come to the docs for. A link slot lists
// [label, href] pairs in order of preference; the first pair the menu lists
// wins, so a page that is not synced yet falls back to one that is (each label
// names its own page). A card keeps at most six links (phones show the first
// four, so order slots by importance), drops out when none is listed, and ends
// with its "All" link(s). A count is shown only for an "All"
// link that opens a whole menu tab or item, and is counted from the menu.

type Pair = [label: string, href: string];
/** A link slot: one pair, or pairs in order of preference. */
type Slot = Pair | Pair[];
/** An "All" link, counted over the tab or item it opens, or over the pages under a path. */
type AllSpec = [label: string, href: string | undefined, scope?: 'tab' | 'item' | { prefix: string; unit: string }];

interface TopicSpec {
  id: string;
  name: string;
  icon: string;
  description: string;
  links: Slot[];
  /** Links kept (default six). The directory shows a seventh and eighth only while the card spans two columns. */
  maxLinks?: number;
  /** A row of short named links (backends, frameworks) under the main links. */
  chips?: { label: string; links: Pair[] };
  all: AllSpec[];
}

export interface TopicLink {
  label: string;
  href: string;
  meta?: string;
}

export interface Topic {
  id: string;
  name: string;
  icon: string;
  description: string;
  stage: Lc;
  links: TopicLink[];
  chips?: { label: string; links: TopicLink[] };
  all: { label: string; href: string; count?: string }[];
}

const MAX_TOPIC_LINKS = 6;

/** Distinct pages a menu tab lists, or all of an item's tabs together. */
function landingCount(href: string, scope: 'tab' | 'item'): number | undefined {
  const h = normalizeHref(href);
  for (const item of menuItems) {
    if (scope === 'item' && normalizeHref(item.href) === h && item.tabs.length > 1) {
      return new Set(item.tabs.flatMap((t) => tabPages(t).map((p) => normalizeHref(p.href)))).size;
    }
    if (scope === 'tab') {
      const tab = item.tabs.find((t) => normalizeHref(t.href) === h);
      if (tab) return tabPages(tab).length;
    }
  }
  return undefined;
}

const underPath = (prefix: string) => pages.filter((p) => normalizeHref(p.href).startsWith(prefix)).length;

/** Built-in evals: the pages under the built-in evals reference, without its overview. */
const builtinEvals = underPath('/docs/evaluation/builtin/');

const topicSpecs: TopicSpec[] = [
  {
    id: 'agents',
    name: 'Agents and models',
    icon: 'code',
    description: 'Define an agent, run it on any model and shape what comes back.',
    links: [
      ['Define an agent', '/docs/omega/components/agents'],
      ['Switch model providers', '/docs/omega/how-to/models/switch-providers'],
      ['Use a local model', '/docs/omega/how-to/models/use-a-local-model'],
      [['Get typed JSON output', '/docs/omega/how-to/models/get-typed-json'], ['Structured output', '/docs/omega/components/structured-output']],
      [['Stream tokens', '/docs/omega/how-to/models/stream-tokens'], ['Streaming', '/docs/omega/components/streaming']],
      [['Version prompts', '/docs/omega/how-to/models/version-prompts'], ['Prompts', '/docs/omega/components/prompts']],
      ['Send images and files', '/docs/omega/how-to/models/send-images-and-files'],
    ],
    chips: {
      label: 'Providers',
      links: [
        ['OpenAI', '/docs/omega/integrations/models/openai'],
        ['Anthropic', '/docs/omega/integrations/models/anthropic'],
        ['Gemini', '/docs/omega/integrations/models/google-gemini'],
        ['Vertex AI', '/docs/omega/integrations/models/vertex-ai'],
        ['OpenAI-compatible', '/docs/omega/integrations/models/openai-compatible'],
      ],
    },
    all: [['All how-to guides', '/docs/omega/how-to', 'tab']],
  },
  {
    id: 'orchestration',
    name: 'Multi-agent and orchestration',
    icon: 'workflow',
    description: 'Hand off, form teams and societies, verify task trees, run durable workflows.',
    links: [
      [
        ['Build a supervisor with specialists', '/docs/omega/tutorials/supervisor-team'],
        ['Route tickets to specialist agents', '/docs/omega/how-to/multi-agent/route-to-specialists'],
      ],
      ['Handoffs and teams', '/docs/omega/orchestration/handoffs-and-teams'],
      ['Workflows', '/docs/omega/orchestration/workflows'],
      ['Verify a task tree', '/docs/omega/how-to/multi-agent/verify-a-task-tree'],
      ['Societies', '/docs/omega/orchestration/society'],
      ['Durable runs', '/docs/omega/orchestration/durable-runs'],
      ['Multi-agent patterns', '/docs/omega/concepts/multi-agent-patterns'],
    ],
    all: [['All orchestration docs', '/docs/omega/orchestration', 'tab']],
  },
  {
    id: 'memory',
    name: 'Memory',
    icon: 'brain',
    description: 'Remember users and conversations, answer over your documents, pick a store.',
    links: [
      ['Memory in agents', '/docs/omega/memory/in-agents'],
      ['Remember a user', '/docs/omega/how-to/memory/remember-a-user'],
      ['RAG over your documents', '/docs/omega/how-to/memory/answer-questions-over-documents'],
      ['Choose a memory store', '/docs/omega/memory/stores'],
      ['Remember a conversation', '/docs/omega/how-to/memory/remember-a-conversation'],
      ['The memory handbook', '/docs/omega/reference/memory'],
      ['Index a website or database', '/docs/omega/how-to/memory/index-a-website-or-database'],
    ],
    chips: {
      label: 'Backends',
      links: [
        ['Postgres', '/docs/omega/integrations/memory/pgvector'],
        ['Redis', '/docs/omega/integrations/memory/redis'],
        ['Qdrant', '/docs/omega/integrations/memory/qdrant'],
        ['Neo4j', '/docs/omega/integrations/memory/neo4j'],
        ['Pinecone', '/docs/omega/integrations/memory/pinecone'],
        ['All backends', '/docs/omega/integrations/memory'],
      ],
    },
    all: [['All memory docs', '/docs/omega/memory', 'tab']],
  },
  {
    id: 'tools',
    name: 'Tools, MCP and skills',
    icon: 'blocks',
    description: 'Give agents tools, connect MCP servers, add skills and gate what runs.',
    links: [
      [['Define a tool', '/docs/omega/how-to/tools/define-a-validated-tool'], ['Tools', '/docs/omega/components/tools']],
      ['Connect an MCP server', '/docs/omega/how-to/tools/connect-an-mcp-server'],
      ['Let agents build their own tools', '/docs/omega/components/tool-forge'],
      [['Give an agent skills', '/docs/omega/tutorials/agent-skills'], ['Skills', '/docs/omega/integrations/tools/skills']],
      [['Browse the web', '/docs/omega/tutorials/browse-the-web'], ['Browser tool', '/docs/omega/integrations/tools/browser']],
      ['Require approval for a tool', '/docs/omega/how-to/tools/require-approval'],
      ['Run commands in a sandbox', '/docs/omega/how-to/tools/run-commands-in-a-sandbox'],
    ],
    chips: {
      label: 'Sources',
      links: [
        ['MCP servers', '/docs/omega/integrations/tools/mcp'],
        ['OpenAPI', '/docs/omega/integrations/tools/openapi'],
        ['Web search', '/docs/omega/integrations/tools/web-search'],
        ['Browser', '/docs/omega/integrations/tools/browser'],
        ['Code workers', '/docs/omega/integrations/tools/code-workers'],
        ['Sandboxes', '/docs/omega/integrations/tools/sandboxes'],
      ],
    },
    all: [['All tool sources', '/docs/omega/integrations/tools']],
  },
  {
    id: 'integrations',
    name: 'Integrations',
    icon: 'plug',
    description: 'Model providers, messaging channels, voice, tracing, protocols and memory backends.',
    links: [
      ['Model providers', '/docs/omega/integrations/models'],
      ['Put an agent in Slack or WhatsApp', '/docs/omega/how-to/deploy/put-an-agent-in-slack-or-whatsapp'],
      ['Voice and realtime', '/docs/omega/integrations/realtime/voice'],
      [['Export traces to OpenTelemetry', '/docs/omega/how-to/production/export-traces-to-otlp'], ['OpenTelemetry (OTLP)', '/docs/omega/integrations/observability/otlp']],
      ['Run a Telegram bot', '/docs/omega/how-to/deploy/run-a-telegram-bot'],
      ['Call other agents over A2A', '/docs/omega/integrations/protocols/a2a'],
      ['Memory backends', '/docs/omega/integrations/memory'],
    ],
    chips: {
      label: 'Trace',
      links: [
        ['LangChain', '/docs/integrations/traceai/langchain'],
        ['LangGraph', '/docs/integrations/traceai/langgraph'],
        ['CrewAI', '/docs/integrations/traceai/crewai'],
        ['OpenAI Agents', '/docs/integrations/traceai/openai_agents'],
        ['Vercel AI SDK', '/docs/integrations/traceai/vercel'],
      ],
    },
    all: [
      ['All Omega integrations', '/docs/omega/integrations', 'tab'],
      ['Tracing integrations', '/docs/integrations', 'tab'],
    ],
  },
  {
    id: 'production',
    name: 'Production',
    icon: 'gauge',
    description: 'Evals and release gates, budgets, crash recovery, tracing and where to deploy.',
    links: [
      ['Write an eval suite', '/docs/omega/how-to/production/write-an-eval-suite'],
      ['Gate a release in CI', '/docs/omega/how-to/production/gate-a-release-in-ci'],
      ['Cost and budgets', '/docs/omega/production/cost-and-budgets'],
      ['Resume after a crash', '/docs/omega/how-to/workflows/resume-after-a-crash'],
      ['Observability', '/docs/omega/production/observability'],
      ['Test without an API key', '/docs/omega/how-to/production/test-without-an-api-key'],
    ],
    chips: {
      label: 'Deploy',
      links: [
        ['Docker', '/docs/omega/deploy/docker'],
        ['Kubernetes', '/docs/omega/deploy/kubernetes'],
        ['Node server', '/docs/omega/deploy/embed-in-a-node-server'],
        ['Messaging bot', '/docs/omega/deploy/gateway-bot'],
      ],
    },
    all: [
      ['Production checklist', '/docs/omega/production/checklist'],
      ['All Omega deploy docs', '/docs/omega/deploy/self-hosting', 'tab'],
    ],
  },
  {
    id: 'terminal',
    name: 'Terminal agent',
    icon: 'terminal',
    description: 'Work with an agent in your terminal: omega chat, its approvals and connectors.',
    links: [
      ['Set up and log in', '/docs/omega/chat/setup-and-login'],
      ['Slash commands', '/docs/omega/chat/slash-commands'],
      ['Approvals and safety', '/docs/omega/chat/approvals-and-safety'],
      ['MCP servers, plugins and skills', '/docs/omega/chat/mcp-plugins-and-skills'],
      ['Background tasks and task trees', '/docs/omega/chat/background-tasks'],
      ['Connector catalog', '/docs/omega/reference/connector-catalog'],
      ['Work with the terminal agent', '/docs/omega/tutorials/terminal-agent'],
      ['Customize the terminal agent', '/docs/omega/chat/customize'],
    ],
    all: [['All terminal agent docs', '/docs/omega/chat', 'tab']],
  },
  {
    id: 'test',
    name: 'Evaluate and test',
    icon: 'flask',
    description: 'Future AGI Test: evals, datasets, simulated users, annotation and optimization.',
    links: [
      ['Built-in evals', '/docs/evaluation/builtin'],
      ['Create a custom eval', '/docs/evaluation/guides/custom-evals'],
      ['Create a dataset', '/docs/dataset/guides/create-a-dataset'],
      ['Run a chat simulation', '/docs/simulation/guides/run-chat-simulation'],
      ['Set up an annotation queue', '/docs/annotations/guides/create-queue'],
      ['Optimize a prompt', '/docs/optimization/guides/run-an-optimization'],
      ['Evaluate in CI/CD', '/docs/evaluation/guides/cicd'],
    ],
    all: [['All Test docs', itemById('test')?.href, 'item']],
  },
  {
    id: 'deploy-monitor',
    name: 'Deploy and monitor',
    icon: 'chart',
    description: 'Future AGI: the LLM gateway, guardrails, prompt versions, tracing and Error Feed.',
    links: [
      ['LLM gateway (Agent Command Center)', '/docs/command-center'],
      ['Turn on a guardrail', '/docs/protect/guides/turn-on-a-guardrail'],
      ['Trace production traffic', '/docs/observe/quickstart'],
      ['Triage issues in Error Feed', '/docs/error-feed/guides/triage-issues'],
      ['Routing and model fallbacks', '/docs/command-center/features/routing'],
      ['Version prompts with labels', '/docs/prompt/concepts/versions-and-labels'],
      ['Set up alerts', '/docs/observe/guides/setup-alerts'],
    ],
    all: [
      ['All Deploy docs', itemById('deploy')?.href, 'item'],
      ['All Monitor docs', itemById('monitor')?.href, 'item'],
    ],
  },
  {
    id: 'migrate',
    name: 'Coming from another framework',
    icon: 'route',
    description: 'Port an agent one working path at a time: what each concept becomes in Omega, and what has no equivalent yet.',
    links: [
      // The LangChain guide also covers Deep Agents (subagents, skills, the coding agent).
      ['From LangChain or Deep Agents', '/docs/omega/get-started/migrate/from-langchain'],
      ['From LangGraph', '/docs/omega/get-started/migrate/from-langgraph'],
      ['From the OpenAI Agents SDK', '/docs/omega/get-started/migrate/from-openai-agents-sdk'],
      ['Memory from Mem0 and others', '/docs/omega/get-started/migrate/memory-from-mem0-and-others'],
      ['From CrewAI', '/docs/omega/get-started/migrate/from-crewai'],
    ],
    chips: {
      label: 'From',
      links: [
        ['Mastra', '/docs/omega/get-started/migrate/from-mastra'],
        ['Vercel AI SDK', '/docs/omega/get-started/migrate/from-vercel-ai-sdk'],
        ['Genkit', '/docs/omega/get-started/migrate/from-genkit'],
      ],
    },
    all: [
      ['Why Omega', '/docs/omega/get-started/why-omega'],
      ['All Get started docs', '/docs/omega', 'tab'],
    ],
  },
  {
    id: 'examples',
    name: 'Tutorials and examples',
    icon: 'idea',
    description: 'Build a whole agent step by step, then browse tested recipes and what others built.',
    // The last card spans the row's empty columns, so it can show two more.
    maxLinks: 8,
    // The use-case tutorials first; the Omega tutorials that ship today fill in until they are synced.
    links: [
      ['Build a chatbot that remembers', '/docs/omega/tutorials/chatbot-with-memory'],
      ['Plan, execute and check a task tree', '/docs/omega/tutorials/plan-and-execute'],
      ['Build an inbox assistant', '/docs/omega/tutorials/inbox-assistant'],
      ['Build a data analyst that charts a CSV', '/docs/omega/tutorials/data-analyst'],
      ['Extract data from documents', '/docs/omega/tutorials/extract-documents'],
      ['Build a support desk', '/docs/omega/tutorials/support-desk'],
      ['Build a research assistant', '/docs/omega/tutorials/research-assistant'],
      ['Build a voice agent', '/docs/omega/tutorials/voice-agent'],
      ['Build a governed coding agent', '/docs/omega/tutorials/coding-agent'],
      ['Build a SQL analyst', '/docs/omega/tutorials/sql-analyst'],
      ['Build an approval workflow', '/docs/omega/tutorials/approval-workflow'],
      ['Answer questions over your documents', '/docs/omega/tutorials/document-qa'],
      ['Ship to production', '/docs/omega/tutorials/ship-to-production'],
    ],
    all: [
      ['What you can build', '/docs/omega/get-started/use-cases'],
      ['Omega cookbook', '/docs/omega/cookbook', { prefix: '/docs/omega/cookbook/', unit: 'recipes' }],
      ['Showcases', '/docs/omega/showcases'],
      ['Built with Omega', '/docs/omega/showcases/community'],
      ['Share your agent', '/docs/omega/tutorials/share-your-agent'],
      ['Future AGI cookbooks', itemById('cookbooks')?.href, 'item'],
    ],
  },
];

const known = (pairs: Pair[]) => pairs.find(([, href]) => isKnownHref(href));

function buildTopic(spec: TopicSpec): Topic | undefined {
  const seen = new Set<string>();
  const links: TopicLink[] = [];
  for (const slot of spec.links) {
    const pair = known(typeof slot[0] === 'string' ? [slot as Pair] : (slot as Pair[]));
    if (!pair || seen.has(normalizeHref(pair[1]))) continue;
    seen.add(normalizeHref(pair[1]));
    const meta = normalizeHref(pair[1]) === '/docs/evaluation/builtin' && builtinEvals > 0 ? `${builtinEvals} evals` : undefined;
    links.push({ label: pair[0], href: pair[1], meta });
    if (links.length === (spec.maxLinks ?? MAX_TOPIC_LINKS)) break;
  }
  if (links.length === 0) return undefined;

  const all = spec.all
    .filter((a): a is [string, string, AllSpec[2]] => !!a[1] && isKnownHref(a[1]))
    .map(([label, href, scope]) => {
      let count: string | undefined;
      if (scope === 'tab' || scope === 'item') {
        const n = landingCount(href, scope);
        if (n) count = `${n} pages`;
      } else if (scope) {
        const n = underPath(scope.prefix);
        if (n) count = `${n} ${scope.unit}`;
      }
      return { label, href, count };
    });

  // A named link the card already lists above is not repeated as a chip.
  const chipLinks = (spec.chips?.links ?? [])
    .filter(([, href]) => isKnownHref(href) && !seen.has(normalizeHref(href)))
    .map(([label, href]) => ({ label, href }));
  const chips = spec.chips && chipLinks.length >= 2 ? { label: spec.chips.label, links: chipLinks } : undefined;

  return {
    id: spec.id,
    name: spec.name,
    icon: spec.icon,
    description: spec.description,
    // Coloured by the first "All" target (else link) the menu places.
    stage: stageOf([...all, ...links].find((l) => pageInfo.has(normalizeHref(l.href)))?.href ?? links[0].href),
    links,
    chips,
    all,
  };
}

/** The topic directory under the hero, in reading order. */
export const topics: Topic[] = topicSpecs.map(buildTopic).filter((t): t is Topic => !!t);
