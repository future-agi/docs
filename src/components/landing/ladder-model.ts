/**
 * The Omega ladder, "Simple for one loop. Complete for everything.": the rungs
 * of the Multi-agent patterns page (src/pages/docs/omega/concepts/
 * multi-agent-patterns.mdx), each with its API and its tested recipe. A rung is
 * kept only when the menu lists its recipe, and the recipe is named by its menu
 * title (never by its number). Rung numbers come from CSS counters.
 */
import { isKnownHref, normalizeHref } from '../../lib/navigation';
import { firstKnown, pageInfo, pageTitle } from './model';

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
