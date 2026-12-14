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

/** The Omega release the site documents, as `omega --version` prints it. */
export const OMEGA_CURRENT_VERSION = '1.0.1';

const HOSTED_LEAD_OLD = "Run an agent's commands and files on a machine that Daytona or E2B hosts,";
const HOSTED_LEAD_NEW = "Run an agent's commands and files on a machine that Daytona, E2B, Modal or an Omega sandbox server hosts,";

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
  // Current-version lines: the v1.0.1 source still types `1.0.0` (or `0.1.0`).
  // Optional, because the Omega source now states them with a release version token, which
  // syncs as plain text.
  ...[
    ['index', 'The source tree builds version `1.0.0`, which'],
    ['help/faq', 'under the `@future-agi` scope, each at `1.0.0`.'],
    ...['from-crewai', 'from-genkit', 'from-google-adk', 'from-langchain', 'from-langgraph-persistence', 'from-langgraph']
      .map((guide) => [`get-started/migrate/${guide}`, "Omega's packages are version `1.0.0`"]),
    ...['from-mastra', 'from-openai-agents-sdk', 'from-vercel-ai-sdk']
      .map((guide) => [`get-started/migrate/${guide}`, "Omega's packages are version `0.1.0`"])
  ].map(([slug, replace]) => ({
    slug,
    optional: true,
    replace,
    with: replace.replace(/`\d+\.\d+\.\d+`/, `\`${OMEGA_CURRENT_VERSION}\``)
  })),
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
  // Built-in model list pricing in v1.0.1 covers mainstream Vertex, OpenAI, Anthropic, Gemini, DeepSeek, and OpenRouter models
  {
    slug: 'components/models-and-providers',
    optional: true,
    replace:
      "// Your vendor's price per million tokens. Omega has built-in prices only for Vertex AI, so a\n" +
      "// budget on any other vendor needs this entry. A price above the real one makes the cap stricter.",
    with:
      "// Your vendor's price per million tokens. Omega includes built-in prices for mainstream\n" +
      "// Vertex, OpenAI (including openai:gpt-4o-mini), Anthropic, Gemini, DeepSeek, and OpenRouter\n" +
      "// models; passing priceTable overrides them, and a higher rate makes the cap stricter."
  },
  {
    slug: 'components/models-and-providers',
    optional: true,
    replace:
      "1. At most 5 US cents for the run, priced from the entry for the provider's id. Without that entry, the budget refuses the first call before it is sent.",
    with:
      "1. At most 5 US cents for the run, priced from the `priceTable` entry for the provider's id (when you pass `priceTable`, it overrides built-in list prices and refuses any model missing from your table before dispatch; without `priceTable`, Omega uses built-in prices for covered models such as `openai:gpt-4o-mini` and refuses only unpriced models)."
  },
  {
    slug: 'components/models-and-providers',
    optional: true,
    replace:
      "- A budget prices each call by the provider's id, so a paid provider needs a `priceTable` entry. With no `priceTable`, built-in prices cover `vertex:gemini-3.5-flash` (any location) and `vertex-maas:zai-org/glm-5-maas` (global only).",
    with:
      "- A budget prices each call by the provider's id. With no `priceTable`, built-in prices cover `vertex:gemini-3.5-flash`, `vertex:gemini-4`, `vertex-maas:zai-org/glm-5-maas` (global only), and mainstream OpenAI (including `openai:gpt-4o-mini`), Anthropic, Google Gemini API, DeepSeek, and OpenRouter models; any unpriced or custom model needs a `priceTable` entry, and an explicit `priceTable` replaces the built-in table."
  },
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace:
      "// Your vendor's price per million tokens. Omega has built-in prices only for Vertex AI, so a\n" +
      "// budget on any other vendor needs this entry. A price above the real one makes the cap stricter.",
    with:
      "// Your vendor's price per million tokens. Omega includes built-in prices for mainstream\n" +
      "// Vertex, OpenAI (including openai:gpt-4o-mini), Anthropic, Gemini, DeepSeek, and OpenRouter\n" +
      "// models; passing priceTable overrides them, and a higher rate makes the cap stricter."
  },
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace:
      "Built-in prices cover only Vertex AI Gemini 3.5 Flash and, on its global route, GLM-5 on Vertex AI model-as-a-service (`packages/core/src/spend-budget.ts:107-108`, `packages/core/src/model-list-prices.ts:119-126`).",
    with:
      "Built-in prices cover Vertex AI (`vertex:gemini-3.5-flash`, `vertex:gemini-4`, and global `vertex-maas:zai-org/glm-5-maas`) and mainstream OpenAI (including `openai:gpt-4o-mini`), Anthropic, Google Gemini API, DeepSeek, and OpenRouter models (`packages/core/src/spend-budget.ts:107-127`, `packages/core/src/model-list-prices.ts:81,112-230`)."
  },
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace:
      "Omega's built-in prices cover only Vertex AI Gemini 3.5 Flash and, on its global route, GLM-5 on Vertex AI model-as-a-service (`vertex-maas:zai-org/glm-5-maas`), so every other model needs an entry.",
    with:
      "Omega's built-in prices cover Vertex AI (`vertex:gemini-3.5-flash`, `vertex:gemini-4`, and global `vertex-maas:zai-org/glm-5-maas`) and mainstream OpenAI (including `openai:gpt-4o-mini`), Anthropic, Google Gemini API, DeepSeek, and OpenRouter models, so only unpriced or custom models need an entry when `priceTable` is omitted."
  },
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace:
      "- A budget on a vendor model needs a price table, because Omega ships prices only for Vertex AI.",
    with:
      "- A budget on an unlisted/custom model (or when using a custom `priceTable`) needs a `priceTable` entry; mainstream Vertex, OpenAI (including `openai:gpt-4o-mini`), Anthropic, Gemini, DeepSeek, and OpenRouter models have built-in list prices."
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
  // Checkout-only walkthroughs and checkout-built launcher clarifications
  {
    slug: 'components/omega-agents-operations',
    optional: true,
    before: 'For `omega dev`, install checkout dependencies',
    insert: [
      '<Note title="From a source checkout (contributors)">',
      '',
      'The walkthrough below creates `packages/studio/local-helper/` inside a built checkout of `https://github.com/future-agi/omega`. If you installed the CLI from npm (`npm i -g @future-agi/omega`), run `omega init my-agent && cd my-agent && omega dev` in any standalone directory instead.',
      '',
      '</Note>',
      ''
    ].join('\n')
  },
  {
    slug: 'chat/approvals-and-safety',
    optional: true,
    before: '<CodeBlock title={"examples/docs/chat/ch1/release-session.ts"}',
    insert: [
      '<Note title="From a source checkout (contributors)">',
      '',
      'This script imports the repository test helper `./drive-chat.ts` from `examples/docs/chat/ch1/` inside a built checkout of `https://github.com/future-agi/omega`.',
      '',
      '</Note>',
      ''
    ].join('\n')
  },
  {
    slug: 'deploy/python-agent',
    optional: true,
    replace: 'The launcher path is inside the Core runtime image, not on your host.',
    with: 'The `/srv/omega/node_modules/@omega/studio-adapter-bridge/dist/runtimes.js` launcher path applies to a **checkout-built** Core runtime image (built from an Omega source checkout), not on your host.'
  },
  {
    slug: 'deploy/any-language',
    optional: true,
    replace: 'Configure the installed launcher explicitly in `omega.studio.json`.',
    with: 'For a **checkout-built** Core runtime image (built from an Omega source checkout), configure the launcher explicitly in `omega.studio.json`.'
  },
  {
    slug: 'deploy/frameworks/pydantic-ai',
    optional: true,
    replace: [
      'Its launcher is the installed\n`packages/studio-adapter-bridge/dist/runtimes.js`, run with Node from the project',
      'Its launcher is the installed `packages/studio-adapter-bridge/dist/runtimes.js`, run with Node from the project'
    ],
    with: 'In an Omega source checkout, its launcher is the checkout-built\n`packages/studio-adapter-bridge/dist/runtimes.js`, run with Node from the project'
  },
  {
    slug: 'deploy/python-client-reference',
    optional: true,
    replace: "Install the client's `langgraph` extra, then create it",
    with: 'Install the client\'s `langgraph` extra (`pip install "omega-client[langgraph]"`), then create it'
  },
  {
    slug: 'how-to/production/gate-a-release-in-ci',
    optional: true,
    replace: '`omega eval` exits 1 on a failed suite: `packages/cli/src/cli-main.ts:6194`.',
    with: '`omega eval` exits 1 on a failed suite: `packages/cli/src/cli-main.ts:6158` (`packages/cli/src/eval-ci-gate.ts:239`).'
  },
  {
    slug: 'reference/cli/workflow',
    optional: true,
    replace: '`approve`: `packages/cli/src/cli-main.ts:5028-5186`; `expire`: `packages/cli/src/cli-main.ts:5331-5374`. `resume`: `packages/cli/src/cli-main.ts:5203-5329`',
    with: '`approve`: `packages/cli/src/cli-main.ts:5032-5186`; `expire`: `packages/cli/src/cli-main.ts:5335-5374`. `resume`: `packages/cli/src/cli-main.ts:5207-5329`'
  },
  {
    slug: 'integrations/tools/computer-use-streaming',
    optional: true,
    before: '## Decide each action',
    insert: [
      '<Note title="Checkout-only package">',
      '',
      'The types and helpers used in the excerpts below (`ComputerUsePolicy`, `ComputerAction`, `anthropicComputerTool`, `parseGeminiComputerCall`, `runAnthropicComputerUse`) are imported from `@omega/computer-use-provider` (checkout-only workspace package in `packages/computer-use-provider`).',
      '',
      '</Note>',
      ''
    ].join('\n')
  },
  // Managed sandbox providers: the release package also ships Modal and Omega sandbox server
  // providers (packages/sandbox-hosted-provider/src/index.ts, register-extended.ts at v1.0.1),
  // while the source pages still name only Daytona and E2B.
  {
    slug: 'integrations/tools/sandboxes',
    optional: true,
    replace: '- **Run on Daytona or E2B:** [Managed sandboxes](/docs/omega/integrations/tools/hosted-sandboxes). **Wrap another service, such as Modal:** [Bring your own backend](#bring-your-own-backend).',
    with: '- **Run on Daytona, E2B, Modal or an Omega sandbox server:** [Managed sandboxes](/docs/omega/integrations/tools/hosted-sandboxes). **Wrap any other service:** [Bring your own backend](#bring-your-own-backend).'
  },
  {
    slug: 'integrations/tools/sandboxes',
    optional: true,
    replace: '- **Expecting a ready adapter for a managed service besides Daytona and E2B:**',
    with: '- **Expecting a ready adapter for a managed service besides Daytona, E2B, Modal and an Omega sandbox server:**'
  },
  {
    slug: 'integrations/tools/sandboxes',
    optional: true,
    replace: 'an SDK program calls `registerHostedSandboxProviders()`.',
    with: 'an SDK program calls `registerHostedSandboxProviders()`, or `registerExtendedHostedSandboxProviders()` to add `modal` and `omega`.'
  },
  {
    slug: 'integrations/tools/sandboxes',
    optional: true,
    replace: '- Only Daytona and E2B ship as managed providers (',
    with: '- Four managed providers ship: Daytona, E2B, Modal and an Omega sandbox server ('
  },
  {
    slug: 'integrations/tools/hosted-sandboxes',
    optional: true,
    replace: HOSTED_LEAD_OLD,
    with: HOSTED_LEAD_NEW
  },
  {
    slug: 'integrations/tools/hosted-sandboxes',
    optional: true,
    before: '## Check a service with the kit',
    insert: [
      '## Modal and Omega sandbox servers',
      '',
      'The examples on this page use Daytona and E2B. The same package also ships a Modal provider and a provider for an Omega sandbox server. Both implement the same `SandboxProvider` contract as the Daytona and E2B providers.',
      '',
      '| | Modal | Omega sandbox server |',
      '| --- | --- | --- |',
      '| Provider | `createModalSandboxProvider(options)` | `createOmegaHostedSandboxProvider(options)` |',
      '| Agent-tool `Sandbox` | `createModalSandbox(options)` | `createOmegaHostedSandbox(options)` |',
      '| Key | `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET`, or the `tokenId` and `tokenSecret` options | `FUTUREAGI_OMEGA_API_KEY` (a self-hosted Omega EE server), or `FI_API_KEY` and `FI_SECRET_KEY`; or the `apiKey`, `fiApiKey` and `fiSecretKey` options |',
      '| Endpoint | `MODAL_API_URL` or the `apiUrl` option, default `https://api.modal.com` | `OMEGA_SANDBOX_API_URL`, `OMEGA_BASE_URL` or the `apiUrl` option; required, there is no default |',
      '| Provider name in a spec | `modal` | `omega` |',
      '',
      '```ts',
      'import { createModalSandboxProvider, createOmegaHostedSandboxProvider } from "@future-agi/omega-sandbox-hosted-provider";',
      '',
      'const modal = createModalSandboxProvider();      // reads MODAL_TOKEN_ID and MODAL_TOKEN_SECRET',
      'const omega = createOmegaHostedSandboxProvider(); // reads FUTUREAGI_OMEGA_API_KEY and OMEGA_BASE_URL',
      '```',
      '',
      'To use them from a spec with `mode: "remote"`, call `registerExtendedHostedSandboxProviders()`, which registers `omega`, `modal`, `e2b` and `daytona`, or `registerModalSandboxProvider()` or `registerOmegaHostedSandboxProvider()` for one of them. Hosted [Sandboxes](/docs/product/sandboxes) is coming soon to Future AGI Cloud; until then, point the Omega provider at your own Omega sandbox server.',
      ''
    ].join('\n')
  }
];

