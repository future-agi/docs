/**
 * @module omega/lib/site-notes
 *
 * Two checks and changes on a converted page that concern this site rather than the Omega
 * site the page was written for.
 *
 * `applySiteNotes`: a few sentences describe files the Omega site serves and this site does
 * not (each page's Markdown twin, Omega's own llms.txt). They are rewritten to say what this
 * site serves: /llms.txt (the index of the whole site, platform and Omega) and
 * /llms-full.txt (its full text). Each note names the exact text it replaces or sits before,
 * optionally as a list of alternatives for supported source pins. When none is present
 * (the Omega page changed), the sync fails and names the note rather than publishing a stale claim.
 *
 * The Hub guide's three sentences about a "staged rollout" and "early access" are rewritten to say what
 * the Hub does (answers only the organisations it has admitted, signed in with a Hub token), and the
 * step that needs the Hub inside Future AGI says Coming soon, as the docs Hub page does
 * (src/pages/docs/product/hub.mdx). The CLI's own refusal sentences, quoted in the "What you see"
 * column, are left as the CLI prints them.
 *
 * `structureCheck`: a page whose Omega source has tab groups, card grids or steps must come
 * out with as many Tabs or CodeGroup, CardGroup and Steps components. The structure travels
 * through the builder's twins as markers written by lib/twin-markers.mjs, so a builder that
 * stops loading that preload (or a directive module that changes shape) fails the sync
 * here instead of flattening every tab group into stacked text.
 */

import { normalizeHubText } from './hub-site.mjs';
import { sitePolicy } from './site-policy.mjs';
import { scanOutsideFences } from './markers.mjs';

const SITE_LLMS =
  'The whole site, the Omega pages and the Future AGI platform pages together, is available to coding agents as ' +
  '[/llms.txt](/llms.txt) (an index of every page) and [/llms-full.txt](/llms-full.txt) (the full text).';

const HUB_GUIDE = 'how-to/tools/use-the-omega-hub';

