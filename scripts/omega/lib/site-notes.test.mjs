import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { applySiteNotes, normalizeFrontmatterProse, normalizeFrontmatterTitle } from './site-notes.mjs';
import { sitePolicy } from './site-policy.mjs';
import { restoreHubCapture } from './hub-site.mjs';
import { convertBody, newStats as newConvertStats, tidy } from './convert.mjs';
import { createLinkRewriter, newLinkReport } from './links.mjs';

const newStats = () => ({ siteNotes: { applied: [], missing: [] } });
const siteText = 'The whole site, the Omega pages and the Future AGI platform pages together, is available to coding agents as ' +
  '[/llms.txt](/llms.txt) (an index of every page) and [/llms-full.txt](/llms-full.txt) (the full text).';
const SLUG = 'how-to/tools/use-the-omega-hub';
const PAGE = new URL('../../../src/pages/docs/omega/how-to/tools/use-the-omega-hub.mdx', import.meta.url);

// The source wording as the converter hands it over, before the site's Hub notes.
const SOURCE = [
  "While the Hub is in its staged rollout, [sign in first](#if-something-goes-wrong). Your token goes only to the registry you chose.",
  "| `The Omega Hub at ... is not open to everyone yet` | The Hub is in its staged rollout and the request carried no Hub token | Create a token in the app's Hub settings, run `omega hub login --registry <url> --token-stdin`, then run the command again |",
  "| `... has not admitted your organisation yet` | Your token's organisation is not in the Hub's current rollout stage | Ask your Future AGI contact for early access |"
].join('\n');
const HUB_CAPTURE = ['```text', '$ omega hub add cafe-chat-page', 'It imports packages/core.', '```', '',
  '- ' + sitePolicy.texts['spot3.hub-npm-limit'].replace('../../get-started/installation.md', '/docs/omega/get-started/installation'), '',
  sitePolicy.texts['spot3.row211']].join('\n');

for (const [version, anchor] of [
  ['current', 'Every page is served as Markdown, with `llms.txt`.'],
  ['pinned', 'Every page is also served as Markdown, with `llms.txt`.']
]) {
  test(`index note replaces the ${version} Omega Markdown claim with the whole-site endpoints`, () => {
    const stats = newStats();
    const suffix = ' [Use these docs from a coding agent](/docs/omega/get-started/coding-agents) sets up coding agents.';
    const text = '## For coding agents\n\n' + anchor + suffix;
    assert.equal(applySiteNotes('index', text, stats), '## For coding agents\n\n' + siteText + suffix);
    assert.deepEqual(stats.siteNotes, { applied: ['index'], missing: [] });
  });
}

test('a missing index anchor is recorded rather than silently publishing a stale claim', () => {
  for (const text of ['The source wording changed.', 'Every page is now served as Markdown, with `llms.txt`.', 'Every page is served as HTML, with `llms.txt`.']) {
    const stats = newStats();
    assert.equal(applySiteNotes('index', text, stats), text);
    assert.deepEqual(stats.siteNotes, { applied: [], missing: ['index'] });
  }
});

test('coding-agents keeps its existing note and source-builder distinction', () => {
  const stats = newStats();
  const text = 'Intro.\n\n## What an agent can read\n\nThe source files.';
  const out = applySiteNotes('get-started/coding-agents', text, stats);
  assert.ok(out.includes(siteText));
  assert.ok(out.includes('The files below are the ones the Omega site builder writes in your own checkout.'));
  assert.ok(out.endsWith('## What an agent can read\n\nThe source files.'));
  assert.deepEqual(stats.siteNotes, { applied: ['get-started/coding-agents'], missing: [] });
});


test('site notes preserve checkout CLI invocations instead of rewriting them to omega', () => {
  const stats = newStats();
  const text = 'In a checkout, `omega` means `node packages/cli/dist/index.js`.\n```bash\nnode packages/cli/dist/index.js --version\n```';
  const out = applySiteNotes('get-started/quickstart', text, stats);
  assert.ok(out.includes('In a checkout, `omega` means `node packages/cli/dist/index.js`.'));
  assert.ok(out.includes('node packages/cli/dist/index.js --version'));
  assert.ok(!out.includes('`omega` means `omega`'));
});

