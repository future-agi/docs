/**
 * @module omega/lib/containers
 *
 * Omega's container directives, read back from the twin's structure markers (markers.mjs),
 * as this site's components. Each container's inner lines are converted with the same
 * converter (`convert`, passed in by convert.mjs), so containers nest.
 *
 * - tabs: `<Tabs items={[…]}>` with one `<Tab title=…>` per panel. When every panel is one
 *   plain code block (no title, no caption), the group is a `<CodeGroup titles={[…]}>`
 *   instead, the tab bar sitting on the code, as Omega draws `tabs-code`. Omega's `sync=`
 *   key (tab groups that switch together) is passed on as `sync`; Tabs.astro ignores it.
 * - cards: `<CardGroup cols={N}>` with one `<Card title href icon>description</Card>` per
 *   item. As in Omega's cards.mjs, a link inside a description is drawn as text, because a
 *   card is already a link. Omega's icon names map to the icons Card.astro draws.
 * - steps: the Steps component's numbered chain (`<Steps>` and `<div class="step-item">`),
 *   one item per heading at the level of the first heading, with the heading kept inside
 *   its step: Step.astro would redraw the title as an h4 with no id, and the step headings
 *   are anchors other pages link to and entries in "On this page".
 * - hero: the landing page's buttons (a list whose every item is one link) become a
 *   two-column CardGroup; anything else in the hero is converted as usual.
 */

import { frameAt } from './code-blocks.mjs';
import { recipeCardTitle } from './cookbook-names.mjs';
import { plainText } from './inline.mjs';
import { findMarkerClose, readMarkerLine, scanOutsideFences, tabPanels } from './markers.mjs';

/** Omega card icons (docs/public-docs/site/blocks/_icons.mjs) -> Card.astro icon names. */
const ICONS = {
  book: 'book',
  bolt: 'lightning',
  chat: 'comments',
  clock: 'gauge',
  cloud: 'server',
  code: 'code',
  database: 'database',
  eye: 'eye',
  flask: 'flask',
  flow: 'code-branch',
  gear: 'gear',
  globe: 'compass',
  key: 'shield',
  layers: 'layer-group',
  mic: 'microphone',
  package: 'puzzle',
  plug: 'plug',
  receipt: 'list-check',
  rocket: 'rocket',
  search: 'search',
  shield: 'shield',
  star: 'sparkles',
  terminal: 'code',
  users: 'users',
  wrench: 'wrench'
};

const CARD_ITEM = /^\s*[-*]\s+\[([^\]]+)\]\(([^)\s]+)\)\s*(?::\s*(.*))?$/;
const HERO_ACTION = /^\s*[-*]\s+\[([^\]]+)\]\(([^)\s]+)\)\s*$/;
const CONTINUATION = /^\s{2,}\S/;
const HEADING = /^(#{1,6})\s+\S/;
const DETAILS_OPEN = /^\s*<details(\s+open)?\s*>/i;
const DETAILS_CLOSE = /^\s*<\/details>\s*$/i;
const FENCE = /^(\s*)(`{3,}|~{3,})(.*)$/;
const CLOSER = /^\s*(`{3,}|~{3,})\s*$/;

const attr = (value) => `{${JSON.stringify(value)}}`;

/** Remove the lines' blank ends. */
function trimBlank(lines) {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === '') start += 1;
  while (end > start && lines[end - 1].trim() === '') end -= 1;
  return lines.slice(start, end);
}

