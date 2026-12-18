/**
 * @module omega/lib/page-meta
 *
 * Page-level metadata for a generated page's frontmatter, beyond its title:
 *
 * - its description, when Omega has no lead of its own for the page: the body's first prose
 *   sentences (never a sentence that ends in ':', which introduces something the
 *   description does not carry), and a `metaDescription` of at most 160 characters, cut at a
 *   sentence boundary, for `<meta name="description">` when the description is longer;
 * - the status badges the Omega site draws under a page's title (pages.json): its evidence
 *   class (`omegaEvidence`, the badge text, and `omegaEvidenceNote`, its tooltip), the
 *   surfaces it applies to (`omegaAppliesTo`: SDK, CLI, Chat…) and whether it needs
 *   omega-ee (`omegaRequires`). The wording is Omega's own (blocks/_badges.mjs and
 *   blocks/_page-extras.mjs in the checkout), read at sync time.
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { plainText } from './inline.mjs';

const META_LIMIT = 160;
const SENTENCE_END = /(?<=[.!?])\s+(?=[A-Z0-9`"'(*_[])/;
const NOT_PROSE = /^\s*([#>|<*+-]|\d+[.)]\s|`{3}|~{3}|!\[|\*\*[^*]+\*\*\s*$)/;

/** The sentences of a paragraph of plain text. */
const sentences = (text) => text.split(SENTENCE_END).map((part) => part.trim()).filter(Boolean);

/**
 * The first paragraph of prose in a twin body (Markdown), as plain text, or null. A block
 * (lines between blank lines) is prose when its first line is: headings, lists (and their
 * continuation lines), tables, quotes, fences, HTML and structure markers are skipped.
 */
export function firstProse(body) {
  const lines = body.split('\n');
  let fence = null;
  let block = [];
  const blocks = [];
  for (const line of lines) {
    const opener = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (opener && opener[1][0] === fence[0] && opener[1].length >= fence.length) fence = null;
      continue;
    }
    if (opener) {
      if (block.length > 0) blocks.push(block);
      block = [];
      fence = opener[1];
      continue;
    }
    if (line.trim() === '') {
      if (block.length > 0) blocks.push(block);
      block = [];
      continue;
    }
    block.push(line);
  }
  if (block.length > 0) blocks.push(block);
  for (const candidate of blocks) {
    if (NOT_PROSE.test(candidate[0]) || /^\s/.test(candidate[0])) continue;
    const paragraph = [];
    for (const line of candidate) {
      if (NOT_PROSE.test(line)) break;
      paragraph.push(line);
    }
    const text = plainText(paragraph.join(' ').replace(/<!--[\s\S]*?-->/g, ''));
    if (text.length >= 20 && /^[A-Z0-9`"'*_[]/.test(paragraph[0].trim())) return text;
  }
  return null;
}

/**
 * A description from `text`: whole sentences up to about 200 characters, never ending on one
 * that ends in ':'. A single sentence that ends in ':' ends in '.' instead.
 */
export function describe(text, limit = 200) {
  const all = sentences(String(text ?? '').replace(/\s+/g, ' ').trim());
  if (all.length === 0) return '';
  const kept = [];
  for (const sentence of all) {
    if (kept.length > 0 && [...kept, sentence].join(' ').length > limit) break;
    kept.push(sentence);
  }
  while (kept.length > 1 && /:$/.test(kept[kept.length - 1])) kept.pop();
  return kept.join(' ').replace(/:$/, '.');
}

/** Whether a description ends a sentence with ':' (it introduces a list the description drops). */
export const endsWithColon = (text) => /:\s*$/.test(String(text ?? ''));

/** A description of at most 160 characters: whole sentences, or the first cut at a word. */
export function metaDescription(description) {
  const text = String(description ?? '').trim();
  if (text.length <= META_LIMIT) return null;
  const kept = [];
  for (const sentence of sentences(text)) {
    if ([...kept, sentence].join(' ').length > META_LIMIT) break;
    kept.push(sentence);
  }
  while (kept.length > 1 && /:$/.test(kept[kept.length - 1])) kept.pop();
  if (kept.length > 0 && !/:$/.test(kept[0])) return kept.join(' ');
  const cut = text.slice(0, META_LIMIT - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:(–-]+$/, '')}…`;
}

/** Omega's badge wording, from the checkout (null parts when a module cannot be read). */
export async function loadBadgeWording(omegaDir) {
  const blocks = path.join(omegaDir, 'docs', 'public-docs', 'site', 'blocks');
  const load = async (file) => {
    try {
      return await import(pathToFileURL(path.join(blocks, file)).href);
    } catch {
      return {};
    }
  };
  const badges = await load('_badges.mjs');
  const extras = await load('_page-extras.mjs');
  return { evidence: badges.EVIDENCE ?? null, requires: badges.REQUIRES ?? null, appliesTo: extras.APPLIES_TO ?? null };
}

/** The frontmatter lines for a page's status badges (pages.json fields). */
export function badgeFields(page, wording, yamlString) {
  const lines = [];
  const evidence = page.evidence && wording.evidence?.[page.evidence];
  if (evidence) {
    lines.push(`omegaEvidence: ${yamlString(evidence.text)}`);
    if (evidence.meaning) lines.push(`omegaEvidenceNote: ${yamlString(evidence.meaning)}`);
  }
  const surfaces = Array.isArray(page['applies-to']) ? page['applies-to'] : [];
  if (surfaces.length > 0) {
    lines.push(`omegaAppliesTo: [${surfaces.map((surface) => yamlString(wording.appliesTo?.[surface] ?? surface)).join(', ')}]`);
  }
  if (page.requires) lines.push(`omegaRequires: ${yamlString(wording.requires?.[page.requires] ?? `Requires ${page.requires}`)}`);
  return lines;
}