test('cookbook recipe command blocks keep the checkout CLI form', () => {
  const block = '```bash\nnode packages/cli/dist/index.js audit logs list --store path/to/audit-log.json --decision deny --json\n' +
    'node packages/cli/dist/index.js audit logs list --store path/to/audit-log.json\n```';
  for (const slug of ['cookbook/10-prompt-versioned-agent', 'cookbook/13-durable-approval-inbox', 'cookbook/19-least-privilege-audit-trail']) {
    const stats = newStats();
    const out = applySiteNotes(slug, block, stats);
    assert.ok(out.includes('node packages/cli/dist/index.js audit logs list --store path/to/audit-log.json --decision deny --json'), slug);
    assert.ok(out.includes('node packages/cli/dist/index.js audit logs list --store path/to/audit-log.json'), slug);
    assert.doesNotMatch(out, /^omega /m, slug);
  }
});

const omegaPage = (slug) => readFileSync(new URL(`../../../src/pages/docs/omega/${slug}.mdx`, import.meta.url), 'utf8');

test('cookbook pages keep the checkout CLI form where their source uses it', () => {
  const page04 = omegaPage('cookbook/04-openai-compatible-endpoint');
  assert.match(page04, /node packages\/cli\/dist\/index\.js eval /);
  const page19 = omegaPage('cookbook/19-least-privilege-audit-trail');
  assert.match(page19, /^node packages\/cli\/dist\/index\.js audit logs list --store (?:path\/to|\/tmp)\/audit-log\.json --decision deny --json$/m);
  assert.doesNotMatch(page19, /^omega audit logs list --store /m);
  const page30 = omegaPage('cookbook/30-gdpr-erasure');
  assert.match(page30, /^node packages\/cli\/dist\/index\.js memory delete <memoryId> --verify /m);
  assert.doesNotMatch(page30, /^omega memory delete /m);
});

