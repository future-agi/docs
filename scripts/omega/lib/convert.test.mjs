/**
 * Tests for the Omega converter's structure, code frames and inline fixes. Each converted
 * body is also compiled with the site's MDX pipeline (headings.mjs), as the sync does.
 *
 *   node --test scripts/omega/lib/        (or: npm run test:omega)
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { convertBody, newStats, tidy } from './convert.mjs';
import { recipeCardTitle, recipeTitle, recipesFrom } from './cookbook-names.mjs';
import { anchorMapFor, createHeadingReader, createPageReader } from './headings.mjs';
import { plainText } from './inline.mjs';
import { createLinkRewriter, newLinkReport } from './links.mjs';
import { markerLine } from './markers.mjs';
import { sourceFences } from './provenance.mjs';
import { structureCheck } from './site-notes.mjs';
import { dropLeadParagraph } from './twin.mjs';

const readHeadings = await createHeadingReader();
const rewriteLink = (href) => (href.startsWith('http') ? href : `/docs/omega/${href.replace(/\.md$/, '')}`);
const fence = '```';

function convert(lines, options = {}) {
  const stats = newStats();
  const out = tidy(convertBody(lines, { rewriteLink, stats, ...options })).join('\n');
  return { out, stats };
}

test('a tab group with a fence, a callout and a details block becomes Tabs, and compiles', async () => {
  const { out, stats } = convert([
    markerLine({ open: 'tabs', sync: 'reader' }),
    '',
    markerLine({ open: 'tab', label: 'By hand' }),
    '',
    `${fence}bash`,
    'pnpm build',
    fence,
    '',
    '> [!NOTE]',
    '> Run it from the repository root.',
    '',
    '<details><summary>What it prints</summary>',
    '',
    'Two warnings, both expected.',
    '',
    '</details>',
    '',
    markerLine({ open: 'tab', label: 'With your coding agent' }),
    '',
    'Paste the prompt below.',
    '',
    markerLine({ close: 'tabs' })
  ]);
  assert.match(out, /^<Tabs items=\{\["By hand","With your coding agent"\]\} sync=\{"reader"\}>$/m);
  assert.equal((out.match(/^<Tab title=/gm) ?? []).length, 2);
  assert.match(out, /<Tab title=\{"By hand"\}>\n\n```bash\npnpm build\n```\n\n<Note>/);
  assert.match(out, /<details>\n<summary>What it prints<\/summary>/);
  assert.doesNotMatch(out, /omega-sync/);
  assert.equal(stats.structure.tabGroups, 1);
  await readHeadings(out, 'tabs');
});

test('a tab group of plain code blocks becomes a CodeGroup; a titled one stays Tabs', () => {
  const group = (info) => [
    markerLine({ open: 'tabs' }),
    markerLine({ open: 'tab', label: 'npm' }),
    `${fence}${info}`,
    'npm i',
    fence,
    markerLine({ open: 'tab', label: 'pnpm' }),
    `${fence}${info}`,
    'pnpm i',
    fence,
    markerLine({ close: 'tabs' })
  ];
  const codeFrame = (info) => (/title=/.test(info) ? { title: 'x', caption: '', annotated: false, language: null } : null);
  assert.match(convert(group('bash'), { codeFrame }).out, /^<CodeGroup titles=\{\["npm","pnpm"\]\}>$/m);
  assert.match(convert(group('bash title="Install"'), { codeFrame }).out, /^<Tabs items=/m);
});

test('cards, steps and the hero become CardGroup, Steps and hero cards, and compile', async () => {
  const { out, stats } = convert([
    markerLine({ open: 'hero' }),
    '',
    '- [Quickstart](get-started/quickstart.md)',
    '- [Why Omega](get-started/why-omega.md)',
    '',
    markerLine({ close: 'hero' }),
    '',
    markerLine({ open: 'cards', cols: 3, icons: ['rocket', 'layers', 'no-such-icon'] }),
    '- [Tools](components/tools.md): Give an agent [something](x.md) to do.',
    '- [Memory](memory/index.md): Conversations,',
    '  users and documents.',
    '- [Deploy](deploy/docker.md)',
    markerLine({ close: 'cards' }),
    '',
    '## Steps',
    '',
    markerLine({ open: 'steps' }),
    '',
    'Before the first step.',
    '',
    '### 1. Clone and build',
    '',
    'Run it.',
    '',
    '### 2. Check your setup',
    '',
    '#### A detail inside step 2',
    '',
    markerLine({ close: 'steps' })
  ]);
  assert.match(out, /<CardGroup cols=\{2\}>\n\n<Card title=\{"Quickstart"\} href=\{"\/docs\/omega\/get-started\/quickstart"\} \/>/);
  assert.match(out, /<Card title=\{"Tools"\} href=\{"\/docs\/omega\/components\/tools"\} icon=\{"rocket"\}>\nGive an agent something to do\.\n<\/Card>/);
  assert.match(out, /<Card title=\{"Memory"\} href=\{"\/docs\/omega\/memory\/index"\} icon=\{"layer-group"\}>\nConversations, users and documents\.\n<\/Card>/);
  assert.match(out, /Before the first step\.\n\n<Steps>\n\n<div class="step-item">\n\n### 1\. Clone and build/);
  assert.equal(stats.structure.steps, 2);
  assert.deepEqual([...stats.structure.unknownIcons], ['no-such-icon']);
  const headings = await readHeadings(out, 'containers');
  assert.deepEqual(
    headings.map((heading) => heading.slug),
    ['steps', '1-clone-and-build', '2-check-your-setup', 'a-detail-inside-step-2']
  );
});

test('code frames: fences pair with the source, captions carry provenance, annotations are stripped', async () => {
  const source = [
    '# Page',
    '<!-- include: examples/a.ts#L2-L4 -->',
    `${fence}ts`,
    'const a = 1; // (1)',
    fence,
    '',
    '<!-- annotations -->',
    '1. One.',
    '',
    '<!-- tree: examples -->',
    '',
    '<!-- verified-by: examples/b.test.ts -->',
    `${fence}bash`,
    'node b.ts',
    fence
  ].join('\n');
  const fences = sourceFences(source);
  assert.deepEqual(
    fences.map((entry) => [entry.language, entry.markers.map((marker) => marker.kind), entry.annotated, entry.drawn]),
    [
      ['ts', ['include'], true, false],
      ['text', [], false, true],
      ['bash', ['verified-by'], false, false]
    ]
  );
  const codeFrame = (info, entry) => {
    const include = entry?.markers.find((marker) => marker.kind === 'include');
    const verified = entry?.markers.find((marker) => marker.kind === 'verified-by');
    const caption = include ? 'Source: [lines](https://example.test)' : verified ? `Source test: \`${verified.target}\`` : '';
    if (!include && !caption && !entry?.annotated) return null;
    return { title: include ? include.path : null, language: null, caption, annotated: Boolean(entry?.annotated) };
  };
  const twin = [
    `${fence}ts title="examples/a.ts#L2-L4"`,
    'const a = 1; // (1)',
    fence,
    '',
    '1. One.',
    '',
    `${fence}text title="examples/"`,
    'a.ts',
    fence,
    '',
    `${fence}bash`,
    'node b.ts',
    fence
  ];
  const { out, stats } = convert(twin, { codeFrame, sourceFences: fences, page: 'p' });
  assert.equal(stats.unpaired, undefined);
  assert.match(out, /<CodeBlock title=\{"examples\/a\.ts"\}>\n\n```ts title="examples\/a\.ts#L2-L4"\nconst a = 1;\n```\n\n<\/CodeBlock>/);
  assert.match(out, /Source test: `examples\/b\.test\.ts`/);
  await readHeadings(out, 'code');
  // A twin with a fence the source does not have: no pairing, no captions, and a report line.
  const unpaired = convert([...twin, '', `${fence}js`, 'x', fence], { codeFrame, sourceFences: fences, page: 'p' });
  assert.equal(unpaired.stats.unpaired.length, 1);
  assert.doesNotMatch(unpaired.out, /Source test/);
});

test('a CLI flag in prose keeps its two hyphens in the text, the heading id and the TOC', async () => {
  const { out } = convert(['### omega permissions approve --expires-at accepts text', '', 'Pass `--apply` or --json; a table:', '', '| a | b |', '| --- | --- |', '| --x | y |']);
  assert.match(out, /approve -<span>-<\/span>expires-at/);
  assert.match(out, /`--apply` or -<span>-<\/span>json/);
  assert.match(out, /\| --- \| --- \|/);
  const [heading] = await readHeadings(out, 'flags');
  assert.equal(heading.text, 'omega permissions approve --expires-at accepts text');
  assert.equal(heading.slug, 'omega-permissions-approve---expires-at-accepts-text');
});

test('installation compatibility anchors remain real MDX destinations', async () => {
  const alias = 'your-own-agent-file-until-the-packages-are-published';
  const { out } = convert([`<a id="${alias}"></a>`, '', '## Your own agent file', '', 'Use your own agent.']);
  assert.match(out, new RegExp(`^<a id="${alias}"></a>`, 'm'));
  assert.doesNotMatch(out, /\\<a/);
  const readPage = await createPageReader();
  const { headings, ids } = await readPage(out, 'installation-alias');
  assert.deepEqual(headings.map((heading) => heading.slug), ['your-own-agent-file']);
  assert.deepEqual(await readHeadings(out, 'installation-alias'), headings);
  assert.ok(ids.has(alias), 'the compiled MDX has a real alias id');
  assert.ok(ids.has('your-own-agent-file'));
  const entry = anchorMapFor([{ depth: 2, id: 'your-own-agent-file', text: 'Your own agent file' }], headings, ids);
  const target = { slug: 'get-started/installation', markdown: 'get-started/installation.md' };
  const rewriter = createLinkRewriter({
    bySitePath: new Map([[target.markdown, target]]),
    routes: new Map([[target.slug, { href: `/docs/omega/${target.slug}` }]]),
    mapAnchor: (slug, anchor) => entry.map.get(anchor) ?? (entry.siteIds.has(anchor) ? anchor : null),
    assetExists: () => false
  });
  const report = newLinkReport();
  for (const [slug, relative] of [
    ['help/troubleshooting/install-and-build', '../../get-started/installation.md'],
    ['tutorials/share-your-agent', '../get-started/installation.md']
  ]) {
    const rewrite = rewriter({ slug, markdown: `${slug}.md` }, report);
    for (let i = 0; i < 2; i += 1) assert.equal(rewrite(`${relative}#${alias}`), `/docs/omega/${target.slug}#${alias}`);
  }
  assert.equal(report.internal, 4);
  assert.deepEqual(report.unresolvedAnchors, []);
});

test('anchor preservation leaves examples and arbitrary HTML escaped or in code', async () => {
  const { out } = convert([
    '```html', '<a id="fenced-alias"></a>', '```', '',
    '`<a id="inline-alias"></a>`', '',
    '`multiline code', '<a id="multiline-alias"></a>', 'ends here`', '',
    '<a id="event-alias" onclick="run()"></a>', '',
    '<a id="link-alias" href="/somewhere"></a>', '',
    '<a id="content-alias">visible text</a>', '',
    '<a id="{expression}"></a>', '',
    '  <a id="valid-alias"></a>'
  ]);
  assert.match(out, /```html\n<a id="fenced-alias"><\/a>\n```/);
  assert.match(out, /`<a id="inline-alias"><\/a>`/);
  assert.match(out, /\\<a id="event-alias"/);
  assert.match(out, /^  <a id="valid-alias"><\/a>$/m, 'list indentation is retained');
  const readPage = await createPageReader();
  const { ids } = await readPage(out, 'anchor-examples');
  assert.deepEqual([...ids], ['valid-alias']);
});

test('the Diagram label becomes the chart accTitle, and Omega node classes get a classDef', () => {
  const { out } = convert(['**Diagram:** The loop.', '', `${fence}mermaid title="The loop"`, 'flowchart LR', '  A --> B', '  class B ok', fence]);
  assert.doesNotMatch(out, /\*\*Diagram:\*\*/);
  const chart = JSON.parse(/<Mermaid chart=\{(".*")\} \/>/.exec(out)[1]);
  assert.match(chart, /^flowchart LR\n  accTitle: The loop\n/);
  assert.match(chart, /classDef ok /);
});

