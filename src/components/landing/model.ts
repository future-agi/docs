/**
 * Data for the home page and the shared home footer, read from the navigation
 * model (src/lib/navigation.ts).
 *
 * - Links: every docs link comes from the menu, and a curated link is kept only
 *   when the menu lists it (isKnownHref), so the page never points at a missing page.
 * - Numbers: the page count is counted from the menu at build time, never typed in.
 */
import { menuItems, allMenuPages, isKnownHref, type MenuItem } from '../../lib/navigation';
import { discordUrl } from '../../lib/discord';

export type StageId = 'build' | 'test' | 'deploy' | 'monitor';
const STAGE_IDS: StageId[] = ['build', 'test', 'deploy', 'monitor'];

const itemById = (id: string): MenuItem | undefined => menuItems.find((i) => i.id === id);

/** The first of `hrefs` the menu lists, else undefined. */
const firstKnown = (hrefs: string[]): string | undefined => hrefs.find((h) => isKnownHref(h));

/**
 * Every page the menu lists. Search indexes these plus Hub and unlisted pages,
 * so "Search N pages" is a true lower bound.
 */
export const totalPages = allMenuPages().length;

// ── Hero: the two first-run starts ──────────────────────────────────────────

/**
 * One start per audience: build an agent with Omega, or send a first trace to
 * Future AGI. Each is kept only when the menu lists its page.
 */
export const firstRuns = (
  [
    ['Build an agent with Omega', firstKnown(['/docs/omega/get-started/quickstart'])],
    ['Send your first trace', firstKnown(['/docs/get-started/send-your-first-trace'])],
    ['Route your first LLM request', firstKnown(['/docs/get-started/route-your-first-llm-request'])],
    ['Create a free account', 'https://app.futureagi.com'],
  ] as [string, string | undefined][]
)
  .filter((r): r is [string, string] => !!r[1])
  .map(([label, href]) => ({ label, href }));

// ── Lifecycle cards: Build, Test, Deploy, Monitor ───────────────────────────

export interface Station {
  id: StageId;
  name: string;
  icon: string;
  href: string;
  /** The one sentence the card shows. */
  summary: string;
}

/**
 * The card sentence where the menu description names products instead of the
 * work (Future AGI is one platform; Omega sits inside Build). Test, Deploy and
 * Monitor use their menu descriptions as they are.
 */
const stationSummary: Partial<Record<StageId, string>> = {
  build: 'Build with Omega, our open-source framework, or your own.',
};

const asSentence = (t: string) => (/[.!?]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

export const stations: Station[] = STAGE_IDS.map((id) => itemById(id))
  .filter((item): item is MenuItem => !!item)
  .map((item) => ({
    id: item.id as StageId,
    name: item.item,
    icon: item.icon,
    href: item.href,
    summary: asSentence(stationSummary[item.id as StageId] ?? item.description),
  }));

// ── Destinations and footers ────────────────────────────────────────────────

const changelog = firstKnown(['/docs/release-notes']);

/**
 * The home page's row of secondary destinations, kept only when they resolve.
 * The header has no Reference link, so this row is how home reaches it.
 */
export const moreLinks = (
  [
    ['Hub', '/hub', 'box'],
    ['Reference', itemById('sdk-api')?.href, 'code'],
    ['Discord', discordUrl, 'message'],
    ['Changelog', changelog, 'tag'],
    ['GitHub', 'https://github.com/future-agi', 'github'],
    ['Support', 'https://futureagi.com/contact-us', 'help'],
  ] as [string, string | undefined, string][]
)
  .filter((l): l is [string, string, string] => !!l[1])
  .map(([label, href, icon]) => ({ label, href, icon, external: /^https?:/.test(href) }));

export const statusUrl = 'https://status.futureagi.com';

/** The footer the Hub pages share (HomeFooter.astro). */
export const footerLinks = [
  { label: 'API reference', href: firstKnown(['/docs/api']) },
  { label: 'SDK', href: firstKnown(['/docs/sdk']) },
  { label: 'Changelog', href: changelog },
  { label: 'Hub', href: '/hub' },
  { label: 'GitHub', href: 'https://github.com/future-agi' },
  { label: 'Support', href: 'https://futureagi.com/contact-us' },
  { label: 'Status', href: statusUrl },
  { label: 'Discord', href: discordUrl },
  { label: 'llms.txt', href: '/llms.txt' },
].filter((l): l is { label: string; href: string } => !!l.href);

/** Copyright year, taken at build time. */
export const year = new Date().getFullYear();
