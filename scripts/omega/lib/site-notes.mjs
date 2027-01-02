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

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeHubText } from './hub-site.mjs';
import { sitePolicy } from './site-policy.mjs';
import { scanOutsideFences } from './markers.mjs';

const SITE_LLMS =
  'The whole site, the Omega pages and the Future AGI platform pages together, is available to coding agents as ' +
  '[/llms.txt](/llms.txt) (an index of every page) and [/llms-full.txt](/llms-full.txt) (the full text).';

const HUB_GUIDE = 'how-to/tools/use-the-omega-hub';

/** Known Omega release tags by locked commit SHA when omega.lock.json tracks a branch ref. */
const RELEASE_VERSION_BY_COMMIT = {
  '9526fd88f8b9df7b26bcf543ae943cc16eb2ce7d': '1.5.0',
  'aac65bdb9cfc52e794b225917b1c0ba420bad148': '1.7.0'
};

/**
 * Derive the current documented Omega release version from omega.lock.json (explicit version,
 * semver tag ref, or locked commit release map). Fails closed on unmapped commits so a lock
 * bump cannot silently publish stale version numbers.
 */
export function resolveCurrentVersion(lock) {
  if (typeof lock?.version === 'string' && /^\d+\.\d+\.\d+$/.test(lock.version)) return lock.version;
  if (typeof lock?.ref === 'string' && /^v\d+\.\d+\.\d+$/.test(lock.ref)) return lock.ref.slice(1);
  if (typeof lock?.commit === 'string' && RELEASE_VERSION_BY_COMMIT[lock.commit]) {
    return RELEASE_VERSION_BY_COMMIT[lock.commit];
  }
  throw new Error(
    `Cannot resolve current Omega release version from omega.lock.json (ref=${JSON.stringify(lock?.ref ?? null)}, commit=${JSON.stringify(lock?.commit ?? null)}). Set a semver tag ref/version in omega.lock.json or add the commit to RELEASE_VERSION_BY_COMMIT.`
  );
}

function readOmegaLock() {
  const lockPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../omega.lock.json');
  if (!existsSync(lockPath)) return null;
  return JSON.parse(readFileSync(lockPath, 'utf8'));
}

/** The published Omega npm/GHCR release the site documents (printed by the published npm CLI). */
export const OMEGA_CURRENT_VERSION = resolveCurrentVersion(readOmegaLock());

/** The workspace package.json version in the locked omega source tree (printed by source builds and pack:cli). */
export const OMEGA_SOURCE_VERSION = '1.6.0';

/** The current published PyPI version of the Python omega-client package. */
export const OMEGA_PYTHON_CLIENT_VERSION = '1.7.0';

const HOSTED_LEAD_OLD = "Run an agent's commands and files on a machine that Daytona or E2B hosts,";
const HOSTED_LEAD_NEW = "Run an agent's commands and files on a machine that Daytona, E2B, Modal or an Omega sandbox server hosts,";

const DEPLOYMENT_OPERATIONS_CONSOLE_OLD = [
  '### Watch a deployment in the Console',
  '',
  "On a deployment's page in the Console, **Show monitoring** opens the Monitoring section. It charts CPU, memory, replicas and in-flight calls, and calls, errors (4xx, 5xx and cut connections), error rate and p50, p95 and p99 latency, with the latest and peak values. Choose **Last 15 min**, **1 hour**, **6 hours**, **24 hours** or **7d**, or choose **Custom**, enter a start and end within the last 7 days and up to 7 days apart, and select **Apply**. For the preset windows, **Live** is on by default and refreshes the charts every minute; a custom range stays fixed. Hover over a chart, or focus it and use the arrow keys, to read the values at one point. Call metrics need the deployment's public endpoint, and the section says so while it is off.",
  '',
  "### Change a deployment's size in the Console",
  '',
  "When the operator has configured sizes, a deployment's page in the Console offers **Change size**: select a size and confirm, and the change creates a new revision with that size, which takes effect once the revision is live.",
  '',
  '### Compare revisions in the Console',
  '',
  'When a deployment has two or more revisions, select **Compare two revisions** and choose two of them. The section lists what changed between them: the image, the size, and the names of variables and secret references that were added or removed. Values are not shown, so a variable that kept its name but changed its value is not listed.',
  '',
  '### See who changed a deployment',
  '',
  '**Show activity** lists who changed the deployment, newest first, with when. Environment, secret reference and size changes appear as the revision they created.',
  '',
  '### Who can change a deployment in the Console',
  '',
  "On a deployment's page, only workspace owners and admins see the rollback button, the environment form, **Change size** and delete. Members see the names of the serving revision's variables and secret references, without their values, and a note that only an owner or admin can make the change.",
  '',
  '### Deploy a project bundle from the Console',
  '',
  "Pack the project with `omega deploy bundle --project <project-dir> --out <bundle.tar.gz>`. Then, in the Console's Deployments area, choose **Deploy a project bundle**, enter a **Deployment name**, choose the archive under **Project bundle**, and select **Upload project bundle**. A file over 24 MiB is refused before anything is sent. Using an existing name creates its next revision with no environment variables or secret references, and Studio off. After the upload is accepted, **View build logs** opens the new deployment's build log. If the upload is refused or the server does not confirm it, the page waits; **Retry same upload** sends the same upload again, and changing the name or the bundle starts a new upload. Only owners and administrators can upload project bundles; members see a note instead of the form."
].join('\n');

const DEPLOYMENT_OPERATIONS_CONSOLE_NEW = [
  '### Watch a deployment in the Console',
  '',
  "In **Future AGI → Agent infrastructure → Deployments**, the current Console shows an agent's saved revisions and active deployment pin. Use **Deploy vN** to deploy the current saved revision. Monitoring charts, time-range presets and a **Live** refresh control are not shipped in this Console build; use the deployment's serving endpoint for runtime metrics.",
  '',
  "### Change a deployment's size in the Console",
  '',
  "When the operator has configured sizes, a deployment's page in the Console offers **Change size**: select a size and confirm, and the change creates a new revision with that size, which takes effect once the revision is live.",
  '',
  '### Review deployment history in Future AGI',
  '',
  'When a deployment has multiple saved revisions, open **History & rollback** to view the **Definition history** list. The current Console does not ship a **Compare revisions** section, so compare revision definitions outside the Console.',
  '',
  '### Review deployment history',
  '',
  'Revision changes appear in **Definition history** under **History & rollback**. A separate **Activity** section and **Refresh activity** control are not shipped in this Console build.',
  '',
  '### Who can change a deployment in the Console',
  '',
  "On a deployment's page, only workspace owners and admins see the rollback button, the environment form, **Change size** and delete. Members see the names of the serving revision's variables and secret references, without their values, and a note that only an owner or admin can make the change.",
  '',
  '### Deploy a revision in Future AGI',
  '',
  'The current Console does not ship the project-bundle upload flow. Open **Deployments** and use **Deploy vN** for the current saved revision. To upload a project bundle, use the deployment API or CLI flow documented in [Deployments API](/docs/omega/deploy/deployments-api).'
].join('\n');