test('a lead inside the hero is found, and a lead that ends in a colon stays in the body', () => {
  const hero = [markerLine({ open: 'hero' }), '', 'The framework.', '', '- [Quickstart](q.md)', markerLine({ close: 'hero' })].join('\n');
  const dropped = dropLeadParagraph(hero, 'The framework.');
  assert.equal(dropped.leadInBody, false);
  assert.doesNotMatch(dropped.body, /The framework\./);
  const colon = dropLeadParagraph('It is built from three kinds of source:\n\n- one', 'It is built from three kinds of source:');
  assert.equal(colon.leadInBody, true);
});

test('a lead with a count token matches its paragraph and never shows the token (cookbook README)', () => {
  // Omega's lead keeps `<!-- n: key -->75<!-- /n -->` and is cut at 200 characters, token
  // characters included; the twin's body already shows the number.
  const paragraph = 'Each recipe is a small, complete example in its own folder: a page, a runnable `index.mjs` and a test that asserts what it does. All 75 recipes run with no API key, and most can also run live on a supported vendor.';
  const raw = 'Each recipe is a small, complete example in its own folder: a page, a runnable `index.mjs` and a test that asserts what it does. All <!-- n: cookbook-recipes -->75<!-- /n --> recipes run with no API k'.slice(0, 200);
  const dropped = dropLeadParagraph(`${paragraph}\n\n## Choose a recipe`, raw);
  assert.equal(dropped.leadInBody, false);
  assert.doesNotMatch(dropped.body, /Each recipe/, 'the lead paragraph is not printed a second time');
  assert.equal(dropped.description, plainText(paragraph));
  // No paragraph to match (the body opens with something else): the cut lead is the description.
  const fallback = dropLeadParagraph('## Choose a recipe', raw);
  assert.doesNotMatch(fallback.description, /<!--|-->/);
  assert.match(fallback.description, /All 75 recipes run with no API…$/);
  // A lead cut inside a token keeps only the text before it.
  assert.doesNotMatch(dropLeadParagraph('## x', `${'a '.repeat(95)}All <!-- n: cookbook-rec`).description, /<!--/);
});