const NOTES = [
  {
    slug: HUB_GUIDE,
    replace: 'While the Hub is in its staged rollout, [sign in first](#if-something-goes-wrong).',
    with: 'Until the Hub is open to everyone, it answers only the organisations it has admitted, signed in with a Hub token, so [sign in first](#if-something-goes-wrong).'
  },
  {
    slug: HUB_GUIDE,
    replace: "The Hub is in its staged rollout and the request carried no Hub token | Create a token in the app's Hub settings, run",
    with: "The Hub is not open to everyone yet: it answers only admitted organisations, signed in with a Hub token, and the request carried none | Create a token in the app's Hub settings (Coming soon in Future AGI), run"
  },
  {
    slug: HUB_GUIDE,
    replace: "Your token's organisation is not in the Hub's current rollout stage | Ask your Future AGI contact for early access |",
    with: "The Hub has not admitted the organisation your token belongs to | Ask your Future AGI contact to have it admitted |"
  },
  {
    slug: 'index',
    replace: [
      'Every page is served as Markdown, with `llms.txt`.',
      'Every page is also served as Markdown, with `llms.txt`.'
    ],
    with: SITE_LLMS
  },
  {
    slug: 'get-started/coding-agents',
    before: '## What an agent can read',
    insert: [
      '<Note title="On this site">',
      '',
      `${SITE_LLMS} The files below are the ones the Omega site builder writes in your own checkout.`,
      '',
      '</Note>',
      ''
    ].join('\n')
  },
  // Public repository wording on Help page
  {
    slug: 'help/get-help',
    replace: 'Both need read access to the repository; while it is private, only people with access can read it.',
    with: 'The repository is public on GitHub (`https://github.com/future-agi/omega`), so anyone can browse Discussions and file Issues.'
  },
  // Docs quality rule wording
  {
    slug: 'contributing/docs-quality',
    replace: '| `public-links` | A page links into the repository while it is private |',
    with: '| `public-links` | A page links into an unconfigured or private repository |'
  },
  // Avoid unbalanced inner backtick inside double-backtick span in prose parser
  {
    slug: 'help/upgrading',
    replace: '`.hasOwnProperty(`, `instanceof Object`, `` `${ `` or `String(`',
    with: '`.hasOwnProperty(`, `instanceof Object`, template literals, or `String(`'
  },
  // Installed CLI prerequisite on self-hosting guide (optional once upstream includes installed CLI guidance)
  {
    slug: 'deploy/self-hosting',
    optional: true,
    replace: 'with a built checkout ([Installation](/docs/omega/get-started/installation)). Here, `omega` means `node packages/cli/dist/index.js`.',
    with: 'with the Omega CLI (`omega` 1.0.1+) installed on `PATH` ([Installation](/docs/omega/get-started/installation) — via `npm i -g @future-agi/omega`, Homebrew, or the standalone installer), or from a built source checkout.'
  },
  // Live Logs UI wording alignment (Future AGI app -> Deployments)
  {
    slug: 'deploy/deployment-operations',
    optional: true,
    replace: "In a deployment's Logs section, filter by time range, detected level and literal text, then select **Apply filters**.",
    with: "In **Future AGI app → Deployments** (a deployment's **Live Logs** section), text and level filters apply immediately and you can click **Refresh** to pull the latest log lines."
  },
  // FileMemoryStore default AES-256-GCM encryption & keyfile backup (optional once upstream handbook includes AES-256-GCM)
  {
    slug: 'reference/memory/00-quickstart',
    optional: true,
    replace:
      'The file is one plain JSON document with the keys `version`, `records`, `blocks`, `links` and\n`operations`. It is not encrypted and has no hash chain — the SHA-256 chain belongs to the event\nlog ([Governance](/docs/omega/reference/memory/04-governance)); the operation log here carries SHA-256 digests once redacted.\nAnything you store is readable in the file, and a plain `delete` leaves the content in\n`operations` — use `verifiablyDeleteMemory` to erase ([Security §21.8](/docs/omega/reference/memory/21-security#218-verifiable-erasure--right-to-deletion)).',
    with:
      'The file stores one JSON document with the keys `version`, `records`, `blocks`, `links` and\n`operations`, **encrypted at rest with AES-256-GCM by default** (pass `{ encryption: false }` to store plain JSON). By default, `FileMemoryStore` generates a `0600` keyfile beside the store (`<file>.key`) on the first write, or reads `{ key }`, `{ keyFile }`, or `OMEGA_MEMORY_FILE_KEY`. **Losing the key loses the store** — back up `<file>.key` alongside the store or export it with `omega memory key export`. The SHA-256 hash chain belongs to the event\nlog ([Governance](/docs/omega/reference/memory/04-governance)); the operation log here carries SHA-256 digests once redacted.\nA plain `delete` leaves the content in\n`operations` — use `verifiablyDeleteMemory` to erase ([Security §21.8](/docs/omega/reference/memory/21-security#218-verifiable-erasure--right-to-deletion)).'
  },
  {
    slug: 'reference/memory/12-operations',
    optional: true,
    replace: '| On disk | one pretty-printed JSON document | append-only JSONL, one event per line |',
    with: '| On disk | one AES-256-GCM sealed envelope of the JSON document (plus `<file>.key` mode `0600` or `OMEGA_MEMORY_FILE_KEY`; `{ encryption: false }` writes plain JSON) | append-only JSONL, one event per line |'
  },
  {
    slug: 'reference/memory/12-operations',
    optional: true,
    replace: '`JSON.stringify(document, null, 2)`.',
    with: '`JSON.stringify(document, null, 2)`, and seals the payload with AES-256-GCM when encryption is enabled (the default).'
  },
  {
    slug: 'reference/memory/12-operations',
    optional: true,
    replace:
      '| `.omega/memory.json` | `omega memory`\'s default store | yes — `rename` means you get a whole generation |\n' +
      '| `.omega/chat-memory.json` | `omega chat`\'s store | yes |',
    with:
      '| `.omega/memory.json` | `omega memory`\'s default store (AES-256-GCM encrypted by default) | yes — `rename` means you get a whole generation |\n' +
      '| `.omega/memory.json.key` | Encryption keyfile (`0600`) for `.omega/memory.json` (unless using `OMEGA_MEMORY_FILE_KEY` or `encryption: false`) | **yes — required to restore an encrypted store** (store separately from the backup or export via `omega memory key export`; losing the key loses the store) |\n' +
      '| `.omega/chat-memory.json` | `omega chat`\'s store (AES-256-GCM encrypted by default) | yes |\n' +
      '| `.omega/chat-memory.json.key` | Encryption keyfile (`0600`) for `.omega/chat-memory.json` | **yes — required to restore** (or provide `OMEGA_MEMORY_FILE_KEY`) |'
  },
  {
    slug: 'reference/memory/12-operations',
    optional: true,
    replace: '### What to actually copy\n\n| Path | What it is | Safe to copy hot? |',
    with:
      '### What to actually copy\n\n' +
      '<Warning>\n' +
      'By default, `FileMemoryStore` encrypts each store with AES-256-GCM using `<store>.key` (mode `0600`) or `OMEGA_MEMORY_FILE_KEY`. Back up the keyfile (or export it with `omega memory key export`) in your secrets manager whenever you back up a store; restoring a `.json` store without its key renders every record unreadable.\n' +
      '</Warning>\n\n' +
      '| Path | What it is | Safe to copy hot? |'
  },
  {
    slug: 'reference/memory/21-security',
    optional: true,
    replace:
      'The memory layer does **not** implement application-level encryption at rest.\nEncryption is delegated to the backend:',
    with:
      '`FileMemoryStore` implements **application-level AES-256-GCM encryption at rest by default** (`FileMemoryStoreOptions.encryption`, default encrypted unless set to `false`). The encryption key is supplied via `{ key }`, `{ keyFile }`, the `OMEGA_MEMORY_FILE_KEY` environment variable, or — by default — a mode `0600` keyfile created beside the store (`<file>.key`) on first write. Back up the key (`omega memory key export`) alongside the store file: losing the key renders an encrypted store unreadable. External database backends delegate encryption to the host/database:'
  },
  {
    slug: 'reference/memory/21-security',
    optional: true,
    replace: '| SQLite / file-based | Disk encryption (e.g. FileVault, LUKS, BitLocker) | N/A (local) |',
    with:
      '| `FileMemoryStore` | **AES-256-GCM by default** (`<file>.key` mode `0600`, `OMEGA_MEMORY_FILE_KEY`, or `{ key }` / `{ keyFile }`; `encryption: false` opts out) | N/A (local) |\n' +
      '| SQLite / local DB | Disk encryption (e.g. FileVault, LUKS, BitLocker) | N/A (local) |'
  },
  {
    slug: 'reference/memory/21-security',
    optional: true,
    replace: '| Encryption at rest | Not implemented at application level | Backend responsibility (§21.10) |',
    with: '| Encryption at rest | AES-256-GCM by default for `FileMemoryStore` (`<file>.key` / `OMEGA_MEMORY_FILE_KEY`); backend-managed for external stores | External stores rely on backend encryption (§21.10) |'
  },
  {
    slug: 'reference/memory/21-security',
    optional: true,
    replace: '| **No application-level encryption at rest** | Would disable BM25 and embedding indexing (§21.10) |',
    with: '| **External backends rely on backend-level encryption at rest** | `FileMemoryStore` encrypts at rest with AES-256-GCM by default (`<file>.key` or `OMEGA_MEMORY_FILE_KEY`); external database backends delegate encryption to the host/database so BM25 and vector indexing remain usable (§21.10) |'
  },
  {
    slug: 'reference/memory/22-faq',
    optional: true,
    replace: '| Single-process persistence | `FileMemoryStore` | JSON file, no daemon |',
    with: '| Single-process persistence | `FileMemoryStore` | AES-256-GCM encrypted file by default (`<file>.key` or `OMEGA_MEMORY_FILE_KEY`; `{ encryption: false }` for plain JSON), no daemon |'
  },
  {
    slug: 'reference/memory/22-faq',
    optional: true,
    replace: 'controls and audit controls are shipped; encryption at rest and SIEM export are\nthe operator\'s responsibility.',
    with: 'controls, audit controls, and default AES-256-GCM encryption at rest for\n`FileMemoryStore` (backed up via `omega memory key export` or `<file>.key`) are shipped; external database encryption at rest and SIEM export remain the operator\'s responsibility.'
  },
  // Version alignment for v1.0.1 generated pages
  {
    slug: 'tutorials/01-quickstart',
    optional: true,
    replace: "Omega's runtime is published as `@future-agi/omega-core` at version `0.1.0`.",
    with: "Omega's runtime is published as `@future-agi/omega-core` at version `1.0.1` (first GA `1.0.0`)."
  },
  {
    slug: 'get-started/coding-agents',
    optional: true,
    replace: "Omega's first public npm version is `0.1.0`.",
    with: "Omega's current public npm version is `1.0.1` (first GA `1.0.0`)."
  },
  {
    slug: 'get-started/coding-agents',
    optional: true,
    replace: 'I have a clone of the Omega repository at /path/to/omega. Omega is pre-release: read its docs',
    with: 'I have a clone of the Omega repository at /path/to/omega (v1.0.1). Read its docs'
  },
  {
    slug: 'get-started/migrate/from-mastra',
    optional: true,
    replace: "Omega's packages are version `0.1.0`:",
    with: "Omega's packages are version `1.0.1`:"
  },
  {
    slug: 'get-started/migrate/from-openai-agents-sdk',
    optional: true,
    replace: "Omega's packages are version `0.1.0`",
    with: "Omega's packages are version `1.0.1`"
  },
  {
    slug: 'get-started/migrate/from-vercel-ai-sdk',
    optional: true,
    replace: "Omega's packages are version `0.1.0`:",
    with: "Omega's packages are version `1.0.1`:"
  },
  {
    slug: 'get-started/migrate/memory-from-mem0-and-others',
    optional: true,
    all: true,
    replace: '@future-agi/omega-memory@0.1.0',
    with: '@future-agi/omega-memory@1.0.1'
  },
  // Package count & PyPI alignment in versioning guide
  {
    slug: 'help/versioning',
    optional: true,
    replace: '- The first public release is `1.0.0`: 25 npm packages under the `@future-agi` scope, comprising the `@future-agi/omega` CLI and 24 libraries. [Installation](/docs/omega/get-started/installation) covers npm installation and source builds.',
    with: '- The workspace contains `33` TypeScript packages, of which `25` ship on npm under `@future-agi` (`@future-agi/omega` CLI plus `24` libraries; first GA `1.0.0`, current release `1.0.1`), alongside the Python `omega-client` package on PyPI (`pip install omega-client`). [Installation](/docs/omega/get-started/installation) covers npm, PyPI, and source builds.'
  },
  // Tenancy 5-ID tuple clarification
  {
    slug: 'concepts/tenancy-and-identity',
    optional: true,
    replace: '| `userId` | Recall of `user`-scoped records, which must carry the same owner. It also reaches tools and traces, and is the owner on the automatic conversation writes | No `user` record is recalled |',
    with: '| `userId` | Recall of `user`-scoped records, which must carry the same `ownerId` (`TENANT_SCHEMA` uses the 5-ID tuple `orgId`, `workspaceId`, `agentId`, `ownerId`, `sessionId`, where `ownerId` maps to the run\'s `userId`). It also reaches tools and traces, and is the owner on the automatic conversation writes | No `user` record is recalled |'
  },
  // Deployments UI & Live Logs alignment
  {
    slug: 'deploy/typescript-agent',
    optional: true,
    replace: 'In the Console, each revision lists its variable names and secret-reference names under **Environment names for revision N**.',
    with: 'In **Future AGI app → Deployments**, each revision lists its variable names and secret-reference names under **Environment names for revision N**.'
  },
  {
    slug: 'deploy/typescript-agent',
    optional: true,
    replace: 'npm publication is pending, so this guide gives no install command.',
    with: 'Install `@future-agi/omega-sdk` (`1.0.1`) from npm (`npm install @future-agi/omega-sdk`).'
  },
  {
    slug: 'deploy/typescript-agent',
    optional: true,
    replace: '- Console logs filter time, detected level and literal text; see [log-filter limits](/docs/omega/deploy/deployment-operations#filter-console-logs).',
    with: '- In **Future AGI app → Deployments → Live Logs**, text and level filters apply immediately and **Refresh** pulls the latest log lines; see [log-filter limits](/docs/omega/deploy/deployment-operations#filter-console-logs).'
  },
  // Sandbox providers alignment (omega, modal, daytona, e2b)
  {
    slug: 'integrations/tools/sandboxes',
    optional: true,
    replace: '- `mode: "remote"` needs `provider` (`e2b` or `daytona`), registered in the process: `omega` registers both, an SDK program calls `registerHostedSandboxProviders()`. See [Managed sandboxes](/docs/omega/integrations/tools/hosted-sandboxes#use-it-from-a-spec).',
    with: '- Agent-spec `mode: "remote"` accepts `e2b` or `daytona` (registered via `registerHostedSandboxProviders()`). For the full hosted sandbox SDK (`@future-agi/omega-sandbox-hosted-provider`) and `omega sandbox` CLI—which support Future AGI (`omega`), Modal (`modal`), Daytona (`daytona`), and E2B (`e2b`)—see [Managed sandboxes](/docs/omega/integrations/tools/hosted-sandboxes) and [Sandboxes Engineering Guide](/docs/omega/guides/sandboxes-deep-dive).'
  },
  {
    slug: 'integrations/tools/hosted-sandboxes',
    optional: true,
    replace: "Run an agent's commands and files on a machine that Daytona or E2B hosts, through the same `SandboxProvider` contract as the local and container providers. The package makes the machine, runs commands in it, and deletes it when you call `close()`.",
    with: "Run an agent's commands and files on a hosted machine through the same `SandboxProvider` contract as the local and container providers. `@future-agi/omega-sandbox-hosted-provider` and `omega sandbox` support **Future AGI (`omega`)**, **Modal (`modal`)**, **Daytona (`daytona`)**, and **E2B (`e2b`)** (agent-spec `mode: \"remote\"` examples below use Daytona and E2B; see [Sandboxes Engineering Guide](/docs/omega/guides/sandboxes-deep-dive) for Future AGI and Modal). The package creates the machine, runs commands in it, and deletes it when you call `close()`."
  },
  // Scope CI-run claim on Omega home page
  {
    slug: 'index',
    optional: true,
    replace: 'Every TypeScript example here comes from a file CI runs with no API key.',
    with: 'Every synced tutorial and reference TypeScript example here comes from a file CI runs with no API key (production guides under `/docs/omega/guides` illustrate full hosted workflows).'
  },
  // How-to: retry-event-workflow-steps self-contained definition + public check
  {
    slug: 'how-to/workflows/retry-event-workflow-steps',
    optional: true,
    replace: '    const startEv = workflowEvent<{ city: string }>({ name: "start" });',
    with: '    import { createEventWorkflow, retryIfErrorType, waitExponential, withStepRetry, workflowEvent } from "@future-agi/omega-core";\n\n    class TransientError extends Error {}\n\n    const startEv = workflowEvent<{ city: string }>({ name: "start" });'
  },
  {
    slug: 'how-to/workflows/retry-event-workflow-steps',
    optional: true,
    replace: 'The example above is a test in the repository. Run it with the rest of the retry tests:\n\n```bash\ncd packages/core && npx vitest run src/event-workflow-retry.test.ts\n```',
    with: 'Save the snippet as `retry-workflow.ts` in a project with `@future-agi/omega-core` installed and run it directly:\n\n```bash\nnode --import tsx retry-workflow.ts\n```\n\nIn a source checkout of `future-agi/omega`, you can also run the package retry suite with `pnpm --filter @future-agi/omega-core test`.'
  },
  // How-to: evaluate-answer-correctness-and-guidelines public imports & helper
  {
    slug: 'how-to/production/evaluate-answer-correctness-and-guidelines',
    optional: true,
    replace: '    const correctness = await evaluateCorrectness({',
    with: '    import { createCorrectnessScorer, evaluateCorrectness, evaluateGuidelines, type ModelProvider } from "@future-agi/omega-core";\n\n    // Replace scriptedJudge with createProviderFromModel("openai:gpt-4o-mini") for live grading.\n    const scriptedJudge = (reply: string): ModelProvider => ({\n      id: "scripted-judge",\n      generate: async () => ({ text: reply, finishReason: "stop" })\n    });\n\n    const correctness = await evaluateCorrectness({'
  },
  {
    slug: 'how-to/production/evaluate-answer-correctness-and-guidelines',
    optional: true,
    replace: 'Run the tests that cover both examples:\n\n```bash\npnpm --filter ./packages/core exec vitest run src/answer-correctness-evaluators.test.ts\n```',
    with: 'Save the snippet as `grade-answer.ts` in a project with `@future-agi/omega-core` installed and run:\n\n```bash\nnode --import tsx grade-answer.ts\n```\n\nIn a source checkout of `future-agi/omega`, run the unit suite with `pnpm --filter @future-agi/omega-core test`.'
  },
  // How-to: trace-your-own-functions runnable step + link Python guide
  {
    slug: 'how-to/observability/trace-your-own-functions',
    optional: true,
    replace: '### 2. Run it\n\nOutput (checked in CI):',
    with: '### 2. Run it\n\nSave the snippet as `trace-functions.ts` with `@future-agi/omega-core` installed and execute it:\n\n```bash\nnode --import tsx trace-functions.ts\n```\n\nOutput (checked in CI):'
  },
  {
    slug: 'how-to/observability/trace-your-own-functions',
    optional: true,
    replace: "- Python has no in-process tracing: `omega_client` reads a deployed agent's runs and does not run code of its own.",
    with: '- For Python in-process tracing (`set_trace_sink`, `trace_sink`, `FileTraceSink`), see [Trace your own Python functions](/docs/omega/how-to/observability/trace-your-own-python-functions).'
  },
  // How-to: add-custom-routes minimal handler & curl check
  {
    slug: 'how-to/deploy/add-custom-routes',
    optional: true,
    replace: '1. Export your Fetch handler from its module.',
    with: '1. Export your Fetch handler from its module (for example `./billing.mjs`):\n\n```js\nexport async function fetch(request) {\n  const url = new URL(request.url);\n  return Response.json({ ok: true, path: url.pathname, query: url.search });\n}\n```'
  },
  {
    slug: 'how-to/deploy/add-custom-routes',
    optional: true,
    replace: 'The `/apps/billing/` prefix matches `/apps/billing`, `/apps/billing/` and its subpaths, but not `/apps/billing-extra`.',
    with: 'The `/apps/billing/` prefix matches `/apps/billing`, `/apps/billing/` and its subpaths, but not `/apps/billing-extra`:\n\n```bash\ncurl -sS -H "Authorization: Bearer $OMEGA_TOKEN" \\\n  "http://127.0.0.1:4100/apps/billing/summary?period=month"\n```'
  },
  // How-to: notify-when-a-run-finishes verification command
  {
    slug: 'how-to/deploy/notify-when-a-run-finishes',
    optional: true,
    replace: 'A run that fails reaches your receiver as a signed `run.failed` callback carrying your fixed header.',
    with: 'Start your server with `omega serve`, submit a run with `webhook` set to an allowlisted HTTPS receiver, or run the checked-in webhook verification test in an Omega checkout (`node --import tsx --test examples/docs/how-to/deploy/run-webhooks.test.ts`). A run that fails reaches your receiver as a signed `run.failed` callback carrying your fixed header.'
  },
  // How-to: retrieval loaders cross-link Gateway Connections
  {
    slug: 'how-to/retrieval/load-documents-from-google-drive-notion-github-and-sharepoint',
    optional: true,
    replace: 'The loaders sit on top of the native connectors, so they take the connector\'s connection options (`token`, `accessToken`, `getAccessToken`, `baseUrl`, `fetch`) and copy no HTTP or sign-in code.',
    with: 'The loaders sit on top of the native connectors, so they take the connector\'s connection options (`token`, `accessToken`, `getAccessToken`, `baseUrl`, `fetch`) and copy no HTTP or sign-in code. For multi-user or production deployments on Future AGI Cloud, prefer centrally managed OAuth connections via **Gateway → Connectors** (`createGatewayClient` and `createConnectorMcpBundle` in [Virtual MCP & Connectors](/docs/omega/guides/virtual-mcp-and-connectors)) instead of embedding raw tokens in application code.'
  },
  // Hub serve flag sync rule
  {
    slug: HUB_GUIDE,
    optional: true,
    replace: 'Run it with --serve',
    with: 'Run it with `omega hub run cafe-chat-page -- --serve`'
  }
];