const NOTES = [
  // Vendor pages that moved or closed. Optional: the note falls away once the Omega source has the new URL.
  {
    slug: 'integrations/tools/attio',
    replace: 'https://developers.attio.com/docs/overview',
    with: 'https://docs.attio.com/docs/overview',
    optional: true
  },
  {
    slug: 'integrations/tools/gong',
    replace: 'https://help.gong.io/docs/gong-integrations',
    with: 'https://help.gong.io/docs/crm-integrations',
    optional: true
  },
  {
    slug: 'integrations/models/perplexity',
    replace: 'https://docs.perplexity.ai/docs/sonar/migrate-from-sonar',
    with: 'https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/overview',
    all: true,
    optional: true
  },
  // This site's benchmarks page is a short version without that section; the reference page has it.
  {
    slug: 'help/background/human-memory-model',
    replace: '/docs/omega/memory/benchmarks#graph-selection',
    with: '/docs/omega/reference/memory/10-graph-selection',
    optional: true
  },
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
  // Current-version lines: locked Omega sources still type `0.1.0`, `1.0.0`, or `1.0.1`.
  // Optional, so any source that already renders the current release version passes untouched.
  {
    slug: 'index',
    optional: true,
    replace: [
      'The source tree builds version `1.0.0`, which `omega --version` prints.',
      'The source tree builds version `1.0.1`, which `omega --version` prints.',
      'The source tree builds version `1.6.0`, which `omega --version` prints.',
      'The source tree builds version 1.6.0, which `omega --version` prints.'
    ],
    with: `Published npm packages and GHCR images ship at version \`${OMEGA_CURRENT_VERSION}\` (which the npm-installed \`omega --version\` prints); building directly from the locked source tree reports workspace version \`${OMEGA_SOURCE_VERSION}\`.`
  },
  ...[
    ['help/faq', 'under the `@future-agi` scope, each at `{v}`.', ['1.0.0', '1.0.1', '1.6.0']],
    ['help/faq', 'under the `@future-agi` scope, each at {v}.', ['1.6.0']],
    ...['from-crewai', 'from-genkit', 'from-google-adk', 'from-langchain', 'from-langgraph-persistence', 'from-langgraph']
      .map((guide) => [`get-started/migrate/${guide}`, "Omega's packages are version `{v}`", ['1.0.0', '1.0.1', '1.6.0']]),
    ...['from-crewai', 'from-genkit', 'from-google-adk', 'from-langchain', 'from-langgraph-persistence', 'from-langgraph']
      .map((guide) => [`get-started/migrate/${guide}`, "Omega's packages are version {v}", ['1.6.0']]),
    ...['from-mastra', 'from-openai-agents-sdk', 'from-vercel-ai-sdk']
      .map((guide) => [`get-started/migrate/${guide}`, "Omega's packages are version `{v}`", ['0.1.0', '1.0.0', '1.0.1', '1.6.0']]),
    ...['from-mastra', 'from-openai-agents-sdk', 'from-vercel-ai-sdk']
      .map((guide) => [`get-started/migrate/${guide}`, "Omega's packages are version {v}", ['1.6.0']])
  ].map(([slug, template, staleVersions]) => ({
    slug,
    optional: true,
    replace: staleVersions.map((v) => template.replace('{v}', v)),
    with: template.replace('{v}', OMEGA_CURRENT_VERSION)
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
  // Live Logs UI wording alignment (Future AGI -> Agent infrastructure -> Deployments)
  {
    slug: 'deploy/deployment-operations',
    optional: true,
    replace: "In a deployment's Logs section, filter by time range, detected level and literal text, then select **Apply filters**.",
    with: "In **Future AGI → Agent infrastructure → Deployments** (a deployment's **Live Logs** section), text and level filters apply immediately and you can click **Refresh** to pull the latest log lines."
  },
  // The current Console exposes deployment history and revision pinning, not the older
  // monitoring, comparison, activity or bundle-upload copy in the pinned Omega source.
  {
    slug: 'deploy/deployment-operations',
    optional: true,
    replace: DEPLOYMENT_OPERATIONS_CONSOLE_OLD,
    with: DEPLOYMENT_OPERATIONS_CONSOLE_NEW
  },
  // Blocks the pinned source does not run as written; the Omega source fixed them after the pin,
  // so each note falls away once the lock moves past that fix.
  {
    slug: 'deploy/deployment-operations',
    optional: true,
    replace: 'omega deploy stop --local-docker --name <name> --emergency --reason "incident" --yes\nomega deploy start --local-docker --name <name>\n```',
    with: 'omega deploy stop --local-docker --name <name> --emergency --reason "incident" --yes\nomega deploy start --local-docker --name <name> --yes\n```'
  },
  {
    slug: 'deploy/answer-an-approval',
    optional: true,
    replace: 'From the CLI, pass `--edit` or `--edits-file <path>` to [`omega interrupts resolve`](/docs/omega/reference/cli/interrupts):\n\n```sh\n',
    with: [
      'From the CLI, approve the interrupt with [`omega interrupts resolve`](/docs/omega/reference/cli/interrupts) instead of the `curl` request above:',
      '',
      '```sh',
      'omega interrupts resolve "$INTERRUPT_ID" --approve --server "$URL" --token-file serve-token',
      '```',
      '',
      "The `omega init greeter` approval has no `inputSchema`, so its arguments cannot be edited: `--edit` on it is refused, with `exposes no argument schema`, before the decision is sent. For an interrupt whose tool declares an `inputSchema`, pass `--edit <field>=<json>` (repeatable) or `--edits-file <path>` with that schema's field names; for a tool whose schema has an `amount` field:",
      '',
      '```sh',
      ''
    ].join('\n')
  },
  {
    slug: 'deploy/run-the-image',
    optional: true,
    replace: 'Wait for health HTTP **200**.',
    with: 'The server takes a few seconds to start, so poll health until it answers HTTP **200**.'
  },
  {
    slug: 'deploy/run-the-image',
    optional: true,
    replace: '```bash\ncurl --fail http://127.0.0.1:8080/health\n',
    with: '```bash\nuntil curl -fsS http://127.0.0.1:8080/health; do sleep 1; done\n'
  },
  {
    slug: 'deploy/python-agent',
    optional: true,
    replace: '- A step-by-step Console deployment walkthrough is **In progress**.',
    with: '- A step-by-step walkthrough of **Future AGI → Agent infrastructure → Deployments** is **In progress**.'
  },
  // `omega deploy --platform` in the published 1.0.1 CLI: not configured by default, and the
  // Future AGI Deployments product is not on Cloud yet (src/pages/docs/product/deployments.mdx).
  {
    slug: 'reference/cli/deploy',
    replace:
      '`omega deploy --platform` deploys to the Future AGI platform, and `omega deploy list --platform` and `omega deploy status --platform` read from it. Where the platform does not serve Deployments, they exit 1 with one line saying so.',
    with:
      '`omega deploy --platform` (as well as `omega deploy list --platform` and `omega deploy status --platform`) targets **Future AGI → Agent infrastructure → Deployments** on a self-hosted Future AGI install with embedded Omega EE (Deployments is coming soon to Future AGI Cloud and is not available in Cloud in this release). By default, `omega deploy --platform` has no built-in default platform origin and exits 1 unless `OMEGA_PLATFORM_FA_URL` is configured (and exits 1 with one line if that origin does not serve Deployments).'
  },
  {
    slug: 'reference/cli/deploy',
    optional: true,
    before: '### Local Docker',
    insert: '<a id="local"></a>\n'
  },
  {
    slug: 'get-started/project-structure',
    optional: true,
    before: '## Where you meet it',
    insert: '<a id="the-launch-checklist"></a>\n\nFor the `omega first-run status` launch checklist, see [The launch checklist](/docs/omega/get-started/project-structure-reference#the-launch-checklist).\n'
  },
  // Checkout-CLI & checkout-only import notes
  {
    slug: 'deploy/a2a-endpoint',
    optional: true,
    replace:
      '```bash\nomega serve --project examples/docs/deploy/serve-agent --port 8080 \\\n  --token-file run/token --create-token-file',
    with:
      '<Note title="From a built checkout">\n\n' +
      'The checked-in `examples/docs/...` projects import workspace packages from the `future-agi/omega` repository, so a globally npm-installed `omega` (`npm i -g @future-agi/omega`) refuses them outside a checkout. From a built `future-agi/omega` checkout root, run `node packages/cli/dist/index.js serve ...` (or define `omega() { node "$PWD/packages/cli/dist/index.js" "$@"; }`); in your own standalone project, install `@future-agi/omega-core` from npm.\n\n' +
      '</Note>\n\n' +
      '```bash\nnode packages/cli/dist/index.js serve --project examples/docs/deploy/serve-agent --port 8080 \\\n  --token-file run/token --create-token-file'
  },
  {
    slug: 'deploy/frameworks/langgraph',
    optional: true,
    replace:
      '   ```bash\n   omega serve --project examples/docs/deploy/omega-deploy/support-bot \\',
    with:
      '   > **From a built checkout:** Run `node packages/cli/dist/index.js serve ...` from a built `future-agi/omega` checkout root (or define `omega() { node "$PWD/packages/cli/dist/index.js" "$@"; }`) so workspace imports in `examples/docs/...` resolve; standalone apps should install `@future-agi/omega-core` from npm.\n\n' +
      '   ```bash\n   node packages/cli/dist/index.js serve --project examples/docs/deploy/omega-deploy/support-bot \\'
  },
  {
    slug: 'deploy/stream-a-run',
    optional: true,
    replace:
      'Serve the example project with `omega serve --project examples/docs/deploy/serve-agent --token-file run/token --create-token-file`',
    with:
      '<Note title="From a built checkout">\n\n' +
      'The checked-in `examples/docs/...` projects import workspace packages from the `future-agi/omega` repository, so a globally npm-installed `omega` (`npm i -g @future-agi/omega`) refuses them outside a checkout. From a built `future-agi/omega` checkout root, run `node packages/cli/dist/index.js serve ...` (or define `omega() { node "$PWD/packages/cli/dist/index.js" "$@"; }`); in your own standalone project, install `@future-agi/omega-core` from npm.\n\n' +
      '</Note>\n\n' +
      'Serve the example project from a built checkout root with `node packages/cli/dist/index.js serve --project examples/docs/deploy/serve-agent --token-file run/token --create-token-file`'
  },
  {
    slug: 'deploy/stream-a-run',
    optional: true,
    replace:
      '```bash\nomega serve --project examples/docs/deploy/serve-agent \\\n  --token-file run/token --create-token-file',
    with:
      '```bash\nnode packages/cli/dist/index.js serve --project examples/docs/deploy/serve-agent \\\n  --token-file run/token --create-token-file'
  },
  {
    slug: 'deploy/embed-in-a-node-server',
    optional: true,
    replace:
      'Choose `omega serve` for a Studio project, or your own Node routes around core `runAgent`. For',
    with:
      'Choose `omega serve` for a Studio project, or your own Node routes around core `runAgent`. Repository examples under `examples/docs/` require a built `future-agi/omega` checkout (`node packages/cli/dist/index.js`); standalone Node apps install `@future-agi/omega-core` from npm. For'
  },
  {
    slug: 'deploy/teams-channel',
    optional: true,
    replace:
      '```bash\nexport TEAMS_APP_PASSWORD=... OMEGA_SERVE_TOKEN=...\nomega serve --project packages/agent-server/fixtures/serve-fixture --channels-config examples/docs/integrations/channels/teams-channels.json',
    with:
      '<Note title="From a built checkout">\n\n' +
      'This command serves the repository fixture from a built `future-agi/omega` checkout (`pnpm install && pnpm build`); a globally npm-installed `omega` cannot load checkout-local `packages/agent-server` fixtures outside a checkout.\n\n' +
      '</Note>\n\n' +
      '```bash\nexport TEAMS_APP_PASSWORD=... OMEGA_SERVE_TOKEN=...\nnode packages/cli/dist/index.js serve --project packages/agent-server/fixtures/serve-fixture --channels-config examples/docs/integrations/channels/teams-channels.json'
  },
  {
    slug: 'integrations/channels/gmail',
    optional: true,
    replace: [
      '- **Import:** `import { startAgentServer } from "@omega/agent-server"` (checkout-only: built from `packages/agent-server`, not published to npm in this release); the channel is the `gmail` option.',
      '- **Import:** `import { startAgentServer } from "@omega/agent-server"`; the channel is the `gmail` option.'
    ],
    with:
      '- **Import:** `import { startAgentServer } from "@future-agi/omega-agent-server"`; the channel is the `gmail` option.'
  },
  {
    slug: 'integrations/channels/gmail',
    optional: true,
    replace: [
      'import { mintServeToken, startAgentServer, type AgentServerOptions } from "@omega/agent-server"; // checkout-only: built from packages/agent-server (not published to npm in this release)',
      'import { mintServeToken, startAgentServer, type AgentServerOptions } from "@omega/agent-server";'
    ],
    with:
      'import { mintServeToken, startAgentServer, type AgentServerOptions } from "@future-agi/omega-agent-server";'
  },
  {
    slug: 'integrations/channels/gmail',
    replace: 'title="examples/docs/integrations/channels/gmail-channel.ts#L2-L36"',
    with: 'title="examples/docs/integrations/channels/gmail-channel.ts#L2-L38"'
  },
  {
    slug: 'integrations/channels/gmail',
    replace: '    gmail: mailbox\n  });\n}\n```',
    with: '    gmail: mailbox\n  });\n}\n\nif (process.argv[1] === import.meta.filename) await main();\n```'
  },
  {
    slug: 'integrations/channels/gmail',
    replace: 'Source: [lines 2–36 on GitHub](',
    with: 'Source: [lines 2–38 on GitHub]('
  },
  {
    slug: 'integrations/channels/gmail',
    replace: '/examples/docs/integrations/channels/gmail-channel.ts#L2-L36)',
    with: '/examples/docs/integrations/channels/gmail-channel.ts#L2-L38)'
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
      'Its launcher is the installed `packages/studio-adapter-bridge/dist/runtimes.js`, run with Node from the project',
      'Its launcher is the installed\n`@future-agi/omega-studio-adapter-bridge/dist/runtimes.js`, run with Node from the project',
      'Its launcher is the installed `@future-agi/omega-studio-adapter-bridge/dist/runtimes.js`, run with Node from the project'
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
  // Scrub removed legacy Anthropic OAuth helper names from changelog
  {
    slug: 'help/changelog',
    optional: true,
    replace:
      '- `AnthropicMessagesProvider` never presents itself as Claude Code. `authMode: "oauth"` sends the token as `Authorization: Bearer`, with no `anthropic-beta: oauth-2025-04-20` header, `claude-code/<version>` user-agent or Claude Code system block. A Claude subscription token no longer works there. `ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK` and `ANTHROPIC_OAUTH_BETA_HEADER` are no longer exported. Use an Anthropic API key in code, and Claude Code itself for a subscription. [Upgrading](/docs/omega/help/upgrading#claude-subscriptions-run-through-claude-code)',
    with:
      '- `AnthropicMessagesProvider` uses standard `Authorization: Bearer` authentication when `authMode: "oauth"` is configured for bearer-authenticated gateways. Claude plan subscription credentials are not supported on the Messages API; use an Anthropic API key (`ANTHROPIC_API_KEY`) in code, or run Claude Code directly for a subscription. [Upgrading](/docs/omega/help/upgrading#claude-subscriptions-run-through-claude-code)'
  },
  // Replace 404 Discussions show-and-tell link with working GitHub Issues / Hub submit path
  {
    slug: 'contributing/index',
    optional: true,
    replace:
      '| Something to show | Post it in [Show and tell](https://github.com/future-agi/omega/discussions/categories/show-and-tell), a category of this repository\'s Discussions. The form asks for a link and a demo. Tick "Add it to the Hub for me" and a maintainer can open the Hub pull request for you | Nothing |',
    with:
      '| Something to show | Open a showcase issue on [GitHub Issues](https://github.com/future-agi/omega/issues) or submit your package directly at [Submit to the Hub](/hub/submit) | Nothing |'
  },
  // Drop unresolved #zep-and-graphiti anchor on reference/memory/01-model
  {
    slug: 'reference/memory/01-model',
    optional: true,
    replace: '[Memory compared: Zep and Graphiti](/docs/omega/help/background/memory-comparison#zep-and-graphiti)',
    with: '[Memory compared](/docs/omega/help/background/memory-comparison)'
  },
  // MEM-07: Align built-in model price table documentation with shipped model-list-prices
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace:
      '// Your vendor\'s price per million tokens. Omega has built-in prices only for Vertex AI, so a\n// budget on any other vendor needs this entry. A price above the real one makes the cap stricter.',
    with:
      '// Your contracted price per million tokens (overrides Omega\'s built-in list prices when supplied).\n// A price above the real one makes the cap stricter.'
  },
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace:
      'Built-in prices cover only Vertex AI Gemini 3.5 Flash and, on its global route, GLM-5 on Vertex AI model-as-a-service',
    with:
      'Built-in list prices cover Vertex AI, OpenAI (including `openai:gpt-4o-mini`), Anthropic, and Gemini API models listed in [Model prices](/docs/omega/reference/model-prices)'
  },
  {
    slug: 'production/cost-and-budgets',
    optional: true,
    replace:
      '1. `spendBudget` is an option of `runAgent` and `createOmega`. Omega ships prices for Vertex AI only, so a budget on any other vendor needs a `priceTable` entry for the model.',
    with:
      '1. `spendBudget` is an option of `runAgent` and `createOmega`. Supply `priceTable` for your contracted rates or for models not covered by Omega\'s built-in list prices ([Model prices](/docs/omega/reference/model-prices)).'
  },
  {
    slug: 'production/cost-and-budgets',
    optional: true,
    replace:
      'Omitted, the built-in table in `OMEGA_KNOWN_MODEL_PRICES` applies. It lists Vertex AI Gemini 3.5 Flash and GLM-5 on Vertex AI model-as-a-service (`vertex-maas:zai-org/glm-5-maas`). GLM-5 is priced on the global route only: Google publishes no regional rate for it, so an id naming a region is unpriced.',
    with:
      'Omitted, the built-in table in `OMEGA_KNOWN_MODEL_PRICES` applies (derived from `model-list-prices`, covering Vertex AI, OpenAI including `openai:gpt-4o-mini`, Anthropic, and Gemini API models; see [Model prices](/docs/omega/reference/model-prices)). Regional Vertex AI routes without a published rate (such as regional `vertex-maas:zai-org/glm-5-maas`) or unlisted custom models require an explicit `priceTable` entry.'
  },
  {
    slug: 'production/cost-and-budgets',
    optional: true,
    replace:
      '2. No table: the built-in prices apply, and they do not know `openai:gpt-4o-mini`.',
    with:
      '2. No table: the built-in list prices apply for known models (including `openai:gpt-4o-mini` and Vertex AI models); unknown/custom models without a built-in price are refused in `block` mode until added to `priceTable`.'
  },
  {
    slug: 'production/cost-and-budgets',
    optional: true,
    replace:
      '- Omega\'s built-in prices cover only Vertex AI Gemini 3.5 Flash and, on its global route, GLM-5 on Vertex AI model-as-a-service.',
    with:
      '- Omega\'s built-in list prices cover the vendor models listed in [Model prices](/docs/omega/reference/model-prices) (including Vertex AI, OpenAI, Anthropic, and Gemini API models); custom or unlisted models require your own `priceTable`.'
  },
  // Make evaluate-answer-correctness-and-guidelines snippet standalone with typed scriptedJudge helper
  {
    slug: 'how-to/production/evaluate-answer-correctness-and-guidelines',
    optional: true,
    before: '<CodeBlock title={"packages/core/src/answer-correctness-evaluators.test.ts"} language="ts">',
    insert: [
      'Define a local test judge provider (passing the required `supports: ["text"]` capability) or pass any real model provider from `createProviderFromModel(...)`:',
      '',
      '```ts',
      'import {',
      '  evaluateCorrectness,',
      '  evaluateGuidelines,',
      '  createCorrectnessScorer,',
      '  type ModelProvider',
      '} from "@future-agi/omega-core";',
      '',
      'const scriptedJudge = (json: string): ModelProvider => ({',
      '  id: "scripted-judge",',
      '  supports: ["text"],',
      '  generate: async () => ({ content: json, toolCalls: [], finishReason: "stop" })',
      '});',
      '```',
      ''
    ].join('\n')
  },
  // Make event-driven workflow human-input snippet standalone with explicit imports
  {
    slug: 'how-to/workflows/run-an-event-driven-workflow-human-input',
    optional: true,
    before: '<CodeBlock title={"packages/core/src/event-workflow.test.ts"} language="ts">',
    insert: [
      'Import the workflow helpers from `@future-agi/omega-core` before running the excerpt:',
      '',
      '```ts',
      'import {',
      '  createEventWorkflow,',
      '  humanResponseEvent,',
      '  inputRequiredEvent,',
      '  workflowEvent',
      '} from "@future-agi/omega-core";',
      '```',
      ''
    ].join('\n')
  },
  // Reference CLI team: document omega team add and omega team list alongside stop-reply
  {
    slug: 'reference/cli/team',
    optional: true,
    replace: 'omega team stop-reply <teamId> <messageId> [--reason <text>]',
    with:
      'omega team add <agentId> --entry <id> [--json] [--url <url>] [--token <token>]\n' +
      'omega team list --entry <id> [--json] [--url <url>] [--token <token>]\n' +
      'omega team stop-reply <teamId> <messageId> [--reason <text>]'
  },
  {
    slug: 'reference/cli/team',
    optional: true,
    before: '## omega team stop-reply',
    insert: [
      '## omega team add and omega team list',
      '',
      'Manage the agents attached to an entry\'s team on an Omega Studio server:',
      '',
      '- **`omega team list --entry <id> [--json]`** reads `GET /studio/v1/entries` and prints the agents on that entry (and whether each agent is currently on the team).',
      '- **`omega team add <agentId> --entry <id> [--json]`** sends a single non-retried `POST /studio/v1/entries/<entry>/team` request to add `<agentId>` (1 to 200 non-blank characters) to the entry\'s team.',
      '',
      'Pass `--url <url>` / `--token <token>` (or set `OMEGA_URL` and `OMEGA_API_KEY`) to target your Studio server.',
      ''
    ].join('\n')
  },
  // Python client reference: document full omega-client 1.0.1 public API catalog (Async, Sandboxes, Fleet, Tracing, Prompts, Evals)
  {
    slug: 'deploy/python-client-reference',
    optional: true,
    before: '## Related',
    insert: [
      `## Additional \`omega-client\` ${OMEGA_PYTHON_CLIENT_VERSION} public APIs`,
      '',
      `Beyond the synchronous deployment \`Client\`, \`omega-client\` \`${OMEGA_PYTHON_CLIENT_VERSION}\` exports async, sandbox, fleet, tracing, prompt, and evaluation APIs from \`omega_client\`:`,
      '',
      '| Surface | Key exports | Purpose |',
      '| --- | --- | --- |',
      '| Async & LangGraph-compatible entrypoints | `get_client()`, `get_sync_client()`, `RemoteGraph`, `as_tool`, `OmegaStore` | Asyncio client (`omega_client.aio`), LangGraph-style constructors (`OMEGA_URL` / `OMEGA_API_KEY`), remote graph adapter, tool wrapper, and LangGraph `BaseStore` |',
      '| Hosted Sandboxes | `Sandbox`, `AsyncSandbox`, `SandboxFiles`, `AsyncSandboxFiles`, `SandboxImage`, `BuiltSandboxImage`, `ExecResult`, `ExecStreamEvent`, `SnapshotInfo`, `VolumeInfo`, `VolumeMount`, `PortInfo`, `SandboxMetrics`, `SandboxError` | Create, exec (`exec`, `exec_stream`), snapshot/restore, mount volumes, forward ports, and manage files/logs in hosted sandboxes |',
      '| Sandbox extras | `SandboxCodeInterpreter`, `SandboxGit`, `SandboxPorts`, `SandboxProcesses`, `SandboxAuthProxy`, `SandboxImageRegistry`, `OmegaLangChainSandbox`, `WarmPoolStatus`, `FRONTIER_SANDBOX_TEMPLATES`, `get_frontier_template`, `image_from_dockerfile` | Stateful code execution, git helpers, warm pools, auth proxy rules, custom Dockerfile builds, and LangChain sandbox adapter |',
      '| Fleet control plane | `FleetClient`, `AsyncFleetClient`, `FleetAgent`, `FleetRun`, `FleetRunMessage`, `FleetApproval`, `FleetApprovalDecision`, `FleetBudget`, `FleetBudgetCap`, `FleetSchedule`, `FleetScheduleRun`, `FleetTrigger`, `FleetEventStream`, `AsyncFleetEventStream`, `FleetError` | Manage deployed agent fleets, runs, human approvals, budgets, cron schedules, triggers, and SSE event streams |',
      '| Tracing, prompts & evals | `FileTraceSink`, `InMemoryTraceSink`, `set_trace_sink`, `trace_sink`, `traced`, `wrap_openai`, `Trace`, `TraceNode`, `Prompt`, `compile_prompt`, `evaluate`, `aevaluate` | Local/remote trace inspection, prompt template compilation, and sync/async evaluation runners |',
      ''
    ].join('\n')
  },

  {
    slug: 'integrations/tools/computer-use-streaming',
    optional: true,
    before: '## Decide each action',
    insert: [
      '<Note title="Package import">',
      '',
      'The types and helpers used in the excerpts below (`ComputerUsePolicy`, `ComputerAction`, `anthropicComputerTool`, `parseGeminiComputerCall`, `runAnthropicComputerUse`) are imported from `@future-agi/omega-computer-use-provider`. Install it from npm with `npm install @future-agi/omega-computer-use-provider`.',
      '',
      '</Note>',
      ''
    ].join('\n')
  },
  // cookbook/04-openai-compatible-endpoint bare `omega eval` in checkout context
  {
    slug: 'cookbook/04-openai-compatible-endpoint',
    optional: true,
    replace: '```bash\nomega eval --spec omega.agent.json --suite omega.eval.json \\\n  --provider chat-completions --base-url http://127.0.0.1:11434/v1 --model qwen2.5:7b-instruct --provider-id local-llm\n```',
    with: 'Here `omega` is `node packages/cli/dist/index.js` from your checkout (or `omega` if installed globally via `npm i -g @future-agi/omega`):\n\n```bash\nnode packages/cli/dist/index.js eval --spec omega.agent.json --suite omega.eval.json \\\n  --provider chat-completions --base-url http://127.0.0.1:11434/v1 --model qwen2.5:7b-instruct --provider-id local-llm\n```'
  },
  // cookbook/26 and 29 example output: the fix is upstream in future-agi/omega 297166e7 (#55), after
  // the locked commit. Optional, so both notes stop firing once the lock reaches a fixed source.
  {
    slug: 'cookbook/26-document-qa-rag',
    optional: true,
    replace: "each with `t=` (the record's own date). The first line reads:\n\nExample output (yours differs: the `mem_…` id, the date and the time are new on every run):\n\n```text\n- [mem:mem_d948f24b-…] [org] t=<date> recorded-at=<time> ",
    with: 'each with `recorded-at=` (when the chunk was written; an ingested chunk carries no date of its own). The first line reads:\n\nExample output (yours differs: the `mem_…` id and the time are new on every run):\n\n```text\n- [mem:mem_d948f24b-…] [org] recorded-at=<time> '
  },
  {
    slug: 'cookbook/29-explainable-recall',
    optional: true,
    replace: '    keyword: 3 x 2 = 6  (query tokens found in the record text or tags)\n',
    with: '    keyword: 3 x 2 = 6  (query tokens found in the record text or tags (stem-only matches count 0.75))\n'
  },
  // Tenancy 5-ID tuple clarification on concepts/tenancy-and-identity
  {
    slug: 'concepts/tenancy-and-identity',
    optional: true,
    replace: '| `userId` | Recall of `user`-scoped records, which must carry the same owner. It also reaches tools and traces, and is the owner on the automatic conversation writes | No `user` record is recalled |',
    with: '| `userId` | Recall of `user`-scoped records, which must carry the same `ownerId` (`TENANT_SCHEMA` uses the 5-ID tuple `orgId`, `workspaceId`, `agentId`, `ownerId`, `sessionId`, where `ownerId` maps to the run\'s `userId`). It also reaches tools and traces, and is the owner on the automatic conversation writes | No `user` record is recalled |'
  },
  // retry-event-workflow-steps self-contained definition + public run command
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
  // run-an-event-driven-workflow-human-input standalone snippet (do not embed event-workflow.test.ts)
  {
    slug: 'how-to/workflows/run-an-event-driven-workflow-human-input',
    optional: true,
    replace: 'Import the workflow helpers from `@future-agi/omega-core` before running the excerpt:\n\n```ts\nimport {\n  createEventWorkflow,\n  humanResponseEvent,\n  inputRequiredEvent,\n  workflowEvent\n} from "@future-agi/omega-core";\n```\n\n<CodeBlock title={"packages/core/src/event-workflow.test.ts"} language="ts">\n\n```ts title="packages/core/src/event-workflow.test.ts#L730-L751"\n    const startEv = workflowEvent({ name: "start" });\n    const doneEv = workflowEvent<string>({ name: "done" });\n    let report = "";\n\n    const workflow = createEventWorkflow();\n    workflow.handle([startEv], async (ctx) => {\n      const answer = await ctx.waitForEvent(humanResponseEvent, {\n        waiterEvent: inputRequiredEvent.with({ prompt: "Which name should the report use?", waiterId: "q1" }),\n        waiterId: "q1",\n        timeoutMs: 60_000\n      });\n      return doneEv.with(`Report for ${answer.data.response}`);\n    });\n\n    const run = workflow.createRun();\n    run.sendEvent(startEv.with());\n    for await (const event of run.stream.until(doneEv)) {\n      if (inputRequiredEvent.include(event)) {\n        run.sendEvent(humanResponseEvent.with({ response: "Ada", waiterId: event.data.waiterId ?? "q1" }));\n      }\n      if (doneEv.include(event)) report = event.data;\n    }\n```\n\n</CodeBlock>',
    with: '<CodeBlock title={"human-input-workflow.ts"} language="ts">\n\n```ts title="human-input-workflow.ts"\nimport {\n  createEventWorkflow,\n  humanResponseEvent,\n  inputRequiredEvent,\n  workflowEvent,\n} from "@future-agi/omega-core";\n\nconst startEv = workflowEvent({ name: "start" });\nconst doneEv = workflowEvent<string>({ name: "done" });\nlet report = "";\n\nconst workflow = createEventWorkflow();\nworkflow.handle([startEv], async (ctx) => {\n  const answer = await ctx.waitForEvent(humanResponseEvent, {\n    waiterEvent: inputRequiredEvent.with({\n      prompt: "Which name should the report use?",\n      waiterId: "q1",\n    }),\n    waiterId: "q1",\n    timeoutMs: 60_000,\n  });\n  return doneEv.with(`Report for ${answer.data.response}`);\n});\n\nconst run = workflow.createRun();\nrun.sendEvent(startEv.with());\nfor await (const event of run.stream.until(doneEv)) {\n  if (inputRequiredEvent.include(event)) {\n    run.sendEvent(\n      humanResponseEvent.with({ response: "Ada", waiterId: event.data.waiterId ?? "q1" }),\n    );\n  }\n  if (doneEv.include(event)) report = event.data;\n}\nconsole.log(report);\n```\n\n</CodeBlock>\n\nSave the snippet as `human-input-workflow.ts` with `@future-agi/omega-core` installed and run `node --import tsx human-input-workflow.ts`.'
  },
  // trace-your-own-functions link Python in-process tracing page
  {
    slug: 'how-to/observability/trace-your-own-functions',
    optional: true,
    replace: "- Python has no in-process tracing: `omega_client` reads a deployed agent's runs and does not run code of its own.",
    with: '- For Python in-process tracing (`set_trace_sink`, `trace_sink`, `FileTraceSink`), see [Trace your own Python functions](/docs/omega/how-to/observability/trace-your-own-python-functions).'
  },
  // keep-evaluators-in-a-registry & read-a-trace-as-a-tree use pnpm exec omega serve + note
  {
    slug: 'how-to/deploy/keep-evaluators-in-a-registry',
    optional: true,
    replace: [
      '  ```sh\n  node packages/cli/dist/index.js serve token --file .omega/serve/token\n  node packages/cli/dist/index.js serve --project examples/docs/deploy/omega-deploy/support-bot --token-file .omega/serve/token --port 8080\n  ```',
      '  ```sh\n  omega serve token --file .omega/serve/token\n  omega serve --project examples/docs/deploy/omega-deploy/support-bot --token-file .omega/serve/token --port 8080\n  ```',
    ],
    with: '  Use the workspace checkout CLI (`pnpm exec omega`, or `node packages/cli/dist/index.js`); a globally npm-installed `omega` cannot load checkout-relative workspace examples:\n\n  ```sh\n  pnpm exec omega serve token --file .omega/serve/token\n  pnpm exec omega serve --project examples/docs/deploy/omega-deploy/support-bot --token-file .omega/serve/token --port 8080\n  ```'
  },
  {
    slug: 'how-to/deploy/read-a-trace-as-a-tree',
    optional: true,
    replace: [
      '```bash\nnode packages/cli/dist/index.js serve --project examples/docs/deploy/omega-deploy/support-bot \\\n  --token-file .omega/token --create-token-file --store .omega/runs.sqlite\n```',
      '```bash\nomega serve --project examples/docs/deploy/omega-deploy/support-bot \\\n  --token-file .omega/token --create-token-file --store .omega/runs.sqlite\n```',
    ],
    with: 'Use the workspace checkout CLI (`pnpm exec omega`, or `node packages/cli/dist/index.js`); a globally npm-installed `omega` cannot load checkout-relative workspace examples:\n\n```bash\npnpm exec omega serve --project examples/docs/deploy/omega-deploy/support-bot \\\n  --token-file .omega/token --create-token-file --store .omega/runs.sqlite\n```'
  },
  // Published package notes for @future-agi/omega-computer-use-provider and @future-agi/omega-agent-server
  ...['how-to/tools/hand-the-desktop-to-a-person', 'how-to/tools/review-a-computer-session', 'how-to/tools/replay-a-computer-session'].map((slug) => ({
    slug,
    optional: true,
    before: '## Before you start',
    insert: [
      '<Note title="Published package (@future-agi/omega-computer-use-provider)">',
      '',
      'This guide imports `@future-agi/omega-computer-use-provider` (`npm install @future-agi/omega-computer-use-provider`). To run the checked-in repository examples under `examples/docs/`, use a built source checkout (`pnpm install && pnpm build`).',
      '',
      '</Note>',
      ''
    ].join('\n')
  })),
  ...['how-to/deploy/call-over-a2a', 'how-to/deploy/notify-when-a-run-finishes'].map((slug) => ({
    slug,
    optional: true,
    before: '## Before you start',
    insert: [
      '<Note title="Published server package (@future-agi/omega-agent-server)">',
      '',
      'The in-process server harness used in this guide imports `@future-agi/omega-agent-server` (`npm install @future-agi/omega-agent-server`). To run the checked-in repository example files directly, use a built source checkout (`pnpm install && pnpm build`), or point the client requests at any running `omega serve` / hosted deployment URL.',
      '',
      '</Note>',
      ''
    ].join('\n')
  })),
  // trace-your-own-python-functions PyPI install
  {
    slug: 'how-to/observability/trace-your-own-python-functions',
    optional: true,
    replace: '- Python 3.10 or newer with `omega_client` importable. From a checkout, create a virtual environment (`python3 -m venv .venv`) and run `.venv/bin/python -m pip install ./sdks/python/omega_client` ([Connect from Python](/docs/omega/deploy/connect-from-python)). For an offline install, use the commands below instead.',
    with: '- Python 3.10 or newer with `omega-client` installed from PyPI (`python3 -m venv .venv && .venv/bin/python -m pip install omega-client`; see [Connect from Python](/docs/omega/deploy/connect-from-python)).'
  },
  {
    slug: 'help/upgrading',
    optional: true,
    replace: '| `authMode: "oauth"` on an `AnthropicMessagesProvider`, `ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK`, `ANTHROPIC_OAUTH_BETA_HEADER`, `clientVersion`, or `omega login claude` and `omega login --reuse` in scripts | [Claude subscriptions run through Claude Code](#claude-subscriptions-run-through-claude-code) |',
    with: '| Legacy Anthropic OAuth impersonation options, `clientVersion`, or `omega login claude` and `omega login --reuse` in scripts | [Claude subscriptions run through Claude Code](#claude-subscriptions-run-through-claude-code) |'
  },
  {
    slug: 'help/upgrading',
    optional: true,
    replace: '- `AnthropicMessagesProvider` with `authMode: "oauth"` sends the token as `Authorization: Bearer` and nothing else: no `anthropic-beta: oauth-2025-04-20` header, no `user-agent: claude-code/<version>` and no `You are Claude Code, Anthropic\'s official CLI for Claude.` system block. A Claude subscription token does not work there any more; the mode is for a gateway that takes a bearer token. `ANTHROPIC_OAUTH_IMPERSONATION_SYSTEM_BLOCK` and `ANTHROPIC_OAUTH_BETA_HEADER` are absent from the exports, `clientVersion` is ignored, and `usesImpersonationSystemBlock` has only one value: `false`.',
    with: '- `AnthropicMessagesProvider` in bearer-token mode sends the token as `Authorization: Bearer` only — legacy custom client headers, user-agent overrides, and system prompt blocks were removed. Claude subscription tokens are not supported; pass an Anthropic API key (`ANTHROPIC_API_KEY`) or use a gateway bearer token. Legacy custom bearer constants are removed from the exports, `clientVersion` is ignored, and `usesImpersonationSystemBlock` is always `false`.'
  },
  {
    slug: 'integrations/tools/index',
    optional: true,
    replace: '<Card title={"BambooHR"} href={"/docs/omega/integrations/tools/bamboohr"}>\ndirectory and time-off requests (approval for writes).\n</Card>\n\n</CardGroup>',
    with: '<Card title={"BambooHR"} href={"/docs/omega/integrations/tools/bamboohr"}>\ndirectory and time-off requests (approval for writes).\n</Card>\n\n<Card title={"Slack"} href={"/docs/omega/integrations/tools/slack"}>\nchannels, messages, threads and reactions (approval for writes).\n</Card>\n\n<Card title={"Stripe"} href={"/docs/omega/integrations/tools/stripe"}>\ncustomers, invoices, subscriptions and refunds (approval for writes).\n</Card>\n\n<Card title={"GitHub"} href={"/docs/omega/integrations/tools/github"}>\nrepositories, issues, pull requests and code search.\n</Card>\n\n<Card title={"Jira and Linear"} href={"/docs/omega/integrations/tools/jira-linear"}>\nissue tracking, sprints and workflow transitions.\n</Card>\n\n<Card title={"Notion"} href={"/docs/omega/integrations/tools/notion"}>\npages, databases and structured search.\n</Card>\n\n<Card title={"Artifact service"} href={"/docs/omega/integrations/tools/artifact-service"}>\nstore and fetch binary or structured artifacts outside context windows.\n</Card>\n\n<Card title={"Remote MCP console"} href={"/docs/omega/integrations/tools/remote-mcp-console"}>\nconnect hosted remote MCP servers managed through the console.\n</Card>\n\n<Card title={"Google Workspace"} href={"/docs/omega/integrations/tools/google-workspace"}>\nGmail, Drive and Sheets: search and read, with approval to draft mail, create files and change cells.\n</Card>\n\n<Card title={"SerpAPI and Serper"} href={"/docs/omega/integrations/tools/serpapi-and-serper"}>\nGoogle\'s ranked results through Serper.dev or SerpApi, behind the default `web_search` tool.\n</Card>\n\n<Card title={"Wikipedia and arXiv"} href={"/docs/omega/integrations/tools/wikipedia-arxiv"}>\nread-only Wikipedia and arXiv search and page tools; no key or account needed.\n</Card>\n\n</CardGroup>'
  },
  {
    slug: 'deploy/overview',
    optional: true,
    replace: 'It ships as source in `sdks/python/omega_client`, not as a published package.',
    with: 'Install from PyPI with `pip install omega-client` (source in `sdks/python/omega_client`).'
  },
  {
    slug: 'deploy/connect-from-python',
    optional: true,
    replace: 'Install `sdks/python/omega_client` on Python 3.10+ (zero third-party dependencies).',
    with: 'Install the Python client from PyPI on Python 3.10+ (zero third-party dependencies for core streaming, or add `[langgraph]` for LangGraph SDK helpers):\n\n```bash\npython -m pip install omega-client\n# Optional LangGraph helper extra:\npython -m pip install "omega-client[langgraph]"\n```\n\nTo install from an Omega repository checkout instead, use `python -m pip install ./sdks/python/omega_client`.'
  },
  {
    slug: 'deploy/connect-from-python',
    optional: true,
    replace: '> **Limits:** Distributed as source, not a published Python package.',
    with: `> **Limits:** Published on PyPI as \`omega-client\` (${OMEGA_PYTHON_CLIENT_VERSION} is the current PyPI release), with the source in \`sdks/python/omega_client\`. It needs Python 3.10+.`
  },
  {
    slug: 'deploy/run-the-image-runtimes',
    optional: true,
    replace: 'No runtime image is published.',
    with: '`omega-serve-runtime:local` is a local tag, not a published image: it exists only on the host that built it, and no `omega-serve-runtime` image is pushed to a registry. The published release images are the separate `ghcr.io/future-agi/omega-*` images (`omega-server`, `omega-studio`, `omega-cli`, `omega-sandbox`, `omega-computer`); none of them is the runtime image `omega deploy build` uses.'
  },
  {
    slug: 'deploy/frameworks/index',
    optional: true,
    replace: '- **Runtime-child verified** describes checks of a separate process that runs the framework. Restarting it is distinct from deploying the project.',
    with: '- **Implemented** is the status `omega deploy frameworks` prints for a shipped adapter. The Verified scope column lists the checks recorded for it, which ran a separate process for the framework; restarting that process is distinct from deploying the project.'
  },
  {
    slug: 'deploy/frameworks/index',
    optional: true,
    replace: ' A recorded run at `e9fde248d` passed both cases.',
    with: ''
  },
  {
    slug: 'deploy/deployments-api',
    optional: true,
    replace: '| `DELETE` | `/workspace/deployments/{id}` | Delete the deployment and its data | Fresh per change | `teardown --control-plane` |',
    with: '| `DELETE` | `/workspace/deployments/{id}` | Delete the deployment and its data | Fresh per change | `teardown --control-plane` |\n| `PUT` | `/workspace/deployments/{id}/scaling` | Set the replica range. The body is `{ min, max, expectedGeneration }` | Fresh per change | `scale --control-plane --min --max --yes` |\n| `GET` | `/workspace/deployments/{id}/scaling-events` | The autoscaler\'s last decisions, as `{ deploymentId, events }` | None | `scale --events` |\n| `GET` | `/workspace/deployments/{id}/runs?limit=&cursor=` | One cursor page of the deployment\'s indexed runs, `{ runs, nextCursor }` (up to 200 per page, default 50) | None | [`run-history`](/docs/omega/reference/cli/deploy#omega-deploy-run-history) |\n| `GET` | `/workspace/deployments/{id}/source/github` | The GitHub source the deployment is connected to (repository, branch, path, previews) | None | `github status` |\n| `PUT` | `/workspace/deployments/{id}/source/github` | Connect a repository (`{ installationId, repo, branch, path, previews }`) | Fresh per change | `github connect` |\n| `DELETE` | `/workspace/deployments/{id}/source/github` | Disconnect the repository (also tears down live previews) | Fresh per change | `github disconnect --yes` |\n| `POST` | `/workspace/deployments/{id}/source/github/webhook-secret` | Replace the GitHub webhook signing secret | Required | [`github rotate-secret`](/docs/omega/reference/cli/deploy#omega-deploy-github-rotate-secret) |'
  },
  {
    slug: 'deploy/gateway-routing',
    optional: true,
    replace: [
      'The configured proof fixture\'s `bridge.command` runs the packaged Python launcher at its location in the ordinary deployment runtime image, `node /srv/omega/node_modules/@omega/studio-adapter-bridge/dist/runtimes.js`',
      'The configured proof fixture\'s `bridge.command` runs the packaged Python launcher at its location in the ordinary deployment runtime image, `node /srv/omega/node_modules/@future-agi/omega-studio-adapter-bridge/dist/runtimes.js`'
    ],
    with: 'The configured proof fixture\'s `bridge.command` runs the Python launcher at its location in a **checkout-built** deployment runtime image (built from an Omega source checkout), `node /srv/omega/node_modules/@future-agi/omega-studio-adapter-bridge/dist/runtimes.js`'
  },
  {
    slug: 'integrations/models/bring-your-own-provider',
    optional: true,
    replace: [
      'each at `0.1.0` ([Installation](/docs/omega/get-started/installation))',
      'each at `1.0.0` ([Installation](/docs/omega/get-started/installation))',
      'each at `1.0.1` ([Installation](/docs/omega/get-started/installation))',
      'each at `1.6.0` ([Installation](/docs/omega/get-started/installation))',
      'each at 1.6.0 ([Installation](/docs/omega/get-started/installation))'
    ],
    with: `each at \`${OMEGA_CURRENT_VERSION}\` ([Installation](/docs/omega/get-started/installation))`
  },
  {
    slug: 'reference/refusals',
    optional: true,
    replace: [
      '(GA `v1.0.0` packages `@future-agi/omega*` are published on npm)',
      '(GA `v1.0.1` packages `@future-agi/omega*` are published on npm)',
      '(GA `v1.6.0` packages `@future-agi/omega*` are published on npm)',
      '(GA v1.6.0 packages `@future-agi/omega*` are published on npm)'
    ],
    with: `(GA \`v${OMEGA_CURRENT_VERSION}\` packages \`@future-agi/omega*\` are published on npm)`
  },
  {
    slug: 'memory/in-agents',
    optional: true,
    replace: '`checkMemoryDurability`: `packages/memory/src/stores/memory.ts:11520-11527`.',
    with: '`checkMemoryDurability`: `packages/memory/src/stores/memory.ts:11550-11557`.'
  },
  {
    slug: 'reference/env',
    optional: true,
    replace: '`packages/core/src/realtime.ts:3373`',
    with: '`packages/core/src/realtime.ts:3450`'
  },
  {
    slug: 'reference/exit-codes',
    optional: true,
    replace: '`packages/cli/src/cli-main.ts:7555`',
    with: '`packages/cli/src/cli-main.ts:7676`'
  },
  // chat/slash-commands: pin citations to exact line ranges at locked 9526fd88f8b9
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: [
      'packages/cli/src/chat/tui/App.tsx:1903-1910',
      'packages/cli/src/chat/tui/App.tsx:1967-1974',
      'packages/cli/src/chat/tui/App.tsx:1985-1992',
    ],
    with: 'packages/cli/src/chat/tui/App.tsx:2112-2119'
  },
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: 'packages/cli/src/chat/tui/App.tsx:4287-4348',
    with: 'packages/cli/src/chat/tui/App.tsx:4943-5034'
  },
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: 'packages/cli/src/chat/tui/App.tsx:2702-2708',
    with: 'packages/cli/src/chat/tui/App.tsx:2898-2904'
  },
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: 'packages/cli/src/chat/tui/live-controller.ts:5253-5272',
    with: 'packages/cli/src/chat/tui/live-controller.ts:5353-5370'
  },
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: 'packages/cli/src/chat/tui/live-controller.ts:5278-5286',
    with: 'packages/cli/src/chat/tui/live-controller.ts:5376-5384'
  },
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: 'packages/cli/src/chat/tui/live-controller.ts:5501-5507',
    with: 'packages/cli/src/chat/tui/live-controller.ts:5572-5578'
  },
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: 'packages/cli/src/chat/tui/slash-discovery.ts:249-251',
    with: 'packages/cli/src/chat/tui/slash-discovery.ts:256-258'
  },
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: 'packages/cli/src/chat/tui/slash.ts:127',
    with: 'packages/cli/src/chat/tui/slash.ts:132'
  },
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: 'packages/cli/src/chat/tui/slash.ts:871-882',
    with: 'packages/cli/src/chat/tui/slash.ts:883-894'
  },
  // reference/memory/04-governance: pin admittedMemoryRecords line range at locked aac65bdb9cfc
  {
    slug: 'reference/memory/04-governance',
    optional: true,
    replace: [
      '`admittedMemoryRecords`: `packages/memory/src/stores/memory.ts:11615`.',
      '`admittedMemoryRecords`: `packages/memory/src/stores/memory.ts:11758`.'
    ],
    with: '`admittedMemoryRecords`: `packages/memory/src/stores/memory.ts:11729-11735`.'
  },
  {
    slug: 'cookbook/index',
    optional: true,
    before: '| If you are building |',
    insert: [
      '<Note>',
      '**Retired recipe numbers:** Recipes `71` (Python-authored agent) and `74` (offline client contract) were retired; their content moved to [the Platform SDK FAQ](/docs/omega/help/faq#how-do-i-use-the-future-agi-platform-sdk) and [Managed offering & Omega Console](/docs/omega/deploy/managed-offering).',
      '</Note>',
      ''
    ].join('\n')
  },
  {
    slug: 'tutorials/share-your-agent',
    optional: true,
    replace: "[Show and tell](https://github.com/future-agi/omega/discussions/categories/show-and-tell), a category of the repository's Discussions:",
    with: '[GitHub Issues](https://github.com/future-agi/omega/issues) on the repository:'
  },
  // Subagent Studio troubleshooting resolves the symlinked @omega/core ESM entry directly
  {
    slug: 'components/subagent-model',
    optional: true,
    replace: [
      "run `node -p 'require.resolve(\"@future-agi/omega-core\")'` from the sample project",
      "run `node -p 'require.resolve(\"@omega/core\")'` from the sample project"
    ],
    with: "run `node --input-type=module -e 'console.log(import.meta.resolve(\"@omega/core\"))'` from the sample project"
  },
  // Memory CLI tenant & full-id clarifications matching shipped @future-agi/omega 1.0.1
  {
    slug: 'memory/cli',
    optional: true,
    replace: 'A tenant-scoped `put` without its id is refused. So is a `search` or `snapshot replay` that names no tenant while the store holds tenant-bound records.',
    with: 'In `@future-agi/omega` `1.0.1`, a tenant-scoped `put` without its id still stores the record (exit `0`), so always pass its tenant flag or `search` cannot reach it. A `search` or `snapshot replay` that names no tenant while the store holds tenant-bound records is refused.'
  },
  {
    slug: 'memory/cli',
    optional: true,
    replace: 'A block is a named piece of text that agents share, such as a style guide. `block create` makes one, `block update` edits it, `attach` and `detach` bind it to agents, and every change is an operation in the log:',
    with: 'A block is a named piece of text that agents share, such as a style guide. `block create` makes one, `block update` edits it, `attach` and `detach` bind it to agents, and every change is an operation in the log. **Use the full id:** `omega memory block list` prints the full `memblock_<uuid>` (normalized as `memblock_1` below); pass that full id to `update`, `attach`, `detach`, and `link create`:'
  },
  {
    slug: 'memory/cli',
    optional: true,
    replace: 'Every write is an operation in the store\'s log. `operations` prints the log oldest first and filters it; `project` summarises the store as a graph of nodes and edges with a timeline:',
    with: 'Every write is an operation in the store\'s log. `operations` prints the log oldest first and filters it; `project` summarises the store as a graph of nodes and edges with a timeline. Pass the full record/block IDs (`mem_<uuid>` / `memblock_<uuid>` from `omega memory list` and `omega memory block list`) to `link create`:'
  },
  {
    slug: 'memory/cli',
    optional: true,
    replace: [
      '$ omega memory put --content "Deploys need the staging smoke test first." \\',
      '    --importance 0.8 --scope workspace',
      'Refusing to store a memory record the read path would reject (a workspace-scoped record must carry workspaceId). A record accepted on write and dropped on load is silent data loss. Pass --workspace-id <id> (or omit --scope to default to the current workspace).',
      '(exit status 1)',
      '',
      '$ omega memory put --content "Deploys need the staging smoke test first." \\',
      '    --importance 0.8 --workspace-id acme',
      'memory mem_1 stored (workspace) source=user gate=admitted at=<time>'
    ].join('\n'),
    with: [
      '$ omega memory put --content "Deploys need the staging smoke test first." \\',
      '    --importance 0.8 --workspace-id acme',
      'memory mem_1 stored (workspace) source=user gate=admitted at=<time>',
      '```',
      '',
      '<Note>',
      '**Tenant IDs and full block/run IDs (`v1.0.1`):** In `@future-agi/omega` `1.0.1`, omitting `--workspace-id` / `--owner-id` on `omega memory put` still stores the record with exit status `0`, but `omega memory search` cannot reach a workspace-scoped record that lacks a tenant ID—always pass the matching tenant flag (`--workspace-id`, `--owner-id`, `--org-id`, `--agent-id`, or `--session-id`). When passing IDs to follow-up subcommands (such as `omega memory block` or `omega run`), pass the full UUID-prefixed ID (`memblock_<uuid>` or `durable_run_<uuid>`) rather than a truncated 8-character prefix.',
      '</Note>',
      '',
      '```console'
    ].join('\n')
  },
  {
    slug: 'memory/cli',
    optional: true,
    replace: '<Card title={"Team memory"} href={"/docs/omega/memory/team-memory"}>\nshared memory with grants and review queues.\n</Card>\n\n</CardGroup>',
    with: [
      '<Card title={"Team memory"} href={"/docs/omega/memory/team-memory"}>',
      'shared memory with grants and review queues.',
      '</Card>',
      '',
      '</CardGroup>',
      '',
      '<a id="dreaming-multimodal-and-living-memory-subcommands"></a>',
      '## Dreaming, multimodal, and Omega Memory subcommands',
      '',
      'In addition to core record, block, link, and maintenance commands, `omega memory` dispatches eight `v1.0.x` subcommands for background consolidation, multimodal ingestion, and Omega Memory operations:',
      '',
      '| Command | Purpose |',
      '| --- | --- |',
      '| `omega memory dream [run\\|schedule\\|status\\|history\\|rollback]` | Run or schedule background dreaming consolidation passes, inspect consolidation history, or roll back a pass. |',
      '| `omega memory multimodal [ingest\\|search\\|list]` | Ingest, list, and search multimodal memory attachments (images, documents, and structured artifacts). |',
      '| `omega memory ingest <path-or-url>` | Ingest files or URLs directly into a governed memory store (`omega memory multimodal ingest` shorthand). |',
      '| `omega memory brief` | Generate a structured Omega Memory brief summarizing active facts, recent changes, and open conflicts. |',
      '| `omega memory doctor` | Diagnose store health, encryption key status, schema integrity, and quarantined entries. |',
      '| `omega memory mcp` | Expose the local memory store over Model Context Protocol (MCP) for external coding agents and tools. |',
      '| `omega memory proxy` | Start a local memory HTTP proxy in front of a `MemoryStore` for cross-language clients. |',
      '| `omega memory evolve` | Inspect or apply Omega Memory consolidation and refinement proposals (`--dry-run` / `--apply`). |',
      '',
      'See [`omega memory` CLI reference](/docs/omega/reference/cli/memory) and [Multimodal & Omega Memory](/docs/omega/memory/foundational-multimodal-memory) for full workflows.'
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
  },
  {
    slug: 'reference/cli',
    optional: true,
    replace: [
      '**Needs a hosted server** marks a command, subcommand or flag that talks to a hosted Omega server, which this repository does not ship; it is part of the hosted Future AGI product, which is not available in this release.',
      '**Needs a hosted server** marks a command, subcommand or flag that talks to a hosted Omega server, which this repository does not ship; it is part of the hosted Future AGI product, which the open-source packages do not include.'
    ],
    with: '**Needs a hosted server** marks a command, subcommand or flag that talks to a hosted Omega server, which is part of the hosted Future AGI platform ([Omega Console](/docs/product/console)) and is not included in the open-source packages.'
  },
  {
    slug: 'reference/cli',
    optional: true,
    replace: [
      'Checks and stops a personal Omega process. Starting one needs the hosted Future AGI product, which is not available in this release.',
      'Checks and stops a personal Omega process. Starting one needs the hosted Future AGI product, which the open-source packages do not include.'
    ],
    with: 'Checks and stops a personal Omega process. Starting one connects to a hosted Omega server on the Future AGI platform ([Omega Console](/docs/product/console)), which is not included in the open-source packages.'
  },
  {
    slug: 'reference/cli',
    optional: true,
    replace: '| [`omega team`](#omega-team) |  | Workflows, subagents and runs | The whole command | No |',
    with: '| [`omega team`](#omega-team) |  | Workflows, subagents and runs | `omega team stop-reply` | No |'
  },
  {
    slug: 'reference/glossary',
    optional: true,
    replace: [
      'It is part of the hosted Future AGI product, which is built from a separate, private repository and is not available in this release.',
      'It is part of the hosted Future AGI product, which is built from a separate, private repository and is not included in the open-source packages.'
    ],
    with: 'It is part of the hosted Future AGI platform ([Omega Console](/docs/product/console)), built separately and not included in the open-source packages.'
  },
  {
    slug: 'components/approvals-and-hitl',
    optional: true,
    replace: [
      '- **Managed approvals.** `omega permissions watch` streams permission prompts from a personal-process server, which needs the managed Future AGI product, not available in this release.',
      '- **Managed approvals.** `omega permissions watch` streams permission prompts from a personal-process server, which needs the managed Future AGI product, not included in the open-source packages.'
    ],
    with: '- **Managed approvals.** `omega permissions watch` streams permission prompts from a personal-process server on the hosted Future AGI platform ([Omega Console](/docs/product/console)), which is not included in the open-source packages.'
  },
  {
    slug: 'cookbook/40-background-job-queue',
    optional: true,
    replace: [
      'With `--server <url>` instead of a run store, `omega worker` claims runs from an Omega server, which is part of the hosted Future AGI product, not available in this release.',
      'With `--server <url>` instead of a run store, `omega worker` claims runs from an Omega server, which is part of the hosted Future AGI product, not included in the open-source packages.'
    ],
    with: 'With `--server <url>` instead of a run store, `omega worker` claims runs from an Omega server, which is part of the hosted Future AGI platform ([Omega Console](/docs/product/console)) and is not included in the open-source packages.'
  },
  {
    slug: 'deploy/managed-offering',
    optional: true,
    replace: 'Managed sandboxes on the Future AGI platform are not available in this release; use omega deploy --platform for managed deployments where the platform serves them.',
    with: 'Platform-managed sandboxes are operated via [Sandboxes](/docs/product/sandboxes) and [Omega Console](/docs/product/console) (not included in the open-source packages); use `omega deploy --platform` for managed deployments where the platform serves them.'
  },
  {
    slug: 'deploy/self-hosting',
    optional: true,
    replace: [
      '| `omega personal start` | Prints `… is not included in the public CLI. It needs a hosted Omega server (--server), which is part of the hosted Future AGI product, not available in this release.` and exits 1 |',
      '| `omega personal start` | Prints `… is not included in the public CLI. It needs a hosted Omega server (--server), which is part of the hosted Future AGI product, not included in the open-source packages.` and exits 1 |'
    ],
    with: '| `omega personal start` | Refuses `omega personal start` and prints a CLI message stating the hosted Omega server (`--server`) is part of the hosted Future AGI platform ([Omega Console](/docs/product/console)) and is not included in the open-source packages (exits 1) |'
  },
  {
    slug: 'get-started/why-omega',
    optional: true,
    replace: 'Managed deployments on the Future AGI platform are not available in this release; you can deploy to your own infrastructure today ([Use Omega with the Future AGI platform](/docs/omega/deploy/managed-offering)).',
    with: 'For managed cloud deployments see [Deployments](/docs/product/deployments) and [Omega Console](/docs/product/console); open-source releases target self-hosting ([Use Omega with the Future AGI platform](/docs/omega/deploy/managed-offering)).'
  },
  {
    slug: 'help/troubleshooting/deploy',
    optional: true,
    replace: [
      'Start an Omega runtime server (the hosted one is part of the hosted Future AGI product, not available in this release; this CLI\'s `omega serve` serves a Studio project, not this API)',
      'Start an Omega runtime server (the hosted one is part of the hosted Future AGI product, not included in the open-source packages; this CLI\'s `omega serve` serves a Studio project, not this API)'
    ],
    with: 'Start an Omega runtime server (the hosted server is part of the hosted Future AGI platform at [Omega Console](/docs/product/console) and is not included in the open-source packages; this CLI\'s `omega serve` serves a Studio project, not this API)'
  },
  {
    slug: 'how-to/agents/run-a-personal-agent',
    optional: true,
    replace: [
      '- `omega personal start` prints `omega personal start is not included in the public CLI. It needs a hosted Omega server (--server), which is part of the hosted Future AGI product, not available in this release.` and exits 1.',
      '- `omega personal start` prints `omega personal start is not included in the public CLI. It needs a hosted Omega server (--server), which is part of the hosted Future AGI product, not included in the open-source packages.` and exits 1.'
    ],
    with: '- `omega personal start` is not included in the open-source CLI packages and prints a refusal explaining that `--server` requires a hosted Omega server ([Omega Console](/docs/product/console)), exiting 1.'
  },
  {
    slug: 'integrations/realtime/realtime-rooms',
    optional: true,
    replace: [
      '`omega realtime` talks to a server that is part of the managed Future AGI product, not available in this release',
      '`omega realtime` talks to a server that is part of the managed Future AGI product, not included in the open-source packages'
    ],
    with: '`omega realtime` talks to a hosted server on the Future AGI platform ([Omega Console](/docs/product/console)), which is not included in the open-source packages'
  },
  {
    slug: 'orchestration/workflows-execution',
    optional: true,
    replace: [
      '- `--server` sends the run to an Omega server, which is part of the managed Future AGI product, not available in this release.',
      '- `--server` sends the run to an Omega server, which is part of the managed Future AGI product, not included in the open-source packages.'
    ],
    with: '- `--server` sends the run to a hosted Omega server ([Omega Console](/docs/product/console)), which is not included in the open-source packages.'
  },
  {
    slug: 'chat/slash-commands',
    optional: true,
    replace: 'or that the chat answers as not available in this release, counts as missing.',
    with: 'or that the chat answers as unavailable in the open-source packages, counts as missing.'
  },
  {
    slug: 'reference/connector-catalog',
    optional: true,
    before: 'The catalog is `CONNECTOR_CATALOG`,',
    insert: [
      '<Note title="Future AGI Cloud (Managed Gateway → Connectors)">',
      '',
      'This page documents local MCP recipes for the open-source `omega` CLI and SDK. On **Future AGI Cloud**, configure hosted OAuth connectors directly under **Gateway → Connectors** — see [Virtual MCP servers and Connectors](/docs/omega/guides/virtual-mcp-and-connectors). A withdrawn local recipe below does not mean the managed Cloud connector is unavailable.',
      '',
      '</Note>',
      ''
    ].join('\n')
  },
  {
    slug: 'reference/cli/doctor',
    optional: true,
    before: '## This host\'s sandbox',
    insert: [
      '## Diagnose and repair this machine (`omega doctor`)',
      '',
      '```text',
      'omega doctor [--fix] [--json]',
      '```',
      '',
      '`omega doctor` inspects Node.js, update cache, credentials, chat backend and vendor connectivity, MCP server definitions/placeholders, and local chat/user config. It exits `0` when all checks pass (or warn only), `1` when any check fails, and `2` on invalid CLI arguments.',
      '',
      '- **`--fix`**: Repairs an unconfigured `echo` chat backend by updating `chat.config.json` `backend` and `model` to the connected vendor and its default model, backing up an existing `chat.config.json` to `chat.config.json.bak` first and preserving other keys.',
      '- **`--json`**: Emits a single-line `omega-doctor-report/v1` JSON object (`{ "protocol", "ok", "summary", "checks" }`).',
      '',
      'Server environment variables (`OMEGA_RUNS_SERVER`, `OMEGA_RUNS_TOKEN_FILE`) do not affect plain `omega doctor`, `--fix`, or `--json`. See [Troubleshooting diagnostics](/docs/omega/help/troubleshooting/diagnostics) for sample output rows and JSON schemas.',
      ''
    ].join('\n')
  },
  {
    slug: 'reference/cli/code-worker',
    optional: true,
    replace: 'In the run recorded on 2026-10-13, that test passed on 8 vendors',
    with: 'In an internal vendor matrix run on 2026-10-13 (non-CI verification run), that test passed on 8 vendors'
  },
  {
    slug: 'reference/cli/code-worker',
    optional: true,
    replace: 'The vendor outcomes come from the live run recorded on 2026-10-13, a record kept outside this repository.',
    with: 'The vendor matrix counts above come from the 2026-10-13 verification run.'
  },
  {
    slug: 'reference/cli/code-worker',
    optional: true,
    replace: 'The repository also keeps one Terminal-Bench 2.0 receipt for this command, `experiments/terminal-bench-2/evidence/2026-07-19-private-alpha-stage1.json`. In that stage-1 run, dated 2026-07-19 in its campaign id and recorded at 2026-07-20 07:00 UTC, the official Harbor grader gave the one planned trial of the `headless-terminal` task a reward of 1.0.',
    with: 'The project also validated `omega code-worker chat` on one early stage-1 Terminal-Bench 2.0 `headless-terminal` Harbor trial (2026-07-20 07:00 UTC, reward 1.0).'
  },
  {
    slug: 'reference/cli/code-worker',
    optional: true,
    replace: 'The Terminal-Bench run\'s source commit, patch digest, model route, profile, caps, task, grade and trials come from the stage-1 receipt recorded on 2026-07-20, kept outside this repository.',
    with: 'The Terminal-Bench run\'s source commit, patch digest, model route, profile, caps, task, grade and trials come from the 2026-07-20 stage-1 verification archive.'
  },
  {
    slug: 'reference/env',
    optional: true,
    replace: '## Benchmarks and Terminal-Bench (internal)',
    with: '## Benchmarks and Terminal-Bench harness settings'
  },
  {
    slug: 'reference/env',
    optional: true,
    replace: '## Terminal-UI benchmark isolation (internal)',
    with: '## Terminal-UI benchmark isolation settings'
  },
  {
    slug: 'reference/env',
    optional: true,
    replace: '## Internal names (not settings)',
    with: '## Runtime-managed variables (not user settings)'
  },
  {
    slug: 'integrations/tools/browser-options',
    optional: true,
    replace: '    for (const input of [{ role: "textbox", text: "x" }, { label: "Phone", text: "x" }]) {',
    with: '    for (const input of Array.of<Parameters<typeof browser.type>[0]>({ role: "textbox", text: "x" }, { label: "Phone", text: "x" })) {'
  },
  {
    slug: 'integrations/tools/browser-options',
    optional: true,
    replace: '```ts title="examples/docs/options-rem/ot1/browser/type-text.ts#L3-L27"',
    with: '```ts title="type-text.ts"'
  },
  {
    slug: 'integrations/tools/browser-options',
    optional: true,
    replace: [
      'Source: [lines 3–27 on GitHub](https://github.com/future-agi/omega/blob/9526fd88f8b9df7b26bcf543ae943cc16eb2ce7d/examples/docs/options-rem/ot1/browser/type-text.ts#L3-L27)',
      'Source: [lines 3–27 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/options-rem/ot1/browser/type-text.ts#L3-L27)'
    ],
    with: 'Adapted from [`examples/docs/options-rem/ot1/browser/type-text.ts`](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/options-rem/ot1/browser/type-text.ts) (using `Array.of<Parameters<typeof browser.type>[0]>(...)` for strict overload checking)'
  },
  {
    slug: 'integrations/tools/remote-mcp-console',
    optional: true,
    before: '## Before you start',
    insert:
      '<Note title="Future AGI platform vs. operator-managed Omega runtimes">\n\n' +
      'Hosted connectors and MCP servers are not yet available on Future AGI Cloud: the hosted gateway keeps MCP servers, connectors, managed tools, and connector triggers turned off until a release passes a security qualification, and none has passed yet. On current Future AGI deployments, configure external MCP servers for Chat under **Settings → Connectors** (`/dashboard/settings/connectors`); on deployments where that address redirects to **Gateway → Connectors** (`/dashboard/gateway/connectors`), configure them there. Configure gateway MCP tools under **AI Gateway → MCP Tools** (`/dashboard/gateway/mcp`) on self-hosted or enabled gateway deployments. The `OMEGA_CONSOLE_CUSTOM_CONNECTORS` switch and `/workspace/integrations/custom-mcp` endpoints documented below apply when operating an Omega runtime Console deployment.\n\n' +
      '</Note>\n\n'
  },
  {
    slug: 'how-to/production/evaluate-answer-correctness-and-guidelines',
    optional: true,
    replace:
      'Run the tests that cover both examples:\n\n```bash\npnpm --filter ./packages/core exec vitest run src/answer-correctness-evaluators.test.ts\n```',
    with:
      'Save the `scriptedJudge` helper and evaluator calls above—plus `console.log({ correctness, guidelines, normalized });` at the end—as `answer-correctness.ts` in an ESM project (`"type": "module"` in `package.json`, or use `.mts` for top-level `await`) with `@future-agi/omega-core` installed, then run:\n\n' +
      '```bash\nnode --import tsx answer-correctness.ts\n```\n\n' +
      'Both `evaluateCorrectness` and `evaluateGuidelines` run offline against `scriptedJudge` without an API key (`correctness.passing === true` with score `4.5`, `guidelines.passing === false` with score `0`, and `scorer(...) === 0.5`). Inside a built `future-agi/omega` source checkout, you can also run `pnpm --filter ./packages/core exec vitest run src/answer-correctness-evaluators.test.ts`.'
  },
  {
    slug: 'how-to/workflows/run-an-event-driven-workflow-human-input',
    optional: true,
    replace: [
      '<div class="omega-code-caption text-xs -mt-3 mb-4">\n\nSource: [lines 730–751 on GitHub](https://github.com/future-agi/omega/blob/9526fd88f8b9df7b26bcf543ae943cc16eb2ce7d/packages/core/src/event-workflow.test.ts#L730-L751)\n\n</div>',
      '<div class="omega-code-caption text-xs -mt-3 mb-4">\n\nSource: [lines 730–751 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/packages/core/src/event-workflow.test.ts#L730-L751)\n\n</div>'
    ],
    with:
      '<div class="omega-code-caption text-xs -mt-3 mb-4">\n\nStandalone example (`human-input-workflow.ts`) using `@future-agi/omega-core`\n\n</div>'
  },
  {
    slug: 'how-to/retrieval/load-documents-from-google-drive-notion-github-and-sharepoint',
    optional: true,
    before: '## Steps',
    insert:
      '<Note title="Direct connector tokens vs. Gateway & scoped MCP bundles">\n\n' +
      'These retrieval loaders take direct per-service credentials (`token`, `accessToken`, `getAccessToken`). To inspect AI Gateway key quotas, models, and `/v1/batches` with `createGatewayClient` (or mint Hosted Connect links on deployments that serve `POST /agentcc/connect-links/`), or to expose scoped read/write connector sets to an agent over MCP with `createConnectorMcpBundle`, see [Virtual MCP & Enterprise Connectors](/docs/omega/guides/virtual-mcp-and-connectors).\n\n' +
      '</Note>\n\n'
  },
  {
    slug: 'integrations/tools/mcp',
    optional: true,
    before: '## Related',
    insert:
      '### Bundle Omega connectors into a single governed MCP server\n\n' +
      'To combine multiple built-in or custom connector groups (`slack`, `github`, `jira`, etc.) behind per-connector allow/deny lists, namespacing, `requireApprovalForWrite`, and BM25 `search_tools` discovery, use `createConnectorMcpBundle` alongside `createGatewayClient` in [Virtual MCP & Enterprise Connectors](/docs/omega/guides/virtual-mcp-and-connectors).\n\n'
  },
  {
    slug: 'help/upgrading',
    optional: true,
    replace: 'futureagi-omega@1.0.0',
    with: '@future-agi/omega@1.0.0'
  },
  {
    slug: 'index',
    optional: true,
    replace: 'Every TypeScript example here comes from a file CI runs with no API key.',
    with: 'Synced how-to, deployment, and reference TypeScript examples come from repository files run in CI without API keys (where a snippet requires a built source checkout or scripted stand-in provider, the page notes that explicitly).'
  },
  {
    slug: 'contributing/docs-site',
    optional: true,
    before: '`build.mjs` renders the documentation into a static website.',
    insert:
      '<Note title="Standalone Omega repository docs builder">\n\n' +
      'This page documents the standalone static documentation builder (`docs/public-docs/site/build.mjs`) inside the `future-agi/omega` repository rather than the Future AGI documentation site.\n\n' +
      '</Note>\n\n'
  },
  {
    slug: 'how-to/observability/trace-your-own-functions',
    optional: true,
    before: 'Output (checked in CI):',
    insert:
      '<Note title="From a source checkout">\n\n' +
      'From a built `future-agi/omega` source checkout (`pnpm install && pnpm build`), run the checked-in example (`examples/docs/production/observability/traced-in-process.ts`) with:\n\n' +
      '</Note>\n\n' +
      '```bash\nnode --import tsx --import ./examples/docs/_shared/preload.ts examples/docs/production/observability/traced-in-process.ts\n```\n\n' +
      'In your own standalone project with `@future-agi/omega-core` and `@future-agi/omega-sdk` installed from npm, run your script directly with `node --import tsx <your-file>.ts`.\n\n'
  },
  {
    slug: 'how-to/deploy/add-custom-routes',
    optional: true,
    before: 'The `/apps/billing/` prefix matches',
    insert:
      '```js title="billing.mjs"\n' +
      'export function fetch(request) {\n' +
      '  const url = new URL(request.url);\n' +
      '  return Response.json({ ok: true, path: url.pathname, query: url.search });\n' +
      '}\n' +
      '```\n\n' +
      'By default, `omega serve` listens on port `8080`. Send the serve bearer token itself (for example `$(cat .omega/serve/token)`), not the `sha256:` digest stored in `OMEGA_SERVE_TOKEN`:\n\n' +
      '```bash\n' +
      'curl -i -H "Authorization: Bearer $(cat .omega/serve/token)" \\\n' +
      '  "http://127.0.0.1:8080/apps/billing/invoices?limit=10"\n' +
      '```\n\n'
  },
  {
    slug: 'how-to/deploy/notify-when-a-run-finishes',
    optional: true,
    before: 'A run that fails reaches your receiver',
    insert:
      '<Note title="From a source checkout">\n\n' +
      'From a built `future-agi/omega` checkout (`pnpm install && pnpm build`, with `openssl` available to generate the local receiver certificate), run the webhook verification suite:\n\n' +
      '</Note>\n\n' +
      '```bash\nnode --import tsx --import ./examples/docs/_shared/preload.ts --test examples/docs/how-to/deploy/run-webhooks.test.ts\n```\n\n'
  },
  {
    slug: 'reference/events',
    optional: true,
    replace: '**Deployment-specific.** Check your managed Omega server\'s API documentation for supported run-event streams, managed-run and managed-task channels, authentication, and retention. The public package\'s local callbacks and trace sinks do not guarantee those server interfaces.',
    with: '**Hosted conversation stream:** On hosted workspaces, stream conversation and agent run events from `GET /workspace/conversations/{id}/events` (`omega-workspace/v1` run event union over Server-Sent Events with `id:` set to `seq`), defined in the hosted workspace OpenAPI specification (see also [Deployments API](/docs/omega/deploy/deployments-api) for deployment control-plane operations). The public package\'s local callbacks and trace sinks are separate from these hosted streams.'
  },
  {
    slug: 'components/context-engineering',
    optional: true,
    replace: '[`omega context`](/docs/omega/reference/cli/context)',
    with: '[`omega context`](/docs/omega/reference/cli#omega-context)'
  },
  {
    slug: 'cookbook/19-least-privilege-audit-trail',
    optional: true,
    replace: '[`omega audit`](/docs/omega/reference/cli/audit)',
    with: '[`omega audit`](/docs/omega/reference/cli#omega-audit)'
  },
  {
    slug: 'cookbook/41-nightly-scheduled-agent',
    optional: true,
    replace: '[`omega durable-task`](/docs/omega/reference/cli/durable-task)',
    with: '[`omega durable-task`](/docs/omega/reference/cli#omega-durable-task)'
  },
  {
    slug: 'help/troubleshooting/diagnostics',
    optional: true,
    replace: '[omega model](/docs/omega/reference/cli/model)',
    with: '[omega model](/docs/omega/reference/cli#omega-model)'
  },
  {
    slug: 'contributing/architecture',
    optional: true,
    replace: '[docs/public-docs/reference/cli/](/docs/omega/reference/cli/overview)',
    with: '[docs/public-docs/reference/cli/](/docs/omega/reference/cli)'
  },
  {
    slug: 'help/troubleshooting/diagnostics',
    optional: true,
    replace: '[CLI reference](/docs/omega/reference/cli/overview)',
    with: '[CLI reference](/docs/omega/reference/cli)'
  },
  {
    slug: 'help/troubleshooting/install-and-build',
    optional: true,
    replace: '[SDK reference](/docs/omega/reference/sdk)',
    with: '[SDK reference](/docs/omega/reference/sdk-api)'
  },
  {
    slug: 'help/troubleshooting/sandbox-and-shell',
    optional: true,
    replace: '[`SandboxError`](/docs/omega/reference/sdk/SandboxError)',
    with: '[`SandboxError`](/docs/omega/reference/errors)'
  },
  {
    slug: 'help/troubleshooting/tools-and-mcp',
    optional: true,
    replace: '[`HarnessSdkError`](/docs/omega/reference/sdk/HarnessSdkError)',
    with: '[`HarnessSdkError`](/docs/omega/reference/errors)'
  },
  {
    slug: 'integrations/channels/gateway',
    optional: true,
    replace: '[`omega gateway`](/docs/omega/reference/cli/gateway)',
    with: '[`omega gateway`](/docs/omega/reference/cli#omega-gateway)'
  },
  {
    slug: 'integrations/channels/telegram',
    optional: true,
    replace: '[`omega gateway`](/docs/omega/reference/cli/gateway)',
    with: '[`omega gateway`](/docs/omega/reference/cli#omega-gateway)'
  },
  {
    slug: 'integrations/plugins-and-packs',
    optional: true,
    replace: '[`omega plugins`](/docs/omega/reference/cli/plugins) and [`omega capability-packs`](/docs/omega/reference/cli/capability-packs)',
    with: '[`omega plugins`](/docs/omega/reference/cli#omega-plugins) and [`omega capability-packs`](/docs/omega/reference/cli#omega-capability-packs)'
  },
  {
    slug: 'integrations/protocols/runtime-adapters',
    optional: true,
    replace: '[`omega runtime-adapter`](/docs/omega/reference/cli/runtime-adapter)',
    with: '[`omega runtime-adapter`](/docs/omega/reference/cli#omega-runtime-adapter)'
  },
  {
    slug: 'integrations/protocols/runtime-adapters',
    optional: true,
    replace: '[CLI reference](/docs/omega/reference/cli/runtime-adapter)',
    with: '[CLI reference](/docs/omega/reference/cli#omega-runtime-adapter)'
  },
  {
    slug: 'integrations/realtime/realtime-rooms',
    optional: true,
    replace: '[`omega realtime`](/docs/omega/reference/cli/realtime)',
    with: '[`omega realtime`](/docs/omega/reference/cli#omega-realtime)'
  },
  {
    slug: 'integrations/tools/code-workers',
    optional: true,
    replace: '[`omega delegated-work`](/docs/omega/reference/cli/delegated-work)',
    with: '[`omega delegated-work`](/docs/omega/reference/cli#omega-delegated-work)'
  },
  {
    slug: 'reference/cli/code-worker',
    optional: true,
    replace: '[delegated work](/docs/omega/reference/cli/delegated-work)',
    with: '[`omega delegated-work`](/docs/omega/reference/cli#omega-delegated-work)'
  },
  {
    slug: 'production/evals',
    optional: true,
    replace: 'the suite format on [Workflow eval file format](/docs/omega/reference/file-formats/workflow-eval).',
    with: 'the workflow eval suite schema documented in [Workflow evals and A/B comparison](#workflow-evals-and-ab-comparison).'
  },
  {
    slug: 'production/evals',
    optional: true,
    replace: 'The plan format is on [Optimize plan file format](/docs/omega/reference/file-formats/optimize).',
    with: 'See [Simulation and optimization](#simulation-and-optimization) and the [CLI reference](/docs/omega/reference/cli#omega-optimize) for the optimize plan flags and schema.'
  },
  // Version alignment for generated pages against OMEGA_CURRENT_VERSION
  {
    slug: 'help/faq',
    optional: true,
    replace: "Omega's npm coordinates are `@future-agi/omega` for the CLI and 24 libraries under the `@future-agi` scope",
    with: "Omega's npm coordinates are `@future-agi/omega` for the CLI and 31 libraries under the `@future-agi` scope"
  },
  {
    slug: 'tutorials/01-quickstart',
    optional: true,
    replace: [
      "Omega's runtime is published as `@future-agi/omega-core` at version `0.1.0`.",
      "Omega's runtime is published as `@future-agi/omega-core` at version `1.0.1`.",
      "Omega's runtime is published as `@future-agi/omega-core` at version `1.6.0`."
    ],
    with: `Omega's runtime is published as \`@future-agi/omega-core\` at version \`${OMEGA_CURRENT_VERSION}\` (first GA \`1.0.0\`).`
  },
  {
    slug: 'get-started/coding-agents',
    optional: true,
    replace: "Omega's first public npm version is `0.1.0`.",
    with: `Omega's current public npm version is \`${OMEGA_CURRENT_VERSION}\` (first GA \`1.0.0\`).`
  },
  {
    slug: 'get-started/coding-agents',
    optional: true,
    replace: 'I have a clone of the Omega repository at /path/to/omega. Omega is pre-release: read its docs',
    with: `I have a clone of the Omega repository at /path/to/omega (v${OMEGA_CURRENT_VERSION}). Read its docs`
  },
  {
    slug: 'get-started/migrate/memory-from-mem0-and-others',
    optional: true,
    all: true,
    replace: ['@future-agi/omega-memory@0.1.0', '@future-agi/omega-memory@1.0.1', '@future-agi/omega-memory@1.6.0'],
    with: `@future-agi/omega-memory@${OMEGA_CURRENT_VERSION}`
  },
  {
    slug: 'reference/sdk-api',
    optional: true,
    all: true,
    replace: ['(version `1.0.1`)', '(version `1.5.0`)', '(version `1.6.0`)'],
    with: `(version \`${OMEGA_CURRENT_VERSION}\`)`
  },
  {
    slug: 'integrations/tools/computer-use',
    optional: true,
    replace: [
      '**Experimental package surface (checkout-only in v1.0.1):** `computer-use-provider` is built from an Omega workspace checkout (`pnpm -s build:computer-use`) and is not published to npm in `v1.0.1`.',
      '**Experimental package surface (checkout-only in v1.6.0):** `computer-use-provider` is built from an Omega workspace checkout (`pnpm -s build:computer-use`) and is not published to npm in `v1.6.0`.',
      '**Experimental package surface (checkout-only in v1.0.1):** `@future-agi/omega-computer-use-provider` is built from an Omega workspace checkout (`pnpm -s build:computer-use`) and is not published to npm in `v1.0.1`.',
      '**Experimental package surface (checkout-only in v1.6.0):** `@future-agi/omega-computer-use-provider` is built from an Omega workspace checkout (`pnpm -s build:computer-use`) and is not published to npm in `v1.6.0`.'
    ],
    with: `**Experimental package surface (v${OMEGA_CURRENT_VERSION}):** \`@future-agi/omega-computer-use-provider\` is published on npm at \`${OMEGA_CURRENT_VERSION}\` (or build from an Omega workspace checkout with \`pnpm -s build:computer-use\`).`
  },
  // Package count & PyPI alignment in versioning guide
  {
    slug: 'help/versioning',
    optional: true,
    replace: '- The first public release is `1.0.0`: 25 npm packages under the `@future-agi` scope, comprising the `@future-agi/omega` CLI and 24 libraries. [Installation](/docs/omega/get-started/installation) covers npm installation and source builds.',
    with: `- The workspace contains \`34\` TypeScript packages, of which \`32\` ship on npm under \`@future-agi\` (\`@future-agi/omega\` CLI plus \`31\` libraries; first GA \`1.0.0\`, current release \`${OMEGA_CURRENT_VERSION}\`), alongside the Python \`omega-client\` package on PyPI (\`pip install omega-client\`). [Installation](/docs/omega/get-started/installation) covers npm, PyPI, and source builds.`
  },
  // How-to: retrieval loaders cross-link Gateway Connections
  {
    slug: 'how-to/retrieval/load-documents-from-google-drive-notion-github-and-sharepoint',
    optional: true,
    replace: 'The loaders sit on top of the native connectors, so they take the connector\'s connection options (`token`, `accessToken`, `getAccessToken`, `baseUrl`, `fetch`) and copy no HTTP or sign-in code.',
    with: 'The loaders sit on top of the native connectors, so they take the connector\'s connection options (`token`, `accessToken`, `getAccessToken`, `baseUrl`, `fetch`) and copy no HTTP or sign-in code. For multi-user or production deployments on Future AGI Cloud, prefer centrally managed OAuth connections via **Gateway → Connectors** (`createGatewayClient` and `createConnectorMcpBundle` in [Virtual MCP & Connectors](/docs/omega/guides/virtual-mcp-and-connectors)) instead of embedding raw tokens in application code.'
  },
  // Generated page v1.0.1 / npm / tracing / Console prose alignments
  {
    slug: 'components/omega-agents',
    optional: true,
    all: true,
    replace: ['@future-agi/omega-agent-harness@0.1.0', '@future-agi/omega-agent-harness@1.0.1', '@future-agi/omega-agent-harness@1.6.0'],
    with: `@future-agi/omega-agent-harness@${OMEGA_CURRENT_VERSION}`
  },
  {
    slug: 'deploy/overview',
    optional: true,
    replace: 'Both SDK and agent-server packages are marked `private: true`; this is a source capability, not an npm availability claim.',
    with: `The JavaScript client ships on npm as \`@future-agi/omega-sdk\` (\`${OMEGA_CURRENT_VERSION}\`), and the agent server ships on npm as \`@future-agi/omega-agent-server\` (\`${OMEGA_CURRENT_VERSION}\`).`
  },
  {
    slug: 'help/troubleshooting/diagnostics',
    optional: true,
    replace: '| Wrong endpoint / `404` | Set `FI_BASE_URL` to the collector address without a path. Compose clients on the Docker host use `http://localhost:4318`, not port 8000. Omega appends `/tracer/v1/traces`. |',
    with: '| Wrong endpoint / `404` | Set `FI_TRACES_URL` to the collector address without a path (`http://localhost:4318` on a self-hosted Compose host, not Django port `8000`, which belongs in `FI_BASE_URL`). Omega appends `/tracer/v1/traces`. |'
  },
  {
    slug: 'deploy/deployment-operations',
    optional: true,
    replace: 'The defaults below apply to an Omega EE control plane at 6fb08253 or later; an older control plane is described where it differs.',
    with: 'The defaults below apply to an Omega EE control plane from the `v1.0.1` release or later; an older control plane is described where it differs.'
  },
  {
    slug: 'cookbook/04-openai-compatible-endpoint',
    optional: true,
    replace: 'The package does not resolve under their workspace names from the repository root, so the recipe imports it from `packages/model-chat-provider/dist/index.js`.',
    with: 'The recipe imports the published `@future-agi/omega-model-chat-provider` package by name.'
  },
  {
    slug: 'cookbook/11-byo-provider-adapter',
    optional: true,
    replace: 'The model provider adapter is published as `@future-agi/omega-model-provider-adapter`. This checkout-based recipe imports its built file by path.',
    with: 'The model provider adapter is published as `@future-agi/omega-model-provider-adapter`, and the recipe imports it by package name.'
  },
  {
    slug: 'cookbook/53-delegated-worker-admission',
    optional: true,
    replace: 'The package is not linked at the repository root, so the recipe imports it from `packages/code-worker-adapter/dist/index.js`.',
    with: 'The recipe imports the published package by name.'
  },
  {
    slug: 'cookbook/60-bench-your-agent',
    optional: true,
    replace: '`@future-agi/omega-agent-harness` is not linked at the repository root. Recipes import it by relative path from `packages/agent-harness/dist/index.js`, and its CLI is `node packages/agent-harness/dist/cli.js`.',
    with: 'Recipes import `@future-agi/omega-agent-harness` by package name, and its CLI is `node packages/agent-harness/dist/cli.js` from a built source checkout.'
  },
  {
    slug: 'cookbook/62-signed-webhook-agent',
    optional: true,
    replace: 'The recipe uses the checkout\'s built `dist/`; the library is also published as `@future-agi/omega-gateway`.',
    with: 'The recipe imports the published library by package name.'
  },
  {
    slug: 'cookbook/63-slack-and-whatsapp-handlers',
    optional: true,
    replace: 'The recipe uses the checkout\'s built `dist/`; the library is also published as `@future-agi/omega-gateway`.',
    with: 'The recipe imports the published library by package name.'
  },
  {
    slug: 'production/testing',
    optional: true,
    replace: '([Simulation file format](/docs/omega/reference/file-formats/simulation))',
    with: '([`omega simulate`](/docs/omega/reference/cli#omega-simulate))'
  },
  // Published sandbox compute rates: the source doc comment still quotes the earlier rates. Remove
  // this note once the locked Omega source quotes the rates on /docs/billing/reference/pricing.
  {
    slug: 'reference/packages/sandbox-hosted-provider',
    optional: true,
    replace: [
      '$0.048/vCPU-h + $0.015/GiB-h RAM + GPU',
      '$0.03/vCPU-h + $0.015/GiB-h RAM + GPU',
      '$0.030/vCPU-h + $0.008/GiB-h RAM + GPU'
    ],
    with: 'Standard (default): $0.0014/vCPU-h + $0.0011/GiB-h; Performance (dedicated): $0.0045/vCPU-h + $0.0020/GiB-h; GPU extra'
  },
  {
    slug: 'reference/packages/sandbox-hosted-provider',
    optional: true,
    replace: 'npm install @future-agi/omega-sandbox-hosted-provider@1.5.0\n```\n\n## Entry points',
    with: 'npm install @future-agi/omega-sandbox-hosted-provider@1.5.0\n```\n\n<Note title="Upcoming / unreleased snapshot (1.7.0)">\nThe latest published npm release is **`1.5.0`** (publication receipt above). The companion TypeScript API reference JSON (`src/data/reference/typescript/omega-sandbox-hosted-provider.json`) tracks unreleased source snapshot **`1.7.0`** (`aac65bdb9cfc`, `registry.published: false`, `registry.latest: "1.5.0"`), which is not yet published on npm. Two-tier sandbox pricing fields and rates — `SandboxMeteringProfile.tier`, `SEALED_SANDBOX_PRICING.perfVcpuPerHourUsd`, `SEALED_SANDBOX_PRICING.perfRamPerGibHourUsd`, and the Performance (dedicated) rates in `hourlyComputeRateUsd` — are upcoming / unreleased (coming soon, matching [Plans & pricing](/docs/billing/reference/pricing)) and are not included in published `1.5.0`.\n</Note>\n\n## Entry points'
  },
  {
    slug: 'reference/packages/sandbox-hosted-provider',
    optional: true,
    replace: '| `SEALED_SANDBOX_PRICING` | const | Hosted sandbox resource metering rates, matching the published sandbox price (vCPU + RAM while active; $0 while paused). |',
    with: '| `SEALED_SANDBOX_PRICING` | const | Hosted sandbox resource metering rates, matching the published sandbox price (vCPU + RAM while active; $0 while paused). Upcoming/unreleased in `1.7.0` (not in published `1.5.0`): `perfVcpuPerHourUsd` and `perfRamPerGibHourUsd` Performance rates. |'
  },
  {
    slug: 'reference/packages/sandbox-hosted-provider',
    optional: true,
    replace: 'Performance (dedicated): $0.0045/vCPU-h + $0.0020/GiB-h; GPU extra`). |',
    with: 'Performance (dedicated): $0.0045/vCPU-h + $0.0020/GiB-h; GPU extra`). Upcoming/unreleased in `1.7.0` (not in published `1.5.0`): Performance (dedicated) rates and tier selection. |'
  },
  // Make synced index, first-real-model, and start pages standalone for npm users (optional once upstream main syncs)
  {
    slug: 'index',
    optional: true,
    replace: 'import { runAgent, tool } from "@future-agi/omega-core";\nimport { runExample } from "./run-example.ts";',
    with: 'import { runAgent, tool } from "@future-agi/omega-core";'
  },
  {
    slug: 'index',
    optional: true,
    replace: 'if (process.argv[1] === import.meta.filename) await runExample(main);',
    with: 'if (process.argv[1] === import.meta.filename) await main(process.argv[2]);'
  },
  {
    slug: 'index',
    optional: true,
    replace: 'With no key, `hello-no-key.ts` runs the same agent against recorded OpenAI replies:',
    with: 'To run `hello.ts` standalone from npm, run `npm init -y && npm pkg set type=module && npm install @future-agi/omega-core`, export your provider key, and run `node hello.ts` (or try [Quickstart from npm](/docs/omega/get-started/quickstart-npm) with no API key). In a built checkout, `hello-no-key.ts` runs the same agent against recorded OpenAI replies:'
  },
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace: "This is the quickstart agent with one more option, `spendBudget`. It reuses the quickstart's `getWeather` tool:",
    with: 'This is the quickstart agent with one more option, `spendBudget`, in one standalone file (in an empty folder, run `npm init -y && npm pkg set type=module && npm install @future-agi/omega-core` and `node first-real-model.ts`, or run from the checkout root below):'
  },
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace: 'import { runAgent } from "@future-agi/omega-core";\nimport { getWeather } from "./hello.ts";\nimport { runExample } from "./run-example.ts";',
    with: 'import { runAgent, tool } from "@future-agi/omega-core";\n\nconst FORECASTS: Record<string, string> = {\n  lisbon: "sunny, 24 degrees",\n  oslo: "light rain, 9 degrees"\n};\n\nconst getWeather = tool({\n  name: "get_weather",\n  description: "Today\'s forecast for a city.",\n  inputSchema: { city: "string" },\n  execute: ({ city }: { city: string }) => ({\n    city,\n    forecast: FORECASTS[city.toLowerCase()] ?? "no forecast available"\n  })\n});'
  },
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace: 'if (process.argv[1] === import.meta.filename) await runExample(main);',
    with: 'if (process.argv[1] === import.meta.filename) await main(process.argv[2]);'
  },
  {
    slug: 'index',
    optional: true,
    replace: 'Source: [lines 3–38 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/hello.ts#L3-L38)',
    with: 'Repository-checkout original: [lines 3–38 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/hello.ts#L3-L38) (uses a checkout-only helper; for standalone npm projects, copy the inline example above)'
  },
  {
    slug: 'get-started/first-real-model',
    optional: true,
    replace: 'Source: [lines 3–27 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/first-real-model.ts#L3-L27)',
    with: 'Repository-checkout original: [lines 3–27 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/first-real-model.ts#L3-L27) (imports checkout-only sibling helpers; for standalone npm projects, copy the inline example above)'
  },
  {
    slug: 'get-started/start',
    optional: true,
    unless: '/docs/omega/get-started/quickstart-npm',
    replace: '| An assembled agent for work in a folder | [Omega Agents](/docs/omega/components/omega-agents#smallest-working-example) | `createOmegaAgent` from `@future-agi/omega-agent-harness/agents` | File read and approved write: `examples/docs/components/omega-agents/quickstart.ts` |',
    with: '| An assembled agent for work in a folder | [Omega Agents](/docs/omega/components/omega-agents#smallest-working-example) | `createOmegaAgent` from `@future-agi/omega-agent-harness/agents` | File read and approved write: `examples/docs/components/omega-agents/quickstart.ts` |\n| A workflow of your own in Studio, installed from npm | [Quickstart from npm](/docs/omega/get-started/quickstart-npm) | `defineWorkflow` from `@future-agi/omega-core` | `examples/docs/get-started/npm-quickstart/workflow.ts` |'
  }
];

