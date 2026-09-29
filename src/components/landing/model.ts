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
 * The directory below the fold (products, recipes, popular pages) lives in
 * ./directory-model.ts and the Omega ladder in ./ladder-model.ts.
 */
import {
  menuItems,
  allMenuPages,
  isKnownHref,
  normalizeHref,
  sourceLabel,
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
  /** "Omega" or "Future AGI" where the item mixes both (as the header's tab row labels them). */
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
    const runs: StationRun[] = [];
    item.tabs.forEach((t, i) => {
      const label = sourceLabel(item.tabs, i);
      if (i === 0 || label) runs.push({ label, tabs: [] });
      runs[runs.length - 1].tabs.push({ tab: t.tab, href: t.href });
    });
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
    { label: 'Coordinate a team of agents', href: '/docs/omega/concepts/multi-agent-patterns' },
    { label: "Score my agent's outputs", href: '/docs/evaluation' },
    { label: 'Test with simulated users', href: '/docs/simulation' },
    { label: 'Block unsafe inputs and outputs', href: '/docs/protect' },
    { label: 'Trace production traffic', href: '/docs/observe/quickstart' },
    { label: 'Self-host Future AGI', href: '/docs/self-hosting' },
  ] as { label: string; href: string }[]
)
  .filter((i) => isKnownHref(i.href))
  .map((i) => ({ ...i, stage: stageOf(i.href), where: pageInfo.get(normalizeHref(i.href))?.item ?? '' }))
  .slice(0, 6);

/** "Jump to" chips under the search: what people type, each landing on the page that answers it. */
export const suggestions = (
  [
    // One per stage first (the hero shows these), then more.
    ['verify a task tree', '/docs/omega/how-to/multi-agent/verify-a-task-tree'],
    ['detect hallucination', '/docs/evaluation/builtin/detect-hallucination'],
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
  { label: 'GitHub', href: 'https://github.com/future-agi' },
  { label: 'Support', href: 'https://futureagi.com/contact-us' },
  { label: 'Status', href: 'https://status.futureagi.com' },
  { label: 'Community', href: 'https://discord.gg/QDVvTgA8Xp' },
  { label: 'llms.txt', href: '/llms.txt' },
].filter((l): l is { label: string; href: string } => !!l.href);

/** Copyright year, taken at build time. */
export const year = new Date().getFullYear();
