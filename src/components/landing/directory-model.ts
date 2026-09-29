/**
 * The directory below the fold: Products and setup (straight from the header
 * menu), recipes from both cookbooks and popular pages. Read from the navigation
 * model like everything else on the page (see ./model.ts): curated links are kept
 * only when the menu lists them, recipes carry their real menu titles, and every
 * count is counted here at build time.
 */
import { lifecycleMenu, normalizeHref, pagePlacement } from '../../lib/navigation';
import { pages, pageInfo, itemById, firstKnown, pagesInItem, pageTitle, stageOf } from './model';

/** Products and setup, straight from the menu. */
export const products = (lifecycleMenu.find((s) => s.product === 'Products and setup')?.items ?? []).map((item) => ({
  id: item.id,
  name: item.item,
  icon: item.icon,
  href: item.href,
  description: item.description,
  tabs: item.tabs.map((t) => ({ tab: t.tab, href: t.href })),
  pageCount: pagesInItem(item),
}));

// ── Recipes ──────────────────────────────────────────────────────────────────

/**
 * A recipe under its menu title. A title such as "Verified task tree with a
 * reviewer: accept an answer only when an executed check passes" shows the part
 * before the colon as the name and the rest as its note; a title without one
 * gets the cookbook folder it sits in as its note.
 */
function recipe(href: string) {
  const p = pageInfo.get(normalizeHref(href));
  const title = pageTitle(href);
  if (!p || !title) return undefined;
  let note = title.note;
  if (!note) {
    const item = itemById(p.source === 'omega' ? 'build' : 'cookbooks');
    const tab = item?.tabs.find((t) => t.tab === p.tab);
    const where = tab ? pagePlacement(tab, href) : undefined;
    const folder = where?.folders[where.folders.length - 1] ?? where?.group;
    note = folder ? folder.replace(/^(?:[A-Z]|\d+)\s*[·.]\s+/, '') : undefined;
  }
  return { href: p.href, name: title.name, note };
}

const recipesFrom = (hrefs: string[]) =>
  hrefs.map(recipe).filter((r): r is NonNullable<ReturnType<typeof recipe>> => !!r).slice(0, 4);

/** Pages of a cookbook, without "Overview" and "All recipes" index pages. */
const recipePages = (list: typeof pages) => list.filter((p) => !/^(overview|all recipes)$/i.test(p.title)).length;

const omegaCookbookHref = firstKnown(['/docs/omega/cookbook']);
const omegaRecipeCount = recipePages(pages.filter((p) => normalizeHref(p.href).startsWith('/docs/omega/cookbook/')));
const cookbooksItem = itemById('cookbooks');
const platformRecipeCount = cookbooksItem ? recipePages(pages.filter((p) => p.item === cookbooksItem.item)) : 0;

export const recipeColumns = [
  {
    key: 'omega',
    title: 'Omega cookbook',
    stage: 'build',
    items: recipesFrom([
      '/docs/omega/cookbook/01-first-agent',
      '/docs/omega/cookbook/50-verified-task-tree-with-reviewer',
      '/docs/omega/cookbook/13-durable-approval-inbox',
      '/docs/omega/cookbook/26-document-qa-rag',
    ]),
    all: omegaCookbookHref,
    count: omegaRecipeCount,
    allLabel: 'Omega recipes',
  },
  {
    key: 'platform',
    title: 'Future AGI cookbooks',
    stage: 'test',
    items: recipesFrom([
      '/docs/cookbook/quickstart/first-eval',
      '/docs/cookbook/quickstart/cicd-eval-pipeline',
      '/docs/cookbook/use-cases/end-to-end-agent-testing',
      '/docs/cookbook/quickstart/chat-simulation-personas',
    ]),
    all: cookbooksItem?.href,
    count: platformRecipeCount,
    allLabel: 'Future AGI recipes',
  },
].filter((c) => c.items.length > 0);

// ── Popular pages ────────────────────────────────────────────────────────────

/** Built-in evals: the pages under the built-in evals reference, without its overview. */
const builtinEvalCount = pages.filter((p) => normalizeHref(p.href).startsWith('/docs/evaluation/builtin/')).length;

/** Popular pages, kept only when the menu lists them. A label replaces generic titles such as "Overview". */
export const popular = (
  [
    ['/docs/omega/get-started/quickstart', 'Omega quickstart'],
    ['/docs/omega/components/agents', 'Omega agents'],
    ['/docs/evaluation', 'Evaluation overview'],
    ['/docs/evaluation/builtin', 'Built-in evals'],
    ['/docs/simulation', 'Simulation overview'],
    ['/docs/observe/quickstart', 'Observability quickstart'],
    ['/docs/error-feed', 'Error Feed overview'],
    ['/docs/command-center', 'Agent Command Center overview'],
    ['/docs/protect', 'Protect overview'],
    ['/docs/omega/deploy/docker'],
    ['/docs/self-hosting', 'Self-hosting overview'],
  ] as [string, string?][]
)
  .map(([h, label]) => {
    const p = pageInfo.get(normalizeHref(h));
    if (!p) return undefined;
    const title = label ?? pageTitle(h)?.name ?? p.title;
    const meta = normalizeHref(h) === '/docs/evaluation/builtin' && builtinEvalCount > 0 ? `${builtinEvalCount} evals` : undefined;
    return { href: p.href, title, where: `${p.item} / ${p.tab}`, stage: stageOf(p.href), meta };
  })
  .filter((p): p is NonNullable<typeof p> => !!p)
  .slice(0, 9);