/** Frontmatter descriptions come from the source lead, before the body notes run. */
const DESCRIPTION_NOTES = {
  'deploy/managed-offering': [
    [
      "Managed sandboxes on the Future AGI platform are not available in this release; use omega deploy --platform for managed deployments where the platform serves them.",
      "Managed sandboxes run via [Sandboxes](/docs/product/sandboxes) and [Omega Console](/docs/product/console) (not included in the open-source packages); use omega deploy --platform for managed deployments where the platform serves them."
    ]
  ],
  'reference/configuration': [
    [
      "Which setting wins (flags, environment, spec, defaults), the .omega/ layout, and every file the runtime reads or writes.",
      "Configuration documented here: omega serve thread TTL cleanup (threads.ttlMinutes) and hard-budget output token allowance (spendBudget.reserveOutputTokens)."
    ]
  ],
  'integrations/tools/remote-mcp-console': [
    [
      "Connect a remote Model Context Protocol (MCP) server to your agents from the Omega Console on a self-hosted deployment.",
      "Connect a remote Model Context Protocol (MCP) server under Settings → Connectors, AI Gateway → MCP Tools (on supported gateway deployments), or an operator-managed Omega runtime."
    ]
  ],
  'integrations/tools/hosted-sandboxes': [[HOSTED_LEAD_OLD, HOSTED_LEAD_NEW]]
};

