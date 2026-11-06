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
  }
];

/** The page text with this site's notes applied; `stats.siteNotes` records what fired. */
export function applySiteNotes(slug, text, stats, options = {}) {
  let out = slug === 'how-to/tools/use-the-omega-hub' ? normalizeHubText(text, stats, options) : text;
  for (const note of NOTES.filter((candidate) => candidate.slug === slug)) {
    const anchors = [note.replace ?? note.before].flat();
    const anchor = anchors.find((candidate) => out.includes(candidate));
    if (anchor === undefined) {
      stats.siteNotes.missing.push(slug);
      continue;
    }
    const at = out.indexOf(anchor);
    out = note.replace ? out.replace(anchor, note.with) : `${out.slice(0, at)}${note.insert}\n${out.slice(at)}`;
    stats.siteNotes.applied.push(slug);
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
  return out;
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
