/**
 * @module omega/lib/inline
 *
 * Inline Markdown to MDX: everything the converter does inside one block of text (a
 * paragraph, a list, a table, a heading). Code spans are left exactly as written; outside
 * them, the characters MDX reads as syntax (`{`, `}` and `<`) are escaped, HTML comments
 * are dropped, autolinks become Markdown links, and every link destination goes through
 * the caller's `rewriteLink`.
 *
 * Code spans are found per block, not per line: a span may cross a line break inside a
 * paragraph, and a `<` inside one is code, not a tag.
 */

import { nameRecipes } from './cookbook-names.mjs';

const ASCII_PUNCTUATION = /[!-/:-@[-`{-~]/;

/**
 * Split text into code spans and the text between them, the way CommonMark pairs
 * backtick runs: a run of n backticks opens a span that the next run of exactly n closes.
 * A backslash outside a span escapes the character after it, including a backtick.
 */
export function splitCodeSpans(text) {
  const parts = [];
  let buffer = '';
  let index = 0;
  const flush = () => {
    if (buffer) parts.push({ code: false, text: buffer });
    buffer = '';
  };
  while (index < text.length) {
    const character = text[index];
    if (character === '\\' && index + 1 < text.length) {
      buffer += text.slice(index, index + 2);
      index += 2;
      continue;
    }
    if (character !== '`') {
      buffer += character;
      index += 1;
      continue;
    }
    const run = backtickRun(text, index);
    let scan = index + run;
    let close = -1;
    while (scan < text.length) {
      if (text[scan] !== '`') {
        scan += 1;
        continue;
      }
      const length = backtickRun(text, scan);
      if (length === run) {
        close = scan;
        break;
      }
      scan += length;
    }
    if (close < 0) {
      buffer += text.slice(index, index + run);
      index += run;
      continue;
    }
    flush();
    parts.push({ code: true, text: text.slice(index, close + run) });
    index = close + run;
  }
  flush();
  return parts;
}

function backtickRun(text, start) {
  let length = 0;
  while (text[start + length] === '`') length += 1;
  return length;
}

/**
 * Escape what MDX would read as JSX or an expression: `{`, `}` and `<`. A backslash
 * escape already in the source is kept as it is (`\{` stays `\{`, and `\\{` becomes
 * `\\\{`, an escaped backslash then an escaped brace).
 */
export function escapeMdxText(text) {
  let out = '';
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '\\' && index + 1 < text.length && ASCII_PUNCTUATION.test(text[index + 1])) {
      out += text.slice(index, index + 2);
      index += 1;
    } else if (character === '<') {
      // Preserve narrowly defined empty ID-only anchor elements (<a id="..."></a>)
      // so fragment links (such as refusal codes) resolve in rendered MDX without
      // permitting arbitrary inline HTML.
      const anchor = text.slice(index).match(/^<a id="([A-Za-z0-9_-]+)"><\/a>/);
      if (anchor) {
        out += anchor[0];
        index += anchor[0].length - 1;
      } else {
        out += '\\<';
      }
    } else if (character === '{' || character === '}') {
      out += `\\${character}`;
    } else {
      out += character;
    }
  }
  return out;
}

/**
 * Astro's MDX pipeline runs remark-smartypants, which turns `--` into an em dash, so a CLI
 * flag written in prose (`--expires-at`) would read "—expires-at", in the text and in the
 * page's table of contents. Omega's renderer has no smartypants. An inline element between
 * the two hyphens keeps them: `-<span>-</span>expires-at` renders "--expires-at", and a
 * heading's text and id are those of "--expires-at". (An expression such as `{'-'}` would
 * put its quotes in the TOC text; a character reference is decoded before smartypants runs.)
 * Applied after escaping, to text outside code spans and link destinations.
 */
const DOUBLE_HYPHEN = /(?<![-\w\\/.:=])--(?=[A-Za-z])/g; // not inside a URL or path (`/a/--b`, `x=--y`)
const keepDoubleHyphens = (text) => text.replace(DOUBLE_HYPHEN, '-<span>-</span>');
const escapeText = (text) => keepDoubleHyphens(escapeMdxText(text));

/** Characters a link destination must not carry into MDX. */
function encodeDestination(destination) {
  return destination.replace(/[{}<>\s]/g, (character) => encodeURIComponent(character));
}

/**
 * Read a link destination starting at `start` (just after `](`). Handles `<...>`
 * destinations and balanced parentheses. Returns { destination, title, end } where
 * `end` is the index just after the closing `)`, or null when it is not a link.
 */