/** The page text with this site's notes applied; `stats.siteNotes` records what fired. */
export function applySiteNotes(slug, text, stats, options = {}) {
  let out = slug === 'how-to/tools/use-the-omega-hub' ? normalizeHubText(text, stats, options) : text;
  for (const note of NOTES.filter((candidate) => candidate.slug === slug)) {
    const anchors = [note.replace ?? note.before].flat();
    const anchor = anchors.find((candidate) => out.includes(candidate));
    if (anchor === undefined) {
      if (!note.optional) stats.siteNotes.missing.push(slug);
      continue;
    }
    const at = out.indexOf(anchor);
    if (note.replace) {
      out = note.all ? out.replaceAll(anchor, note.with) : out.replace(anchor, note.with);
    } else {
      out = `${out.slice(0, at)}${note.insert}\n${out.slice(at)}`;
    }
    stats.siteNotes.applied.push(slug);
  }
  // Normalize checkout-only CLI invocations and clarify npm install vs source-checkout test checks
  if (slug !== 'get-started/installation' && slug !== 'contributing/index' && !slug.startsWith('contributing/')) {
    out = out.replace(/\bnode packages\/cli\/dist\/index\.js\b/g, 'omega');
    out = out.replace(
      /^- A built checkout \(`pnpm install && pnpm build`[^)]*\)/gm,
      (line) =>
        line.replace(
          'A built checkout (',
          'Omega CLI & packages installed from npm (`npm i -g @future-agi/omega`, `npm install @future-agi/omega-core`), or a built checkout of `https://github.com/future-agi/omega` ('
        )
    );
    out = out.replace(
      /^(## Check that it works\s*\n)(?![\s\S]{0,160}source checkout)([\s\S]*?examples\/docs\/_shared\/preload\.ts)/m,
      '$1\n<Note title="Repository verification command">\nThe command below runs the checked-in test harness from a source checkout of `https://github.com/future-agi/omega`. In your own project, install `@future-agi/omega-core` (and `@future-agi/omega`) from npm and run your script directly with `node --import tsx <your-file>.ts`.\n</Note>\n\n$2'
    );
  }
  const landing = slug === 'deploy/index'
    ? [sitePolicy.texts['hosted-client-heading'], sitePolicy.texts['hosted-client-body']]
    : slug === 'integrations/index' ? ['Python', sitePolicy.texts['python-notice']] : null;
  if (landing) {
    const section = `## ${landing[0]}\n\n${landing[1]}`;
    const heading = new RegExp(`^## ${landing[0]}\\s*\n[\\s\\S]*?(?=^## |$(?![\\s\\S]))`, 'm');
    out = heading.test(out) ? out.replace(heading, section + '\n\n') : out.trimEnd() + '\n\n' + section;
    out = out.trimEnd();
    stats.siteNotes.applied.push(slug);
  }
  // Replace stale pre-publish receipt disclaimers on published v1.0.1 reference pages
  if (slug === 'reference/index' || slug === 'reference/sdk-api' || slug.startsWith('reference/packages/')) {
    out = out.replace(
      /This checkout has no publication receipt for (?:it|them); see \[Installation\]\(\/docs\/omega\/get-started\/installation\) for installation instructions\./g,
      'Install published `@future-agi/omega*` packages from npm or build from source as shown in [Installation](/docs/omega/get-started/installation).'
    );
    out = out.replace(
      /This checkout has no publication receipt for either of them\./g,
      'Both packages are published on npm at `v1.0.1` (`npm install @future-agi/omega-sdk @future-agi/omega-core`).'
    );
  }
  // Move maintainer-only OMEGA_DOCS_LIVE harness commands out of public docs into contributor docs pointer
  if (!slug.startsWith('contributing/')) {
    out = out
      .split('\n')
      .map((line) =>
        line.includes('OMEGA_DOCS_LIVE')
          ? 'Live model integration tests for this page are maintained in the Omega repository; see [Docs quality](/docs/omega/contributing/docs-quality) for contributor verification steps.'
          : line.replace(/;\s*that run has not been recorded/g, '')
      )
      .join('\n');
  }
  // Strip internal tracker parentheticals and normalize public prose labels outside code fences/inline code
  out = normalizePublicProse(out);
  return out;
}