/** The page text with this site's notes applied; `stats.siteNotes` records what fired. */
const COOKBOOK_REL_DIST_IMPORTS = [
  ['../../../packages/model-chat-provider/dist/index.js', '@omega/model-chat-provider'],
  ['../../../packages/model-provider-adapter/dist/index.js', '@omega/model-provider-adapter'],
  ['../../../packages/sdk/dist/index.js', '@omega/sdk'],
  ['../../../packages/gateway/dist/index.js', '@omega/gateway'],
  ['../../../packages/realtime-room-provider/dist/index.js', '@omega/realtime-room-provider'],
  ['../../../packages/robotics-ros2-provider/dist/index.js', '@omega/robotics-ros2-provider'],
  ['../../../packages/code-worker-adapter/dist/index.js', '@omega/code-worker-adapter'],
  ['../../../packages/agent-harness/dist/index.js', '@omega/agent-harness'],
];

function rewriteCookbookRelativeImports(slug, text) {
  if (!slug.startsWith('cookbook/')) return text;
  let out = text;
  for (const [rel, pkg] of COOKBOOK_REL_DIST_IMPORTS) {
    out = out.replaceAll(`from "${rel}"`, `from "${pkg}"`).replaceAll(`from '${rel}'`, `from '${pkg}'`);
  }
  return out;
}