/** Frontmatter descriptions come from the source lead, before the body notes run. */
const DESCRIPTION_NOTES = {
  'integrations/tools/hosted-sandboxes': [[HOSTED_LEAD_OLD, HOSTED_LEAD_NEW]]
};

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
      /^- A built checkout:\s*(`pnpm install && pnpm build`[^\n]*)$/gm,
      '- Omega CLI & packages installed from npm (`npm i -g @future-agi/omega`, `npm install @future-agi/omega-core`), or a built checkout of `https://github.com/future-agi/omega`: $1'
    );
    out = out.replace(
      /^(## Check that it works\s*\n)(?![\s\S]{0,160}source checkout)([\s\S]*?examples\/docs\/_shared\/preload\.ts)/m,
      '$1\n<Note title="Repository verification command">\nThe command below runs the checked-in test harness from a source checkout of `https://github.com/future-agi/omega`. In your own project, install `@future-agi/omega-core` (and `@future-agi/omega`) from npm and run your script directly with `node --import tsx <your-file>.ts`.\n</Note>\n\n$2'
    );
    // Label any remaining unlabelled preload.ts or packages/*/dist commands (fenced or standalone inline)
    const CHECKOUT_LABEL = '<Note title="From a source checkout (contributors)">\nThis command runs from a built source checkout of `https://github.com/future-agi/omega` (`pnpm install && pnpm build`). In a standalone npm project, install `@future-agi/omega-core` (and `@future-agi/omega`) from npm and run your script directly.\n</Note>\n\n';
    const hasRecentCheckoutLabel = (text, index) => {
      const lookback = text.slice(Math.max(0, index - 650), index);
      return /Repository verification command|From a source checkout|checkout-only|built checkout/i.test(lookback);
    };
    out = out.replace(/(^```[^\n]*\n[\s\S]*?^```)/gm, (block, _m, offset) => {
      if (!/examples\/docs\/_shared\/preload\.ts|\bnode\s+packages\/[a-z0-9-]+\/dist\//.test(block)) return block;
      if (hasRecentCheckoutLabel(out, offset)) return block;
      return CHECKOUT_LABEL + block;
    });
    out = out.replace(/^(`node\s+--import\s+tsx\s+--import\s+\.\/examples\/docs\/_shared\/preload\.ts[^`\n]*`)$/gm, (line, _m, offset) => {
      if (hasRecentCheckoutLabel(out, offset)) return line;
      return CHECKOUT_LABEL + line;
    });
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

export function normalizeFrontmatterProse(text, slug) {
  let out = String(text);
  for (const [from, to] of DESCRIPTION_NOTES[slug] ?? []) out = out.replace(from, to);
  return out
    .replace(/\s*\(OME-\d+\)/g, '')
    .replace(/\bNot tested\b/g, 'Not verified in CI')
    .replace(/\bnot tested\b/g, 'not verified in CI')
    .replace(/(?<!\bAleph )\balpha\b/gi, 'experimental');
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