/** Markdown links reduced to their text (outside code spans), for a card's description. */
function unlink(text) {
  return text
    .split(/(`+[^`]*`+)/)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(/!?\[([^\]]*)\]\([^)\s]*(?:\s+"[^"]*")?\)/g, '$1')))
    .join('');
}

/** A panel that is exactly one fenced code block: its info string, or null. */
function soleFence(lines) {
  const content = trimBlank(lines);
  if (content.length < 2) return null;
  const open = FENCE.exec(content[0]);
  if (!open || (open[2][0] === '`' && open[3].includes('`'))) return null;
  const close = CLOSER.exec(content[content.length - 1]);
  if (!close || close[1][0] !== open[2][0] || close[1].length < open[2].length) return null;
  const inner = content.slice(1, -1);
  if (inner.some((line) => CLOSER.test(line) && line.trim()[0] === open[2][0] && line.trim().length >= open[2].length)) return null;
  const language = open[3].trim().split(/[\s{]/)[0].toLowerCase();
  return language === 'mermaid' ? null : open[3];
}

function renderTabs(marker, inner, ctx, convert) {
  const panels = tabPanels(inner);
  if (panels.length === 0) {
    ctx.stats.structure.strayMarkers += 1;
    return convert(inner, ctx);
  }
  ctx.stats.structure.tabGroups += 1;
  ctx.stats.structure.tabs += panels.length;
  const labels = panels.map((panel) => panel.label);
  const sync = typeof marker.sync === 'string' && marker.sync ? ` sync=${attr(marker.sync)}` : '';
  // A group of plain code blocks: one CodeGroup. `frameAt(k, info)` says whether fence k of
  // the page (the i-th panel's block is fence `next + i`) would get a title or a caption.
  const infos = panels.map((panel) => soleFence(panel.lines));
  const next = ctx.fences.length;
  const plain = infos.every((info, index) => info !== null && !frameAt(ctx, next + index, info));
  if (plain && panels.length > 1) {
    ctx.stats.structure.codeGroups += 1;
    const blocks = panels.flatMap((panel) => ['', ...convert(trimBlank(panel.lines), ctx), '']);
    return ['', `<CodeGroup titles=${attr(labels)}${sync}>`, ...blocks, `</CodeGroup>`, ''];
  }
  const out = ['', `<Tabs items=${attr(labels)}${sync}>`, ''];
  for (const panel of panels) {
    out.push(`<Tab title=${attr(panel.label)}>`, '', ...convert(trimBlank(panel.lines), ctx), '', '</Tab>', '');
  }
  out.push('</Tabs>', '');
  return out;
}

function renderCards(marker, inner, ctx) {
  const cards = [];
  const rest = [];
  for (const line of inner) {
    if (line.trim() === '') continue;
    const item = CARD_ITEM.exec(line);
    if (item) cards.push({ title: item[1], href: item[2], description: item[3] ?? '' });
    else if (CONTINUATION.test(line) && cards.length > 0) cards[cards.length - 1].description += ` ${line.trim()}`;
    else rest.push(line);
  }
  if (cards.length === 0) return null;
  ctx.stats.structure.cardGroups += 1;
  ctx.stats.structure.cards += cards.length;
  const icons = Array.isArray(marker.icons) ? marker.icons : [];
  const cols = [2, 3, 4].includes(marker.cols) ? marker.cols : cards.length % 3 === 0 ? 3 : 2;
  const out = ['', `<CardGroup cols={${cols}}>`, ''];
  cards.forEach((card, index) => {
    const href = ctx.rewriteLink(card.href);
    const icon = ICONS[icons[index]];
    if (icons[index] && !icon) ctx.stats.structure.unknownIcons.add(icons[index]);
    // A card for a cookbook recipe is titled by name, not by its list number.
    const title = recipeCardTitle(plainText(card.title), href, ctx.recipes);
    const attributes = [`title=${attr(title)}`, href ? `href=${attr(href)}` : '', icon ? `icon=${attr(icon)}` : '']
      .filter(Boolean)
      .join(' ');
    const description = card.description.trim() ? ctx.convertInline(unlink(card.description.trim())) : '';
    out.push(`<Card ${attributes}>`, ...(description ? [description] : []), '</Card>', '');
  });
  out.push('</CardGroup>', '');
  if (rest.length > 0) ctx.stats.structure.strayCardLines += rest.length;
  return { lines: out, rest };
}

function renderSteps(inner, ctx, convert) {
  const starts = [];
  let level = 0;
  let depth = 0;
  scanOutsideFences(inner, 0, inner.length, (index, line) => {
    // A heading inside a nested container (a tab group, a <details>) does not split, as in
    // Omega's steps.mjs.
    const marker = readMarkerLine(line);
    if ((marker?.open && marker.open !== 'tab') || DETAILS_OPEN.test(line)) depth += 1;
    else if (marker?.close || DETAILS_CLOSE.test(line)) depth -= 1;
    const heading = depth === 0 ? HEADING.exec(line) : null;
    if (!heading) return false;
    if (level === 0) level = heading[1].length;
    if (heading[1].length === level) starts.push(index);
    return false;
  });
  if (starts.length === 0) return convert(inner, ctx);
  ctx.stats.structure.stepGroups += 1;
  ctx.stats.structure.steps += starts.length;
  const intro = convert(trimBlank(inner.slice(0, starts[0])), ctx);
  const out = [...(intro.length > 0 ? ['', ...intro] : []), '', '<Steps>', ''];
  starts.forEach((start, position) => {
    const step = trimBlank(inner.slice(start, starts[position + 1] ?? inner.length));
    out.push('<div class="step-item">', '', ...convert(step, ctx), '', '</div>', '');
  });
  out.push('</Steps>', '');
  return out;
}

function renderHero(inner, ctx, convert) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length > 0) out.push(...convert(run, ctx));
    run = [];
  };
  for (let index = 0; index < inner.length; index += 1) {
    if (!HERO_ACTION.test(inner[index])) {
      run.push(inner[index]);
      continue;
    }
    flush();
    const cards = [];
    while (index < inner.length && HERO_ACTION.test(inner[index])) {
      const [, text, target] = HERO_ACTION.exec(inner[index]);
      const href = ctx.rewriteLink(target);
      cards.push(`<Card title=${attr(recipeCardTitle(plainText(text), href, ctx.recipes))}${href ? ` href=${attr(href)}` : ''} />`);
      index += 1;
    }
    index -= 1;
    ctx.stats.structure.heroActions += cards.length;
    out.push('', `<CardGroup cols={2}>`, '', ...cards.flatMap((card) => [card, '']), '</CardGroup>', '');
  }
  flush();
  return out;
}

/**
 * Convert the container that opens at `lines[index]` (a structure marker). Returns
 * { lines, next }: the MDX lines, and the index after the container's closer.
 */
export function convertContainer(lines, index, ctx, convert) {
  const marker = readMarkerLine(lines[index]);
  const name = marker.open;
  const close = findMarkerClose(lines, index, name);
  if (close < 0) {
    ctx.stats.structure.strayMarkers += 1;
    return { lines: [], next: index + 1 };
  }
  const inner = lines.slice(index + 1, close);
  const next = close + 1;
  if (name === 'tabs') return { lines: renderTabs(marker, inner, ctx, convert), next };
  if (name === 'steps') return { lines: renderSteps(inner, ctx, convert), next };
  if (name === 'hero') return { lines: renderHero(inner, ctx, convert), next };
  if (name === 'cards') {
    const cards = renderCards(marker, inner, ctx);
    if (!cards) return { lines: convert(inner, ctx), next };
    return { lines: [...cards.lines, ...(cards.rest.length > 0 ? convert(cards.rest, ctx) : [])], next };
  }
  ctx.stats.structure.strayMarkers += 1;
  return { lines: convert(inner, ctx), next };
}

export function newStructureStats() {
  return {
    tabGroups: 0,
    tabs: 0,
    codeGroups: 0,
    cardGroups: 0,
    cards: 0,
    stepGroups: 0,
    steps: 0,
    heroActions: 0,
    strayMarkers: 0,
    strayCardLines: 0,
    unknownIcons: new Set()
  };
}