function normalizeProseSegment(segment) {
  let s = segment;
  s = s.replace(/\s*\(OME-\d+\)/g, '');
  s = s.replace(/\bNot tested\b/g, 'Not verified in CI');
  s = s.replace(/\bnot tested\b/g, 'not verified in CI');
  s = s.replace(/\bAlpha parity\b/g, 'Parity mode');
  s = s.replace(/\balpha-parity\b/g, 'parity-mode');
  s = s.replace(/\bprivate-alpha\b/g, 'private-preview');
  s = s.replace(/\ban alpha version\b/gi, 'an experimental version');
  s = s.replace(/\balpha (runtime|composition|receipt|surface|product|parity)\b/gi, 'experimental $1');
  s = s.replace(/(?<!\bAleph )\balpha\b/gi, 'experimental');
  return s;
}

export function normalizeFrontmatterProse(text) {
  return String(text)
    .replace(/\s*\(OME-\d+\)/g, '')
    .replace(/\bNot tested\b/g, 'Not verified in CI')
    .replace(/\bnot tested\b/g, 'not verified in CI')
    .replace(/(?<!\bAleph )\balpha\b/gi, 'experimental')
    .replace(/at version 0\.1\.0\./g, 'at version 1.0.1.');
}

function normalizePublicProse(text) {
  const lines = text.split('\n');
  let fence = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const m = /^\s*(```|~~~)/.exec(line);
    if (m) {
      fence = fence ? null : m[1];
      continue;
    }
    if (fence) continue;
    // Split on inline code spans (`...`) and only normalize prose segments
    const parts = line.split(/(`+[^`]*`+)/g);
    for (let j = 0; j < parts.length; j += 2) {
      parts[j] = normalizeProseSegment(parts[j]);
    }
    lines[i] = parts.join('');
  }
  return lines.join('\n');
}

