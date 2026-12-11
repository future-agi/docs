/**
 * @module omega/lib/cookbook-names
 *
 * Omega numbers its cookbook recipes (`examples/cookbook/NN-slug`, titled "NN · Name") and
 * its pages refer to them by number: "[Cookbook 41](…)", "[cookbooks 55](…) and [57](…)",
 * "backed by cookbook 60". This site names them instead, so a reader sees what a recipe
 * does rather than where it sits in a list.
 *
 * - recipeTitle("02 · Tool-calling agent") is "Tool-calling agent".
 * - recipeCardTitle(title, href, recipes) does the same for a card that links to a recipe.
 * - nameRecipes(mdx, recipes) rewrites converted MDX text (callers never pass code):
 *   - a link to a recipe whose text is its number ("Cookbook 41", "cookbooks 55", "57",
 *     "tested: cookbook 01", "04 · Any endpoint", "Cookbook 26: document Q&A", "cookbook 05,
 *     the house model") keeps the name the text gives after ':' or '·', or else takes the
 *     recipe's title;
 *   - an unlinked "cookbook 60" or "Cookbook 57's" becomes "the <linked title> cookbook('s)".
 *   A number with no recipe behind it is left as it is.
 */

const NUMBERED_TITLE = /^\d{2}\s*·\s*/;
const RECIPE_SLUG = /^cookbook\/(\d{2})-/;

/** A recipe page's title without its list number. Other titles are returned unchanged. */
export const recipeTitle = (title) => title.replace(NUMBERED_TITLE, '');

/** Whether a page slug is a numbered cookbook recipe. */
export const isRecipeSlug = (slug) => RECIPE_SLUG.test(slug);

/**
 * Number -> { name, plain, href } for every recipe page: `name` is MDX text, `plain` the
 * same title unescaped (for attributes). `title(page)` is the page's plain title,
 * `hrefOf(slug)` its route, and `escape(text)` makes a title safe as MDX text.
 */
export function recipesFrom(pages, { title, hrefOf, escape }) {
  const recipes = new Map();
  for (const page of pages) {
    const match = RECIPE_SLUG.exec(page.slug);
    if (match) {
      const plain = recipeTitle(title(page));
      recipes.set(match[1], { name: escape(plain), plain, href: hrefOf(page.slug) });
    }
  }
  return recipes;
}

const ANY_LINK = /\[[^\]\n]*\]\([^)\s]*(?:\s+"[^"]*")?\)/g;
const RECIPE_HREF = /^\/docs\/omega\/cookbook\/(\d{2})-/;
const RECIPE_LINK = /\[([^\]\n]*)\]\((\/docs\/omega\/cookbook\/(\d{2})-[^)\s#]*)(#[^)\s]*)?\)/g;
// "Cookbook 26: document Q&A" names the recipe; "cookbook 05, the Vertex house model" describes it.
const NUMBER_TEXT = /^(tested: )?(?:[Cc]ookbooks? )?(\d{2})(?:\s*[:·]\s*(.+)|,\s*.+)?$/;
const MENTION = /(^|[^[\w/-])[Cc]ookbook (\d{2})('s)?(?![\w\]-])/g;
const ARTICLE_BEFORE = /\b(?:the|The|a|A|this|This)\s*$/;

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Whether `before` (the text ahead of a mention) ends a sentence, a table cell or a list marker. */
function startsSentence(before) {
  const tail = before.replace(/\s+$/, '');
  return tail === '' || /[.!?:|]$/.test(tail) || /(^|\n)\s*(?:[-*+]|\d+\.)$/.test(tail);
}

/** The name a link or card to recipe `number` should show, from its `label`; null to keep the label. */
function recipeLabel(label, number, recipes, field) {
  const match = NUMBER_TEXT.exec(label.trim());
  if (!match || match[2] !== number || !recipes.has(number)) return null;
  const given = match[3]?.trim();
  return `${match[1] ?? ''}${given ? capitalize(given) : recipes.get(number)[field]}`;
}

/** A card's plain-text title: named when the card links to a recipe and is titled by its number. */
export function recipeCardTitle(title, href, recipes) {
  const number = RECIPE_HREF.exec(href ?? '')?.[1];
  if (!number) return title;
  if (!recipes) return recipeTitle(title);
  return recipeLabel(title, number, recipes, 'plain') ?? recipeTitle(title);
}

function nameLinks(text, recipes) {
  return text.replace(RECIPE_LINK, (whole, label, href, number, hash = '') => {
    const name = recipeLabel(label, number, recipes, 'name');
    return name === null ? whole : `[${name}](${href}${hash})`;
  });
}

function nameMentions(text, recipes) {
  return text.replace(MENTION, (whole, before, number, possessive = '', offset, all) => {
    const recipe = recipes.get(number);
    if (!recipe) return whole;
    const ahead = all.slice(0, offset + before.length);
    const article = ARTICLE_BEFORE.test(ahead) ? '' : startsSentence(ahead) ? 'The ' : 'the ';
    return `${before}${article}[${recipe.name}](${recipe.href}) cookbook${possessive}`;
  });
}

/** Name the recipes that `text` (converted MDX, no code) refers to by number. */
export function nameRecipes(text, recipes) {
  if (!recipes || recipes.size === 0 || !/[Cc]ookbook|\/docs\/omega\/cookbook\//.test(text)) return text;
  const linked = nameLinks(text, recipes);
  // Unlinked mentions only: never write a link inside another link's text.
  let out = '';
  let index = 0;
  for (const link of linked.matchAll(ANY_LINK)) {
    out += nameMentions(linked.slice(index, link.index), recipes) + link[0];
    index = link.index + link[0].length;
  }
  return out + nameMentions(linked.slice(index), recipes);
}
