/**
 * The Omega ladder, "Simple for one loop. Complete for everything.": the rungs
 * of the Multi-agent patterns page (src/pages/docs/omega/concepts/
 * multi-agent-patterns.mdx), each with its API and its tested recipe. A rung is
 * kept only when the menu lists its recipe, and the recipe is named by its menu
 * title (never by its number). Rung numbers come from CSS counters.
 */
import { allMenuPages, isKnownHref, normalizeHref } from '../../lib/navigation';

// The three menu lookups the ladder needs (they lived in ./model until the 10-12 home trim; kept here so the rest of
// the home is untouched): a page by its href, the first listed of several hrefs, and a page's menu title.
const pageInfo = new Map(allMenuPages().map((p) => [normalizeHref(p.href), p]));
const firstKnown = (hrefs: string[], fallback?: string): string | undefined =>
  hrefs.find((h) => isKnownHref(h)) ?? fallback;
function pageTitle(href: string): { name: string; note?: string } | undefined {
  const p = pageInfo.get(normalizeHref(href));
  if (!p) return undefined;
  let t = p.title.replace(/^(?:[A-Z]|\d+)\s*[·.]\s+/, '').trim();
  if (/^overview$/i.test(t)) t = p.tab === 'Overview' ? p.item : p.tab;
  const cut = t.indexOf(': ');
  if (cut <= 0) return { name: t };
  const note = t.slice(cut + 2);
  return { name: t.slice(0, cut), note: note.charAt(0).toUpperCase() + note.slice(1) };
}

export type Glyph = 'loop' | 'handoff' | 'team' | 'society' | 'delegate' | 'tree' | 'verified' | 'terminal';

export const patternsHref = firstKnown(['/docs/omega/concepts/multi-agent-patterns', '/docs/omega/orchestration/society']);

export const rungs = (
  [
    { what: 'One tool loop', api: 'runAgent', href: '/docs/omega/cookbook/01-first-agent', glyph: 'loop' },
    { what: 'Agents that hand off', api: 'createOmega', href: '/docs/omega/cookbook/45-triage-handoff-desk', glyph: 'handoff' },
    { what: 'A fixed-order team', api: 'defineTeam', href: '/docs/omega/cookbook/46-planner-solver-verifier-team', glyph: 'team' },
    { what: 'A society that plans the goal', api: 'runSociety', href: '/docs/omega/cookbook/47-research-review-society', glyph: 'society' },
    { what: 'A lead that decides to fan out', api: 'createDelegateSocietyTool', href: '/docs/omega/cookbook/48-delegate-to-society-tool', glyph: 'delegate' },
    { what: 'Teams of teams', api: 'runSocietyTree', href: '/docs/omega/cookbook/49-society-tree-and-elastic-workers', glyph: 'tree' },
    { what: 'A verified task tree', api: 'runVerifiedTaskTree', href: '/docs/omega/cookbook/50-verified-task-tree-with-reviewer', glyph: 'verified' },
    { what: 'The same parts in your terminal', api: 'omega chat', href: '/docs/omega/chat', glyph: 'terminal' },
  ] as { what: string; api: string; href: string; glyph: Glyph }[]
)
  .filter((r) => isKnownHref(r.href))
  .map((r) => ({
    ...r,
    // The terminal rung opens a product, not a recipe: name it by its menu item.
    kind: r.glyph === 'terminal' ? 'Docs' : 'Recipe',
    recipe:
      (r.glyph === 'terminal' ? pageInfo.get(normalizeHref(r.href))?.item : pageTitle(r.href)?.name) || r.what,
  }));
