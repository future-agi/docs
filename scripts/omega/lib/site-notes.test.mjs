import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { applySiteNotes, normalizeFrontmatterProse } from './site-notes.mjs';
import { sitePolicy } from './site-policy.mjs';
import { restoreHubCapture } from './hub-site.mjs';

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