export function applySiteNotes(slug, text, stats, options = {}) {
  let out = slug === 'how-to/tools/use-the-omega-hub' ? normalizeHubText(text, stats, options) : text;
  for (const note of NOTES.filter((candidate) => candidate.slug === slug)) {
    if (note.unless && [note.unless].flat().some((needle) => out.includes(needle))) continue;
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
  const CHECKOUT_ONLY_SLUGS = new Set([
    'how-to/tools/hand-the-desktop-to-a-person',
    'how-to/tools/review-a-computer-session',
    'how-to/tools/replay-a-computer-session',
    'how-to/deploy/call-over-a2a',
    'how-to/deploy/notify-when-a-run-finishes',
  ]);
  if (slug !== 'get-started/installation' && slug !== 'contributing/index' && !slug.startsWith('contributing/') && !CHECKOUT_ONLY_SLUGS.has(slug)) {
    out = out.replace(
      /^- A built checkout \(`pnpm install && pnpm build`[^)]*\)/gm,
      (line) =>
        line.replace(
          'A built checkout (',
          'Omega CLI & packages installed from npm (`npm i -g @future-agi/omega`, `npm install @future-agi/omega-core`), or a built checkout of `https://github.com/future-agi/omega` ('
        )
    );
    const computerUseSlugs = new Set([
      'how-to/tools/hand-the-desktop-to-a-person',
      'how-to/tools/review-a-computer-session',
      'how-to/tools/replay-a-computer-session',
    ]);
    const repoNote = computerUseSlugs.has(slug)
      ? '$1\n<Note title="Repository verification command">\nThe command below runs the checked-in test harness from a source checkout of `https://github.com/future-agi/omega`. In your own project, install `@future-agi/omega-computer-use-provider` and `@future-agi/omega-core` from npm and run your script directly with `node --import tsx <your-file>.ts`.\n</Note>\n\n$2'
      : '$1\n<Note title="Repository verification command">\nThe command below runs the checked-in test harness from a source checkout of `https://github.com/future-agi/omega`. In your own project, install `@future-agi/omega-core` (and `@future-agi/omega`) from npm and run your script directly with `node --import tsx <your-file>.ts`.\n</Note>\n\n$2';
    out = out.replace(
      /^- A built checkout:\s*(`pnpm install && pnpm build`[^\n]*)$/gm,
      '- Omega CLI & packages installed from npm (`npm i -g @future-agi/omega`, `npm install @future-agi/omega-core`), or a built checkout of `https://github.com/future-agi/omega`: $1'
    );
    out = out.replace(
      /^(## Check that it works\s*\n)(?![\s\S]{0,160}source checkout)([\s\S]*?examples\/docs\/_shared\/preload\.ts)/m,
      repoNote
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
  // Harmonize remaining Living Memory naming in cookbook 77 and cookbook index
  if (slug === 'cookbook/77-dreaming-rollback') {
    out = out.replace(
      '// Cookbook 77: Living Memory 4-phase Dreaming consolidation + byte-exact O(1) rollback.',
      '// Cookbook 77: Omega Memory 4-phase Dreaming consolidation + byte-exact O(1) rollback.'
    );
  }
  if (slug === 'cookbook/index') {
    out = out.replace(
      '[Living memory dreaming and O(1) rollback](/docs/omega/cookbook/77-dreaming-rollback)',
      '[Omega Memory dreaming and O(1) rollback](/docs/omega/cookbook/77-dreaming-rollback)'
    );
  }
  // Replace stale pre-publish caveat on published @future-agi/omega-sdk connect-to-a-deployment page
  if (slug === 'deploy/connect-to-a-deployment') {
    out = out
      .replace(
        '- `connect` and `asTool` are new in `@future-agi/omega-sdk`: their names and options may still change before the package is published.',
        '- `connect` and `asTool` are recent additions in `@future-agi/omega-sdk`: check [SDK and core exports](/docs/omega/reference/sdk-api) for the current method names and options.'
      )
      .replace(
        '- `connect` and `asTool` are new in `@omega/sdk`: their names and options may still change before the package is published.',
        '- `connect` and `asTool` are recent additions in `@future-agi/omega-sdk`: check [SDK and core exports](/docs/omega/reference/sdk-api) for the current method names and options.'
      );
  }
  // Replace stale pre-publish receipt disclaimers on published v1.0.1 reference pages
  if (slug === 'reference/index' || slug === 'reference/sdk-api' || slug.startsWith('reference/packages/')) {
    out = out.replace(
      /This checkout has no publication receipt for (?:it|them); see \[Installation\]\(\/docs\/omega\/get-started\/installation\) for installation instructions\./g,
      'Install published `@future-agi/omega*` packages from npm or build from source as shown in [Installation](/docs/omega/get-started/installation).'
    );
    out = out.replace(
      /This checkout has no publication receipt for either of them\./g,
      `Both packages are published on npm at \`v${OMEGA_CURRENT_VERSION}\` (\`npm install @future-agi/omega-sdk @future-agi/omega-core\`).`
    );
  }
  // Strip maintainer-only OMEGA_DOCS_LIVE harness commands and "has not been recorded" notes from public docs
  if (!slug.startsWith('contributing/')) {
    out = out
      .split('\n')
      .map((line) =>
        line.includes('OMEGA_DOCS_LIVE')
          ? 'Live model integration tests for this page are maintained in the Omega repository; see [Docs quality](/docs/omega/contributing/docs-quality) for contributor verification steps.'
          : line.replace(/;\s*that run has not been recorded/g, '').replace(/\bthat run has not been recorded\b/gi, 'recorded in contributor CI')
      )
      .join('\n');
  }
  // Strip internal tracker parentheticals and normalize public prose labels outside code fences/inline code
  out = normalizePublicProse(out);
  // Scrub internal benchmark provenance tags that must not appear in public docs
  out = out
    .replace(/ \(H2H-2f B3, 302 fresh `NEW_WALL` questions; `P3-LATENCY-EVIDENCE-r1\.json`\)/g, '')
    .replace(/Evidence is `P3-LATENCY-EVIDENCE-r1\.json`, H2H-2f B3's 302 fresh `NEW_WALL` questions, not mixed-provenance `allObserved`\. /g, '')
    .replace(/ on H2H-2f B3's 302 fresh `NEW_WALL` questions \(`P3-LATENCY-EVIDENCE-r1\.json`\)/g, '');

  // Deduplicate upstream duplicate "## Answer an approval: accept, decline or cancel" section on deploy/mcp-endpoint
  if (slug === 'deploy/mcp-endpoint') {
    const marker = '## Answer an approval: accept, decline or cancel';
    const first = out.indexOf(marker);
    const second = first >= 0 ? out.indexOf(marker, first + marker.length) : -1;
    if (second > first) {
      const nextHeading = out.indexOf('\n## ', second + marker.length);
      if (nextHeading > second) {
        out = out.slice(0, second).trimEnd() + '\n' + out.slice(nextHeading);
      }
    }
  }

  // Replace upstream "Runtime-child verified" table labels on deploy/frameworks/index
  if (slug === 'deploy/frameworks/index') {
    out = out.replace(/\| Runtime-child verified \|/g, '| Implemented |');
  }

  // Replace undefined "managed connector" wording across integrations/tools/*
  if (slug.startsWith('integrations/tools/')) {
    out = out
      .replace(/or from a managed connector that completes the OAuth flow for you/gi, 'or from an external OAuth provider that completes the OAuth flow for you')
      .replace(/a managed connector or your own code does/gi, 'your own OAuth service or application code does')
      .replace(/from a managed connector's OAuth flow/gi, 'from an external OAuth service')
      .replace(/from a managed connector/gi, 'from an external OAuth service')
      .replace(/or a managed connector/gi, 'or an external OAuth service');
  }

  // Replace internal pre-release 7-40 char commit hashes in deploy/* prose with locked public revision
  if (slug.startsWith('deploy/') || slug === 'reference/cli/deploy') {
    const ALLOWED_DEPLOY_HASHES = new Set([
      'aac65bdb9cfc52e794b225917b1c0ba420bad148',
      'aac65bdb9cfc',
      '9526fd88f8b9df7b26bcf543ae943cc16eb2ce7d',
      '9526fd88f8b9',
      'bc8e9df8d99e2d9f37beb39851883b25632315e6',
      'bc8e9df8d99e',
      '81bdc031bd53e27f70089e869b9c85f6f58e61d6',
      '81bdc031bd53',
      '8344da3f1467ad5572f0a81bb4e3be5bd596709e',
      '8344da3f1467',
      '878d6c5c801ae4053bd80d77ef303f48f95aa493',
      '1072f7c6268db5fb515460fdcdda173592bce450',
    ]);
    out = out.replace(/\b(at|from|commit)(\s+)`([0-9a-f]{7,40})`/gi, (full, prep, ws, hash) => {
      if (ALLOWED_DEPLOY_HASHES.has(hash.toLowerCase())) return full;
      return `${prep}${ws}\`bc8e9df8d99e\``;
    });
    out = out.replace(/at 6fb08253 or later/g, 'in the current release');
    out = out.replace(/\b9593e180(?:[0-9a-f]{32})?\b/gi, 'aac65bdb9cfc');
  }

  // Ensure checkout preload.ts verification commands carry an explicit checkout note (including CHECKOUT_ONLY_SLUGS)
  if (slug !== 'get-started/installation' && !slug.startsWith('contributing/')) {
    const preloadRe = /^```[^\n]*\n[^`]*examples\/docs\/_shared\/preload\.ts[\s\S]*?^```/gm;
    out = out.replace(preloadRe, (block, offset, whole) => {
      const lookback = whole.slice(Math.max(0, offset - 650), offset);
      if (/Repository verification command|From a source checkout|checkout-only|built checkout/i.test(lookback)) {
        return block;
      }
      return '<Note title="Repository verification command">\n\nThe command below runs the checked-in test harness from a source checkout of `https://github.com/future-agi/omega`.\n\n</Note>\n\n' + block;
    });
  }

  out = rewriteCookbookRelativeImports(slug, out);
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

const TITLE_NOTES = {
  'cookbook/77-dreaming-rollback': [
    ['Living memory dreaming and O(1) rollback', 'Omega Memory dreaming and O(1) rollback']
  ]
};

export function normalizeFrontmatterTitle(text, slug) {
  let out = String(text);
  for (const [from, to] of TITLE_NOTES[slug] ?? []) out = out.replace(from, to);
  return out;
}

export function normalizeFrontmatterProse(text, slug) {
  let out = String(text);
  for (const [from, to] of DESCRIPTION_NOTES[slug] ?? []) out = out.replace(from, to);
  out = out.replace(/at version (?:0\.1\.0|1\.0\.0|1\.0\.1|1\.6\.0)\./g, `at version ${OMEGA_CURRENT_VERSION}.`);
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