function readDestination(text, start) {
  let index = start;
  while (text[index] === ' ') index += 1;
  let destination = '';
  if (text[index] === '<') {
    const close = text.indexOf('>', index);
    if (close < 0 || text.slice(index, close).includes('\n')) return null;
    destination = text.slice(index + 1, close);
    index = close + 1;
  } else {
    let depth = 0;
    const begin = index;
    while (index < text.length) {
      const character = text[index];
      if (character === '\\' && index + 1 < text.length) {
        index += 2;
        continue;
      }
      if (/\s/.test(character)) break;
      if (character === '(') depth += 1;
      if (character === ')') {
        if (depth === 0) break;
        depth -= 1;
      }
      index += 1;
    }
    destination = text.slice(begin, index);
  }
  let title = '';
  const rest = /^(\s+("[^"\n]*"|'[^'\n]*'))?\s*\)/.exec(text.slice(index));
  if (!rest) return null;
  title = rest[2] ?? '';
  return { destination, title, end: index + rest[0].length };
}

/**
 * Convert one text segment (no code spans in it): drop HTML comments, turn autolinks into
 * Markdown links, rewrite link destinations, and escape the rest. `rewriteLink(href)`
 * returns the new destination, or null to drop the link and keep its text.
 */
function convertTextSegment(text, rewriteLink, state) {
  let source = text.replace(/<!--[\s\S]*?-->/g, '');
  source = source.replace(/<((?:https?|mailto):[^>\s]+)>/g, (_, url) => `[${url}](${url})`);
  source = source.replace(/<([\w.+-]+@[\w-]+(?:\.[\w-]+)+)>/g, (_, address) => `[${address}](mailto:${address})`);
  let out = '';
  let index = 0;
  while (index < source.length) {
    const at = source.indexOf('](', index);
    if (at < 0) break;
    const link = readDestination(source, at + 2);
    if (!link) {
      out += escapeText(source.slice(index, at + 2));
      index = at + 2;
      continue;
    }
    out += escapeText(source.slice(index, at));
    const rewritten = rewriteLink(link.destination);
    if (rewritten === null) {
      // Drop the destination: the text before `](` stays as bracketed text. Mark the
      // opening bracket for removal by the caller (see convertInline).
      state.dropped += 1;
      out += '\u0000DROP\u0000';
    } else {
      out += `](${encodeDestination(rewritten)}${link.title ? ` ${link.title}` : ''})`;
    }
    index = link.end;
  }
  out += escapeText(source.slice(index));
  return out;
}

/**
 * Convert a block of inline Markdown. Returns the MDX text. `rewriteLink` sees every
 * link and image destination outside code spans; `recipes` (see cookbook-names.mjs) names
 * the cookbook recipes the text refers to by number.
 */
export function convertInline(text, rewriteLink, recipes = null) {
  const state = { dropped: 0 };
  let atLineStart = true;
  let out = '';
  for (const part of splitCodeSpans(text)) {
    if (part.code) {
      out += part.text;
    } else {
      out += guardModuleKeywords(nameRecipes(convertTextSegment(part.text, rewriteLink, state), recipes), atLineStart);
    }
    atLineStart = part.text.endsWith('\n');
  }
  if (state.dropped > 0) out = unwrapDroppedLinks(out);
  // Outside code, every `<` and `{` is escaped by now, so a line that still starts with one
  // is inside a code span that crosses a line break. MDX would try to read it as JSX or an
  // expression before it sees the code span, so the break becomes a space, which is what a
  // code span renders a line break as anyway.
  return out.replace(/\n[ \t]*(?=[<{])/g, ' ');
}

/**
 * MDX reads a line that starts with `import ` or `export ` as an ES module statement.
 * Write the first letter as a character reference on such lines (outside code spans), so
 * the line stays prose. `atLineStart` says whether the segment itself starts a line.
 */
function guardModuleKeywords(segment, atLineStart) {
  const guard = (line) => line.replace(/^([ \t]*)(?:(i)(mport\s)|(e)(xport\s))/, (_, indent, i, restI, e, restE) =>
    i ? `${indent}&#105;${restI}` : `${indent}&#101;${restE}`
  );
  const lines = segment.split('\n');
  return lines.map((line, index) => (index === 0 && !atLineStart ? line : guard(line))).join('\n');
}

/**
 * A link whose destination was dropped reads `[text` + DROP marker: remove the marker and
 * the `[` that opened the link, keeping the text. The opening bracket is the last `[` before
 * the marker that is not escaped and is not inside a code span.
 */
function unwrapDroppedLinks(text) {
  let out = text;
  for (let marker = out.indexOf('\u0000DROP\u0000'); marker >= 0; marker = out.indexOf('\u0000DROP\u0000')) {
    let depth = 0;
    let open = -1;
    for (let index = marker - 1; index >= 0; index -= 1) {
      const character = out[index];
      if (out[index - 1] === '\\') continue;
      if (character === ']') depth += 1;
      if (character === '[') {
        if (depth === 0) {
          open = index;
          break;
        }
        depth -= 1;
      }
    }
    const tail = out.slice(marker + '\u0000DROP\u0000'.length);
    out = open >= 0 ? out.slice(0, open) + out.slice(open + 1, marker) + tail : out.slice(0, marker) + tail;
  }
  return out;
}

/**
 * Plain text of inline Markdown, for frontmatter: code, links, emphasis reduced to text.
 * Code spans are set aside first, so `_API_KEY` or `**kwargs` inside one is not read as
 * emphasis.
 */
export function plainText(markdown) {
  const spans = [];
  const masked = String(markdown ?? '').replace(/`([^`]+)`/g, (_, code) => `\u0000${spans.push(code) - 1}\u0000`);
  return masked
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_]/g, '$1$2')
    .replace(/\u0000(\d+)\u0000/g, (_, index) => spans[Number(index)])
    .replace(/\s+/g, ' ')
    .trim();
}