test('guide pages keep the checkout CLI form where their source uses it', () => {
  const cases = [
    ['orchestration/durable-runs', /^node packages\/cli\/dist\/index\.js runs list --run-store runs\.json$/m],
    ['orchestration/durable-runs', /^node packages\/cli\/dist\/index\.js worker --run-store runs\.sqlite --max-runs 10$/m],
    ['production/observability', /^node packages\/cli\/dist\/index\.js run --spec examples\/cookbook\/57-otlp-trace-export\//m],
    ['integrations/realtime/realtime-rooms', /^node packages\/cli\/dist\/index\.js release promote /m],
    ['integrations/channels/gateway', /gateway-home node packages\/cli\/dist\/index\.js gateway approve /m],
    ['integrations/channels/telegram', /> node packages\/cli\/dist\/index\.js gateway --platform telegram /m]
  ];
  for (const [slug, line] of cases) assert.match(omegaPage(slug), line, slug);
  assert.doesNotMatch(omegaPage('orchestration/durable-runs'), /^omega run --spec examples\/docs\/orchestration\/durable-runs\//m);
});

test('no shell block mixes the checkout CLI form with a bare omega command', () => {
  const root = new URL('../../../src/pages/docs/omega/', import.meta.url);
  const fence = /^[ \t]*```(?:bash|sh|shell|console|zsh)\b[^\n]*\n([\s\S]*?)^[ \t]*```/gm;
  const bareOmega = /^[ \t]*(?:\$[ \t]+)?(?:[A-Z_][A-Z0-9_]*=\S*[ \t]+)*omega(?:[ \t].*)?$/m;
  const mixed = [];
  for (const file of readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.mdx'))) {
    for (const [, body] of readFileSync(new URL(file, root), 'utf8').matchAll(fence)) {
      if (!body.includes('node packages/cli/dist/index.js') || /^\s*(?:function\s+)?omega\s*\(\)/m.test(body)) continue;
      if (bareOmega.test(body)) mixed.push(`${file}: ${body.match(bareOmega)[0].trim()}`);
    }
  }
  assert.deepEqual(mixed, []);
});

test('no Omega page defines omega as itself', () => {
  for (const slug of ['how-to/tools/use-the-omega-hub', 'tutorials/share-your-agent']) {
    const page = omegaPage(slug);
    assert.match(page, /On this page `omega` is `node packages\/cli\/dist\/index\.js`\./, slug);
  }
  const root = new URL('../../../src/pages/docs/omega/', import.meta.url);
  const selfDefined = readdirSync(root, { recursive: true })
    .filter((file) => String(file).endsWith('.mdx'))
    .filter((file) => /`omega` (?:is|means) `omega`|replace `omega` with `omega`/.test(readFileSync(new URL(String(file), root), 'utf8')));
  assert.deepEqual(selfDefined, []);
});

test('site notes leave unrelated pages unchanged', () => {
  const stats = newStats();
  const text = 'Every page is served as Markdown, with `llms.txt`.';
  assert.equal(applySiteNotes('other', text, stats), text);
  assert.deepEqual(stats.siteNotes, { applied: [], missing: [] });
});

test('Hub capture normalization, disclosure and final troubleshooting row are explicit', () => {
  const input = ['## Check that it works', '', '```text', '$ omega hub add cafe-chat-page',
    'It imports @future-agi/omega-core. Run from your checkout.', '```', '', '## Limits', '',
    '- The CLI and shipped libraries are available on npm, but these checkout-backed Hub entries use workspace imports.', '',
    '| `It imports @future-agi/omega-core, which ... cannot resolve` | Missing packages | Use the checkout |', '', SOURCE].join('\n');
  const options = { workspaceDirs: new Map([['@omega/core', 'packages/core']]) };
  const stats = newStats();
  const out = applySiteNotes(SLUG, input, stats, options);
  assert.deepEqual(stats.siteNotes, { applied: [SLUG, SLUG, SLUG, SLUG], missing: [] });
  assert.ok(out.includes(sitePolicy.texts['spot3.served-notice'] + '\n\n```text'));
  assert.match(out, /It imports packages\/core/);
  assert.doesNotMatch(out, /@omega\/|It imports @future-agi|staged rollout|early access/);
  assert.ok(out.includes(sitePolicy.texts['spot3.row211']));
  assert.ok(out.includes(sitePolicy.texts['spot3.hub-npm-limit'].replace('../../get-started/installation.md', '/docs/omega/get-started/installation')));
  assert.equal(applySiteNotes(SLUG, out, newStats(), options), out);
});

test('a shortened pinned Hub excerpt is restored from the actual pinned capture', () => {
  const short = '```text\n$ omega hub add cafe-chat-page\nNext: run it\n```';
  const original = '```text\n$ omega hub add cafe-chat-page\nIt imports @omega/core.\nNext: run it\n```';
  assert.equal(restoreHubCapture('Before\n' + short + '\nAfter', original), 'Before\n' + original + '\nAfter');
  assert.throws(() => restoreHubCapture(short, ''), /must be unique/);
});

test('Hub current prepublication limit is replaced without inventing a new capture', () => {
  const input = ['```text', '$ omega hub add cafe-chat-page', 'It imports @omega/core.', '```', '',
    '- The CLI and shipped libraries are not on npm in this release (**Coming soon**), but these checkout-backed Hub entries use workspace imports.', '',
    sitePolicy.texts['spot3.row211'], '', SOURCE].join('\n');
  const stats = newStats();
  const out = applySiteNotes(SLUG, input, stats, { workspaceDirs: new Map([['@omega/core', 'packages/core']]) });
  assert.deepEqual(stats.siteNotes.missing, []);
  assert.ok(out.includes(sitePolicy.texts['spot3.hub-npm-limit'].replace('../../get-started/installation.md', '/docs/omega/get-started/installation')));
});

test('the Hub guide notes drop the staged-rollout and early-access wording and keep the CLI messages', () => {
  const stats = newStats();
  const out = applySiteNotes(SLUG, SOURCE + '\n\n' + HUB_CAPTURE, stats);
  assert.deepEqual(stats.siteNotes, { applied: [SLUG, SLUG, SLUG, SLUG], missing: [] });
  assert.doesNotMatch(out, /staged rollout|early access|rollout stage/i);
  assert.ok(out.includes('`The Omega Hub at ... is not open to everyone yet`'));
  assert.ok(out.includes('`... has not admitted your organisation yet`'));
  assert.ok(out.includes('[sign in first](#if-something-goes-wrong). Your token goes only to the registry you chose.'));
  assert.ok(out.includes("Create a token in the app's Hub settings (Coming soon in Future AGI), run `omega hub login"));
});

test('a Hub guide whose source changed fails loudly: each note reports the missing text', () => {
  const stats = newStats();
  applySiteNotes(SLUG, 'The Omega page was rewritten.', stats);
  assert.deepEqual(stats.siteNotes, { applied: [], missing: [SLUG + ': capture, row211, npm-limit', SLUG, SLUG, SLUG] });
});

test('the notes touch only the Hub guide', () => {
  const stats = newStats();
  assert.equal(applySiteNotes('how-to/tools/other', SOURCE, stats), SOURCE);
  assert.deepEqual(stats.siteNotes, { applied: [], missing: [] });
});

test('the checked-in Hub guide is the sync output: every note already applied, none of the old wording left', () => {
  const page = readFileSync(PAGE, 'utf8');
  assert.doesNotMatch(page, /staged rollout|early access|rollout stage/i);
  const stats = newStats();
  assert.equal(applySiteNotes(SLUG, page, stats), page, 'applying the notes again changes nothing');
  assert.deepEqual(stats.siteNotes.applied, [SLUG], 'capture normalization still verifies the approved bytes');
  assert.deepEqual(stats.siteNotes.missing, [SLUG, SLUG, SLUG], 'the old text is gone: the page was already rewritten');
  assert.ok(page.includes('Until the Hub is open to everyone, it answers only the organisations it has admitted, signed in with a Hub token, so [sign in first](#if-something-goes-wrong).'));
  assert.ok(page.includes('| Ask your Future AGI contact to have it admitted |'));
});

test('applySiteNotes rewrites cookbook relative package dist imports to workspace @omega/* package names', () => {
  const input = [
    '```js',
    'import { createGateway } from "../../../packages/gateway/dist/index.js";',
    'const CLI = fileURLToPath(new URL("../../../packages/cli/dist/index.js", import.meta.url));',
    '```'
  ].join('\n');
  const out = applySiteNotes('cookbook/62-signed-webhook-agent', input);
  assert.match(out, /from "@omega\/gateway"/);
  assert.doesNotMatch(out, /from "\.\.\/\.\.\/\.\.\/packages\/gateway/);
  assert.match(out, /packages\/cli\/dist\/index\.js/);
});

test('managed sandbox pages name the Modal and Omega sandbox server providers the release ships', () => {
  const stats = newStats();
  const source = [
    '- **Run on Daytona or E2B:** [Managed sandboxes](/docs/omega/integrations/tools/hosted-sandboxes). **Wrap another service, such as Modal:** [Bring your own backend](#bring-your-own-backend).',
    '- **Expecting a ready adapter for a managed service besides Daytona and E2B:** [Bring your own backend](#bring-your-own-backend).',
    '- `mode: "remote"` needs `provider` (`e2b` or `daytona`), registered in the process: `omega` registers both, an SDK program calls `registerHostedSandboxProviders()`.',
    '- Only Daytona and E2B ship as managed providers ([Managed sandboxes](/docs/omega/integrations/tools/hosted-sandboxes)); write any other.'
  ].join('\n');
  const out = applySiteNotes('integrations/tools/sandboxes', source, stats);
  assert.ok(!/Only Daytona and E2B|besides Daytona and E2B|such as Modal/.test(out));
  assert.ok(out.includes('Four managed providers ship: Daytona, E2B, Modal and an Omega sandbox server'));
  assert.ok(out.includes('`registerExtendedHostedSandboxProviders()` to add `modal` and `omega`'));
  assert.equal(stats.siteNotes.applied.filter((slug) => slug === 'integrations/tools/sandboxes').length, 4);

  const hostedStats = newStats();
  const hosted = applySiteNotes('integrations/tools/hosted-sandboxes',
    "Run an agent's commands and files on a machine that Daytona or E2B hosts, through the same contract.\n\n## E2B\n\nText.\n\n## Check a service with the kit\n", hostedStats);
  assert.ok(hosted.includes('Daytona, E2B, Modal or an Omega sandbox server hosts,'));
  assert.ok(hosted.includes('## Modal and Omega sandbox servers'));
  assert.ok(hosted.indexOf('## Modal and Omega sandbox servers') < hosted.indexOf('## Check a service with the kit'));
  for (const name of ['createModalSandboxProvider', 'createOmegaHostedSandboxProvider', 'MODAL_TOKEN_ID', 'FUTUREAGI_OMEGA_API_KEY', 'registerExtendedHostedSandboxProviders']) {
    assert.ok(hosted.includes(name), name);
  }
  assert.equal(
    normalizeFrontmatterProse("Run an agent's commands and files on a machine that Daytona or E2B hosts, through it.", 'integrations/tools/hosted-sandboxes'),
    "Run an agent's commands and files on a machine that Daytona, E2B, Modal or an Omega sandbox server hosts, through it."
  );
  assert.equal(normalizeFrontmatterProse('Daytona or E2B hosts,', 'other'), 'Daytona or E2B hosts,');
});

test('the published sandbox pages match the managed sandbox notes', () => {
  const read = (rel) => readFileSync(new URL(`../../../src/pages/docs/omega/integrations/tools/${rel}.mdx`, import.meta.url), 'utf8');
  const sandboxes = read('sandboxes');
  const hosted = read('hosted-sandboxes');
  assert.ok(!sandboxes.includes('Only Daytona and E2B ship as managed providers'));
  assert.ok(sandboxes.includes('Four managed providers ship: Daytona, E2B, Modal and an Omega sandbox server'));
  assert.ok(!hosted.includes('Daytona or E2B hosts'));
  assert.equal(hosted.split('## Modal and Omega sandbox servers').length, 2);
});

test('built-in price notes update models-and-providers and first-real-model idempotently', () => {
  const modelsInput = [
    "// Your vendor's price per million tokens. Omega has built-in prices only for Vertex AI, so a",
    "// budget on any other vendor needs this entry. A price above the real one makes the cap stricter.",
    "1. At most 5 US cents for the run, priced from the entry for the provider's id. Without that entry, the budget refuses the first call before it is sent.",
    "- A budget prices each call by the provider's id, so a paid provider needs a `priceTable` entry. With no `priceTable`, built-in prices cover `vertex:gemini-3.5-flash` (any location) and `vertex-maas:zai-org/glm-5-maas` (global only)."
  ].join('\n');
  const stats = newStats();
  const modelsOut = applySiteNotes('components/models-and-providers', modelsInput, stats);
  assert.equal(stats.siteNotes.applied.length, 3);
  assert.doesNotMatch(modelsOut, /built-in prices only for Vertex AI/);
  assert.match(modelsOut, /openai:gpt-4o-mini/);
  assert.equal(applySiteNotes('components/models-and-providers', modelsOut, newStats()), modelsOut);
});

test('cookbook 26 and 29 example output matches what the recipes print (OME-2523)', () => {
  // Source wording at the locked commit, before future-agi/omega 297166e7 fixed it upstream.
  const stale26 = [
    "The answer call then gets the kept chunks in its system message, one line each, best first, each with `t=` (the record's own date). The first line reads:",
    '',
    'Example output (yours differs: the `mem_…` id, the date and the time are new on every run):',
    '',
    '```text',
    '- [mem:mem_d948f24b-…] [org] t=<date> recorded-at=<time> Expenses up to $500 need no approval.',
    '```'
  ].join('\n');
  const stats26 = newStats();
  const out26 = applySiteNotes('cookbook/26-document-qa-rag', stale26, stats26);
  assert.deepEqual(stats26.siteNotes, { applied: ['cookbook/26-document-qa-rag'], missing: [] });
  assert.doesNotMatch(out26, /t=<date>|`t=`|the date and the time/);
  assert.match(out26, /each with `recorded-at=` \(when the chunk was written; an ingested chunk carries no date of its own\)\./);
  assert.match(out26, /the `mem_…` id and the time are new on every run/);
  assert.match(out26, /^- \[mem:mem_d948f24b-…\] \[org\] recorded-at=<time> Expenses up to \$500 need no approval\.$/m);

  const stale29 = '#1 mem_abd13306 score=15.7 :: The Nightly ETL job failed.\n    keyword: 3 x 2 = 6  (query tokens found in the record text or tags)\n    importance: 0.7 x 1 = 0.7';
  const stats29 = newStats();
  const out29 = applySiteNotes('cookbook/29-explainable-recall', stale29, stats29);
  assert.deepEqual(stats29.siteNotes, { applied: ['cookbook/29-explainable-recall'], missing: [] });
  assert.match(out29, /^ {4}keyword: 3 x 2 = 6 {2}\(query tokens found in the record text or tags \(stem-only matches count 0\.75\)\)$/m);

  // Once the lock reaches a source that carries the fix, both notes are no-ops.
  for (const [slug, fixed] of [['cookbook/26-document-qa-rag', out26], ['cookbook/29-explainable-recall', out29]]) {
    const stats = newStats();
    assert.equal(applySiteNotes(slug, fixed, stats), fixed);
    assert.deepEqual(stats.siteNotes, { applied: [], missing: [] });
  }
});

test('site notes rewrite bare @omega/agent-server imports on integrations/channels/gmail to published @future-agi/omega-agent-server', () => {
  const stats = newStats();
  const text = [
    '- **Import:** `import { startAgentServer } from "@omega/agent-server"`; the channel is the `gmail` option.',
    '```ts',
    'import { mintServeToken, startAgentServer, type AgentServerOptions } from "@omega/agent-server";',
    '```',
  ].join('\n');
  const out = applySiteNotes('integrations/channels/gmail', text, stats);
  assert.match(out, /\*\*Import:\*\* `import \{ startAgentServer \} from "@future-agi\/omega-agent-server"`/);
  assert.match(out, /from "@future-agi\/omega-agent-server";/);
  assert.doesNotMatch(out, /from "@omega\/agent-server"/);
});

test('site notes add ungarbled checkout CLI instructions without @omega/* artifacts', () => {
  const stats = newStats();
  const text = '```bash\nomega serve --project examples/docs/deploy/serve-agent --port 8080 \\\n  --token-file run/token --create-token-file\n```';
  const out = applySiteNotes('deploy/a2a-endpoint', text, stats);
  assert.match(out, /<Note title="From a built checkout">/);
  assert.match(out, /node packages\/cli\/dist\/index\.js serve --project examples\/docs\/deploy\/serve-agent/);
  assert.doesNotMatch(out, /Omega workspace packages workspace packages/);
});

test('site notes replace stale pre-publish caveat on deploy/connect-to-a-deployment', () => {
  for (const pkg of ['@future-agi/omega-sdk', '@omega/sdk']) {
    const stats = newStats();
    const input = `- \`connect\` and \`asTool\` are new in \`${pkg}\`: their names and options may still change before the package is published.`;
    const out = applySiteNotes('deploy/connect-to-a-deployment', input, stats);
    assert.doesNotMatch(out, /before the package is published/i);
    assert.match(out, /@future-agi\/omega-sdk/);
    assert.match(out, /\/docs\/omega\/reference\/sdk-api/);
  }
});

test('site notes harmonize remaining Living Memory naming in cookbook 77 and cookbook index', () => {
  assert.equal(
    normalizeFrontmatterTitle('Living memory dreaming and O(1) rollback', 'cookbook/77-dreaming-rollback'),
    'Omega Memory dreaming and O(1) rollback'
  );
  assert.equal(
    normalizeFrontmatterTitle('Living memory dreaming and O(1) rollback', 'cookbook/other'),
    'Living memory dreaming and O(1) rollback'
  );
  const body = applySiteNotes(
    'cookbook/77-dreaming-rollback',
    '// Cookbook 77: Living Memory 4-phase Dreaming consolidation + byte-exact O(1) rollback.',
    newStats()
  );
  assert.equal(body, '// Cookbook 77: Omega Memory 4-phase Dreaming consolidation + byte-exact O(1) rollback.');
  const idx = applySiteNotes(
    'cookbook/index',
    '| [Living memory dreaming and O(1) rollback](/docs/omega/cookbook/77-dreaming-rollback) |',
    newStats()
  );
  assert.equal(idx, '| [Omega Memory dreaming and O(1) rollback](/docs/omega/cookbook/77-dreaming-rollback) |');
});

test('get-started/start converter + site-notes pipeline yields exactly one quickstart-npm link for both locked and patched upstream', () => {
  const lockedUpstream = [
    '## Choose a starting path',
    '',
    '| You want | Start here | Package or import | Checked example |',
    '| --- | --- | --- | --- |',
    '| An assembled agent for work in a folder | [Omega Agents](../components/omega-agents.md#smallest-working-example) | `createOmegaAgent` from `@future-agi/omega-agent-harness/agents` | File read and approved write: `examples/docs/components/omega-agents/quickstart.ts` |',
    '| Your own tools and application around a model/tool loop | [Core quickstart](quickstart.md) | `runAgent` from `@future-agi/omega-core` | [One tool, one run](../../../examples/cookbook/01-first-agent/README.md) |'
  ].join('\n');

  const patchedUpstream = [
    '## Choose a starting path',
    '',
    '| You want | Start here | Package or import | Checked example |',
    '| --- | --- | --- | --- |',
    '| An assembled agent for work in a folder | [Omega Agents](../components/omega-agents.md#smallest-working-example) | `createOmegaAgent` from `@future-agi/omega-agent-harness/agents` | File read and approved write: `examples/docs/components/omega-agents/quickstart.ts` |',
    '| A workflow of your own in Studio, installed from npm | [Quickstart from npm](quickstart-npm.md) | `defineWorkflow` from `@future-agi/omega-core` | `examples/docs/get-started/npm-quickstart/workflow.ts` |',
    '| Your own tools and application around a model/tool loop | [Core quickstart](quickstart.md) | `runAgent` from `@future-agi/omega-core` | [One tool, one run](../../../examples/cookbook/01-first-agent/README.md) |'
  ].join('\n');

  const pages = [
    { slug: 'get-started/start', markdown: 'get-started/start.md' },
    { slug: 'get-started/quickstart', markdown: 'get-started/quickstart.md' },
    { slug: 'get-started/quickstart-npm', markdown: 'get-started/quickstart-npm.md' },
    { slug: 'components/omega-agents', markdown: 'components/omega-agents.md' }
  ];
  const bySitePath = new Map(pages.map((entry) => [entry.markdown, entry]));
  const routes = new Map(pages.map((entry) => [entry.slug, { href: `/docs/omega/${entry.slug}` }]));
  const rewriter = createLinkRewriter({
    bySitePath,
    routes,
    mapAnchor: (_slug, anchor) => anchor,
    assetExists: () => false
  });
  const startPage = pages[0];

  const runPipeline = (markdown) => {
    const stats = newConvertStats();
    const lines = tidy(convertBody(markdown.split('\n'), {
      rewriteLink: rewriter(startPage, newLinkReport()),
      stats,
      page: startPage.slug
    })).join('\n');
    const noteStats = newStats();
    const out = applySiteNotes(startPage.slug, lines, noteStats);
    return { out, noteStats };
  };

  for (const [label, input] of [
    ['locked upstream (aac65bdb)', lockedUpstream],
    ['patched upstream (with quickstart-npm row)', patchedUpstream]
  ]) {
    const { out, noteStats } = runPipeline(input);
    const matches = out.match(/\/docs\/omega\/get-started\/quickstart-npm/g) ?? [];
    assert.equal(matches.length, 1, `${label}: expected exactly 1 quickstart-npm link, got ${matches.length}`);
    assert.deepEqual(noteStats.siteNotes.missing, [], `${label}: no missing site notes`);
    const secondStats = newStats();
    assert.equal(applySiteNotes(startPage.slug, out, secondStats), out, `${label}: idempotent on second applySiteNotes pass`);
    assert.deepEqual(secondStats.siteNotes.missing, []);
  }
});

test('quickstart source caption notes relabel locked pre-fix blobs and no-op after upstream advances', () => {
  const llmsAnchor = 'Every page is served as Markdown, with `llms.txt`.';
  const indexLocked = llmsAnchor + '\n\nSource: [lines 3–38 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/hello.ts#L3-L38) · Tested by: [`examples/docs/get-started/hello.test.ts`](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/hello.test.ts)';
  const idxStats = newStats();
  const idxOut = applySiteNotes('index', indexLocked, idxStats);
  assert.match(idxOut, /Repository-checkout original: \[lines 3–38 on GitHub\]/);
  assert.match(idxOut, /for standalone npm projects, copy the inline example above/);
  assert.deepEqual(idxStats.siteNotes.missing, []);

  const frmLocked = 'Source: [lines 3–27 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/first-real-model.ts#L3-L27) · Tested by: [`examples/docs/get-started/first-real-model.test.ts`](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/first-real-model.test.ts)';
  const frmStats = newStats();
  const frmOut = applySiteNotes('get-started/first-real-model', frmLocked, frmStats);
  assert.match(frmOut, /^Repository-checkout original: \[lines 3–27 on GitHub\]/);
  assert.match(frmOut, /for standalone npm projects, copy the inline example above/);
  assert.deepEqual(frmStats.siteNotes.missing, []);

  const advanced = llmsAnchor + '\n\nSource: [lines 3–37 on GitHub](https://github.com/future-agi/omega/blob/0000000000000000000000000000000000000000/examples/docs/get-started/hello.ts#L3-L37)';
  const advStats = newStats();
  const advOut = applySiteNotes('index', advanced, advStats);
  assert.ok(advOut.includes('Source: [lines 3–37 on GitHub](https://github.com/future-agi/omega/blob/0000000000000000000000000000000000000000/examples/docs/get-started/hello.ts#L3-L37)'));
  assert.doesNotMatch(advOut, /Repository-checkout original:/);
  assert.deepEqual(advStats.siteNotes.missing, []);
});