const DIRECTIVES = {
  tabs: /^\s*<!--\s*tabs(\s+[^>]*?)?\s*-->\s*$/,
  cards: /^\s*<!--\s*cards(\s+[^>]*?)?\s*-->\s*$/,
  steps: /^\s*<!--\s*steps\s*-->\s*$/,
  hero: /^\s*<!--\s*hero\s*-->\s*$/
};

/** How many of each container directive a page's source holds, outside fenced code. */
function sourceContainers(text) {
  const counts = { tabs: 0, cards: 0, steps: 0, hero: 0 };
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  scanOutsideFences(lines, 0, lines.length, (index, line) => {
    for (const [name, pattern] of Object.entries(DIRECTIVES)) if (pattern.test(line)) counts[name] += 1;
    return false;
  });
  return counts;
}

const count = (text, pattern) => (text.match(pattern) ?? []).length;

/**
 * Null when the converted `body` has a component for every container in the page's
 * `source`, else what is missing ("2 tab groups in the source, 0 here").
 */
export function structureCheck(source, body) {
  if (!source) return null;
  const wanted = sourceContainers(source);
  const found = {
    tabs: count(body, /^<(Tabs|CodeGroup)\s/gm),
    cards: count(body, /^<CardGroup\s/gm),
    steps: count(body, /^<Steps>/gm)
  };
  const missing = [];
  if (found.tabs < wanted.tabs) missing.push(`${wanted.tabs} tab group(s) in the source, ${found.tabs} here`);
  if (found.cards < wanted.cards + wanted.hero) missing.push(`${wanted.cards + wanted.hero} card grid(s) or hero(es) in the source, ${found.cards} here`);
  if (found.steps < wanted.steps) missing.push(`${wanted.steps} step list(s) in the source, ${found.steps} here`);
  return missing.length > 0 ? missing.join('; ') : null;
}