test('the structure check fails a page that lost its tab groups', () => {
  const source = ['<!-- tabs -->', '<!-- tab: A -->', 'x', '<!-- /tabs -->', `${fence}md`, '<!-- tabs -->', fence].join('\n');
  assert.match(structureCheck(source, 'x\n'), /1 tab group\(s\) in the source, 0 here/);
  assert.equal(structureCheck(source, '<Tabs items={["A"]}>\n'), null);
});

test('cookbook recipes are named, not numbered, in links and in prose', async () => {
  const pages = [
    { slug: 'cookbook/01-first-agent', title: '01 · Your first agent' },
    { slug: 'cookbook/55-regression-evals', title: '55 · Regression and trajectory evals' },
    { slug: 'cookbook/57-otlp-traces', title: '57 · Traces to OpenTelemetry' },
  ];
  const recipes = recipesFrom(pages, { title: (page) => page.title, hrefOf: (slug) => `/docs/omega/${slug}`, escape: (text) => text });
  assert.equal(recipeTitle('01 · Your first agent'), 'Your first agent');
  assert.equal(recipeTitle('19. Cookbook'), '19. Cookbook');
  assert.equal(recipeCardTitle('Cookbook 55', '/docs/omega/cookbook/55-regression-evals', recipes), 'Regression and trajectory evals');
  assert.equal(recipeCardTitle('Cookbook 57 · traces', '/docs/omega/cookbook/57-otlp-traces', recipes), 'Traces');
  assert.equal(recipeCardTitle('01 · Your first agent', '/docs/omega/cookbook/01-first-agent', recipes), 'Your first agent');
  assert.equal(recipeCardTitle('Cookbook 55', '/docs/omega/memory', recipes), 'Cookbook 55');
  assert.equal(recipeCardTitle('cookbook 01, the house model', '/docs/omega/cookbook/01-first-agent', recipes), 'Your first agent');
  const { out } = convert([
    'See [Cookbook 01](cookbook/01-first-agent.md), [tested: cookbook 01](cookbook/01-first-agent.md) and [Cookbook 55: regression evals](cookbook/55-regression-evals.md).',
    '',
    'Covered by [cookbooks 55](cookbook/55-regression-evals.md) and [57](cookbook/57-otlp-traces.md).',
    '',
    'Cookbook 57\'s test runs it, backed by cookbook 55. Cookbook 99 does not exist. The `cookbook 01` span is code.',
    '',
    '| Task | Recipe |',
    '|---|---|',
    '| Trace | Cookbook 57 |',
  ], { recipes });
  assert.match(out, /See \[Your first agent\]\(\/docs\/omega\/cookbook\/01-first-agent\), \[tested: Your first agent\]/);
  assert.match(out, /\[Regression evals\]\(\/docs\/omega\/cookbook\/55-regression-evals\)\./);
  assert.match(out, /Covered by \[Regression and trajectory evals\]\(.*\) and \[Traces to OpenTelemetry\]\(/);
  assert.match(out, /The \[Traces to OpenTelemetry\]\(\/docs\/omega\/cookbook\/57-otlp-traces\) cookbook's test runs it, backed by the \[Regression and trajectory evals\]\(/);
  assert.match(out, /Cookbook 99 does not exist\. The `cookbook 01` span is code\./);
  assert.match(out, /\| Trace \| The \[Traces to OpenTelemetry\]\(\/docs\/omega\/cookbook\/57-otlp-traces\) cookbook \|/);
  assert.ok((await readHeadings(out)) !== undefined);
});

import { createProvenance } from './provenance.mjs';

test('generated source-test captions never claim Verified by', async () => {
  const reader = await createProvenance({ omegaDir: '/nonexistent-omega-test', publicRepository: null });
  const entry = { language: 'ts', markers: [{ kind: 'verified-by', target: 'examples/a.test.ts' }] };
  const frame = reader.codeFrame('ts', entry);
  assert.match(frame.caption, /Source test: `examples\/a.test.ts`/);
  assert.doesNotMatch(frame.caption, /verified by/i);
  const { out, stats } = convert(['```ts', 'const x = 1;', '```'], { codeFrame: reader.codeFrame, sourceFences: [entry], page: 'source-test' });
  assert.match(out, /Source test:/);
  assert.doesNotMatch(out, /verified by/i);
  assert.equal(stats.code.verifiedBy, 1);
});

test('same-page link keeps a rendered section id that collides with a stripped H1 title', () => {
  const omegaHeadings = [
    { depth: 1, id: 'opensearch', text: 'OpenSearch' },
    { depth: 2, id: 'options', text: 'Options' },
    { depth: 3, id: 'opensearch-1', text: 'opensearch' },
  ];
  const siteHeadings = [
    { depth: 2, slug: 'options', text: 'Options' },
    { depth: 3, slug: 'opensearch', text: 'opensearch' },
  ];
  const entry = anchorMapFor(omegaHeadings, siteHeadings);
  const mapAnchor = (_slug, anchor, { samePage = false } = {}) => {
    if (entry.map.has(anchor)) {
      const mapped = entry.map.get(anchor);
      if (samePage && mapped === '' && entry.siteIds.has(anchor)) return anchor;
      return mapped;
    }
    return entry.siteIds.has(anchor) ? anchor : null;
  };
  const page = { slug: 'integrations/memory/opensearch', markdown: 'integrations/memory/opensearch.md' };
  const bySitePath = new Map([[page.markdown, page]]);
  const routes = new Map([[page.slug, { href: '/docs/omega/integrations/memory/opensearch' }]]);
  const rewrite = createLinkRewriter({ bySitePath, routes, mapAnchor, assetExists: () => false })(page, newLinkReport());
  assert.equal(rewrite('#opensearch'), '#opensearch');
  assert.equal(rewrite('opensearch.md#opensearch'), '/docs/omega/integrations/memory/opensearch');
});
