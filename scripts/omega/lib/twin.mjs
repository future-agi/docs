/**
 * @module omega/lib/twin
 *
 * A Markdown twin before conversion: its frontmatter, its "Canonical: … / Index: …"
 * preamble and its first `#` heading are removed (the site's layout draws the title from
 * the page's own frontmatter), and its lead paragraph is found, since the layout shows the
 * lead as the page's description. Local paths a recorded output carries are neutralised.
 */

import { stripCountTokens } from '../../../src/lib/count-tokens.mjs';
import { plainText } from './inline.mjs';
import { readMarkerLine } from './markers.mjs';

/**
 * The twin without its frontmatter, preamble and first `#` heading.
 * Returns { body, title } where `title` is that heading's text (or null).
 */
export function twinBody(twin) {
  let text = twin.replace(/\r\n/g, '\n');
  const frontmatter = /^---\n[\s\S]*?\n---\n/.exec(text);
  if (frontmatter) text = text.slice(frontmatter[0].length);
  const lines = text.split('\n');
  let index = 0;
  // A structure marker above the title (a hero that wraps the H1) is kept for the body.
  const kept = [];
  while (index < lines.length && (/^(Canonical|Index): /.test(lines[index]) || lines[index].trim() === '' || readMarkerLine(lines[index]))) {
    if (readMarkerLine(lines[index])) kept.push(lines[index], '');
    index += 1;
  }
  let title = null;
  if (index < lines.length && /^#\s/.test(lines[index])) {
    title = lines[index].replace(/^#\s+/, '').replace(/\s+#+\s*$/, '').trim();
    index += 1;
  }
  return { body: [...kept, ...lines.slice(index)].join('\n'), title };
}

/**
 * Omega's builder cuts a page's lead (pages.json `lead`, its <meta name="description">) at
 * this many characters, often mid-word ("a ranking la").
 */
const OMEGA_LEAD_CLIP = 200;

/** A line that ends Omega's first paragraph (its builder's `firstParagraph`). */
const PARAGRAPH_BREAK = /^(```|~~~|\||>|<!--|\s*[-*+]\s|\s*\d+[.)]\s|#)/;

/** A lead cut at a word boundary, marked with an ellipsis, for when no full paragraph exists. */
function clipLead(text, wasCut = text.length >= OMEGA_LEAD_CLIP - 5) {
  if (!wasCut || /[.!?:)]$/.test(text)) return text;
  const cut = text.slice(0, text.lastIndexOf(' ') > 80 ? text.lastIndexOf(' ') : text.length);
  return `${cut.replace(/[\s,;:(–-]+$/, '')}…`;
}

/**
 * The page's lead: the body's first paragraph, when it is the one Omega's lead was taken
 * from. The layout shows the lead (the frontmatter description) under the title, so a lead
 * paragraph of plain text is dropped from the body rather than shown twice. A lead
 * paragraph with links stays, since the description is plain text and the links would be
 * lost: `leadInBody` says so, and the page's frontmatter carries `descriptionInBody: true`
 * so the layout skips the visible description in that case. A lead that ends in ':' stays
 * too, since it introduces what follows it.
 *
 * Omega's `lead` is cut at 200 characters, so a paragraph that merely STARTS with a lead of
 * that length is the lead too; the description is then the whole paragraph, not the cut.
 * Returns { body, description, leadInBody }; `description` is plain text.
 */
export function dropLeadParagraph(body, rawLead) {
  // Omega's lead keeps the page's count tokens (`<!-- n: key -->75<!-- /n -->`), which the
  // twin's body has already resolved to the number. Whether Omega cut the lead is decided
  // on the raw lead, since its 200 characters count the tokens.
  const cut = String(rawLead ?? '').length >= OMEGA_LEAD_CLIP - 5;
  const lead = stripCountTokens(rawLead);
  const fallback = { body, description: lead ? clipLead(plainText(lead), cut) : '', leadInBody: false };
  if (!lead) return fallback;
  const lines = body.split('\n');
  let start = 0;
  // The lead may sit inside the landing page's hero: look past the hero's opening marker.
  while (start < lines.length && (lines[start].trim() === '' || readMarkerLine(lines[start])?.open === 'hero')) start += 1;
  let end = start;
  while (end < lines.length && lines[end].trim() !== '' && !(end > start && PARAGRAPH_BREAK.test(lines[end]))) end += 1;
  const paragraph = lines.slice(start, end);
  if (paragraph.length === 0 || /^\s*([#>|<*+-]|\d+[.)]\s|`{3}|~{3})/.test(paragraph[0])) return fallback;
  const normalize = (text) => plainText(text).replace(/\s+/g, ' ').trim();
  const text = normalize(paragraph.join(' '));
  const wanted = normalize(lead);
  const isLead = text === wanted || (cut && wanted.length > 0 && text.startsWith(wanted));
  if (!isLead) return fallback;
  const description = text;
  // A lead with links, or one that ends in ':' (it introduces the list or code under it),
  // stays in the body: the layout's plain-text description would lose the links, or the
  // thing the colon points at.
  if (/\]\(/.test(paragraph.join('\n')) || /:$/.test(text)) return { body, description, leadInBody: true };
  // Drop the paragraph; a block that continues right after it (a list with no blank line
  // before it) stays.
  const rest = lines.slice(end);
  while (rest.length > 0 && rest[0].trim() === '') rest.shift();
  return { body: [...lines.slice(0, start), ...rest].join('\n'), description, leadInBody: false };
}

/**
 * Local paths a recorded output can carry from the machine that recorded it (a temp
 * directory named after the user, a home directory). They are rewritten to neutral ones so no
 * personal path reaches this site; `redactions` counts them so the source can be fixed.
 */
const LOCAL_PATHS = [
  [/(?:\/private)?\/tmp\/claude-\d+\/[^\s"'`)\]]*/g, '/tmp/omega'],
  [/\/Users\/[A-Za-z0-9._-]+\//g, '/home/user/']
];

export function redactLocalPaths(text, stats) {
  let out = text;
  for (const [pattern, replacement] of LOCAL_PATHS) {
    out = out.replace(pattern, () => {
      stats.redactions += 1;
      return replacement;
    });
  }
  return out;
}
