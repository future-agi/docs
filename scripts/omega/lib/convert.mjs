/**
 * @module omega/lib/convert
 *
 * One Omega Markdown twin to the body of one MDX page. Block by block:
 *
 * - fenced code is rendered by code-blocks.mjs: a `mermaid` fence becomes the site's
 *   `<Mermaid chart={...} />`, a titled fence a `<CodeBlock title=…>` with its provenance
 *   caption, any other fence stays as written;
 * - Omega's tab groups, card grids, steps and hero, which the twin carries as structure
 *   markers (markers.mjs), become the site's components (containers.mjs);
 * - GitHub alerts (`> [!NOTE]`, `[!TIP]`, `[!WARNING]`, `[!CAUTION]`, `[!IMPORTANT]`) become
 *   the site's Note, Tip, Warning and Callout components, with the optional bold title line
 *   (`**Limits.**`) as the title, the way Omega's own renderer reads it;
 * - other blockquotes stay blockquotes, their contents converted the same way;
 * - `<details><summary>…</summary>` is split onto lines of its own, which MDX reads as JSX
 *   with Markdown inside;
 * - everything else is inline text, converted by inline.mjs (escaping, links).
 *
 * twin.mjs removes the twin's frontmatter, preamble, title and lead first.
 */

import { newCodeStats, renderFence } from './code-blocks.mjs';
import { convertContainer, newStructureStats } from './containers.mjs';
import { convertInline, plainText } from './inline.mjs';
import { readMarkerLine } from './markers.mjs';

const FENCE_OPEN = /^(\s*)(`{3,}|~{3,})(.*)$/;
const QUOTE = /^(\s*)>\s?/;
const CALLOUT = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i;
const CALLOUT_TITLE = /^\s*\*\*([^*]+?)[.:]?\*\*\s*$/;
const HEADING = /^ {0,3}#{1,6}(\s|$)/;
const DETAILS_OPEN = /^(\s*)<details(\s+open)?>\s*(?:<summary>(.*?)<\/summary>)?\s*$/i;
const SUMMARY = /^(\s*)<summary>(.*?)<\/summary>\s*$/i;
const DETAILS_CLOSE = /^(\s*)<\/details>\s*$/i;
// Only standalone, empty aliases with a literal slug id bypass ordinary HTML escaping.
const ANCHOR_ALIAS = /^ {0,3}<a id="[A-Za-z][A-Za-z0-9_-]*"><\/a>\s*$/;
const TABLE_ROW = /^\s*\|/;

/** How each GitHub alert kind is drawn with the site's components. */
const ALERTS = {
  note: { tag: 'Note', attributes: '', defaultTitle: null },
  tip: { tag: 'Tip', attributes: '', defaultTitle: null },
  warning: { tag: 'Warning', attributes: '', defaultTitle: null },
  caution: { tag: 'Callout', attributes: 'type="error"', defaultTitle: 'Caution' },
  important: { tag: 'Callout', attributes: 'type="info"', defaultTitle: 'Important' }
};

function isFenceCloser(line, marker) {
  const match = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
  return Boolean(match && match[1][0] === marker[0] && match[1].length >= marker.length);
}

/** Ensure the output ends with one blank line (JSX with Markdown inside needs it). */
function blankLine(out) {
  if (out.length > 0 && out[out.length - 1] !== '') out.push('');
}

/**
 * Convert Markdown lines to MDX lines. `ctx` holds `rewriteLink(href)` and `stats`.
 */
export function convertLines(lines, ctx) {
  const out = [];
  let block = [];
  // A text block is converted as a whole, so a code span may cross a line break, except for
  // table rows: GFM reads each row on its own, so a code span never spans two rows.
  const flush = () => {
    let run = [];
    const emit = () => {
      if (run.length > 0) out.push(...convertInline(run.join('\n'), ctx.rewriteLink, ctx.recipes).split('\n'));
      run = [];
    };
    for (const line of block) {
      if (TABLE_ROW.test(line)) {
        emit();
        // A table row that does not end in `|` is usually one row split over lines in the
        // source, which renders as several broken rows: worth fixing there.
        if (!/\|\s*$/.test(line)) ctx.stats.brokenTableRows.push(line.trim().slice(0, 60));
        out.push(convertInline(line, ctx.rewriteLink, ctx.recipes));
      } else {
        run.push(line);
      }
    }
    emit();
    block = [];
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index];

    const structure = readMarkerLine(line);
    if (structure) {
      flush();
      if (structure.open && structure.open !== 'tab') {
        const container = convertContainer(lines, index, ctx, convertLines);
        blankLine(out);
        out.push(...container.lines);
        index = container.next;
      } else {
        ctx.stats.structure.strayMarkers += 1; // a tab or closer outside its container
        index += 1;
      }
      continue;
    }

    const fence = FENCE_OPEN.exec(line);
    if (fence && !(fence[2][0] === '`' && fence[3].includes('`'))) {
      flush();
      const [, indent, marker, info] = fence;
      let end = index + 1;
      while (end < lines.length && !isFenceCloser(lines[end], marker)) end += 1;
      const body = lines.slice(index + 1, end);
      const closed = end < lines.length;
      const rendered = renderFence({ line, indent, info, body, closer: closed ? lines[end] : `${indent}${marker}` }, ctx);
      if (rendered.mermaid) dropDiagramLabel(out);
      out.push(...rendered.lines);
      index = closed ? end + 1 : end;
      continue;
    }

    if (line.trim() === '') {
      flush();
      out.push('');
      index += 1;
      continue;
    }

    const quote = QUOTE.exec(line);
    if (quote) {
      flush();
      const body = [];
      let end = index;
      while (end < lines.length && QUOTE.test(lines[end])) {
        body.push(lines[end].replace(QUOTE, ''));
        end += 1;
      }
      out.push(...convertQuote(body, quote[1], ctx));
      index = end;
      continue;
    }

    if (block.length === 0 && ANCHOR_ALIAS.test(line)) {
      flush();
      blankLine(out);
      out.push(line.trimEnd(), '');
      index += 1;
      continue;
    }

    const details = DETAILS_OPEN.exec(line);
    if (details) {
      flush();
      blankLine(out);
      out.push(`${details[1]}<details${details[2] ? ' open' : ''}>`);
      if (details[3] !== undefined) {
        out.push(`${details[1]}<summary>${convertInline(details[3], ctx.rewriteLink, ctx.recipes)}</summary>`, '');
      }
      ctx.stats.details += 1;
      index += 1;
      continue;
    }

    const summary = SUMMARY.exec(line);
    if (summary) {
      flush();
      out.push(`${summary[1]}<summary>${convertInline(summary[2], ctx.rewriteLink, ctx.recipes)}</summary>`, '');
      index += 1;
      continue;
    }

    const close = DETAILS_CLOSE.exec(line);
    if (close) {
      flush();
      blankLine(out);
      out.push(`${close[1]}</details>`, '');
      index += 1;
      continue;
    }

    if (HEADING.test(line)) {
      flush();
      out.push(convertInline(line, ctx.rewriteLink, ctx.recipes));
      index += 1;
      continue;
    }

    block.push(line);
    index += 1;
  }
  flush();
  return out;
}

/** A blockquote: a GitHub alert becomes a component, any other quote stays a quote. */
function convertQuote(body, indent, ctx) {
  const kind = body.length > 0 ? CALLOUT.exec(body[0].trim()) : null;
  if (!kind) {
    ctx.quoteDepth += 1;
    const inner = trimBlank(convertLines(body, ctx));
    ctx.quoteDepth -= 1;
    return inner.map((text) => (text === '' ? `${indent}>` : `${indent}> ${text}`));
  }
  const name = kind[1].toLowerCase();
  const alert = ALERTS[name];
  let rest = body.slice(1);
  let title = null;
  const first = rest.findIndex((text) => text.trim() !== '');
  if (first >= 0) {
    const match = CALLOUT_TITLE.exec(rest[first]);
    if (match) {
      title = plainText(match[1].trim());
      rest = rest.slice(first + 1);
    }
  }
  title = title ?? alert.defaultTitle;
  const attributes = [alert.attributes, title ? `title={${JSON.stringify(title)}}` : ''].filter(Boolean).join(' ');
  ctx.stats.callouts[name] = (ctx.stats.callouts[name] ?? 0) + 1;
  ctx.quoteDepth += 1;
  const inner = trimBlank(convertLines(rest, ctx));
  ctx.quoteDepth -= 1;
  return [
    '',
    `${indent}<${alert.tag}${attributes ? ` ${attributes}` : ''}>`,
    '',
    ...inner.map((text) => (text === '' ? '' : `${indent}${text}`)),
    '',
    `${indent}</${alert.tag}>`,
    ''
  ];
}

function trimBlank(lines) {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === '') start += 1;
  while (end > start && lines[end - 1].trim() === '') end -= 1;
  return lines.slice(start, end);
}

/**
 * Collapse runs of blank lines outside code fences and trim blank lines at both ends.
 * Lines inside a fence are kept byte for byte.
 */
export function tidy(lines) {
  const out = [];
  let fence = null;
  for (const line of lines) {
    if (fence) {
      out.push(line);
      if (isFenceCloser(line, fence)) fence = null;
      continue;
    }
    const open = FENCE_OPEN.exec(line);
    if (open && !(open[2][0] === '`' && open[3].includes('`'))) {
      fence = open[2];
      out.push(line);
      continue;
    }
    if (line.trim() === '' && (out.length === 0 || out[out.length - 1] === '')) continue;
    out.push(line.trim() === '' ? '' : line);
  }
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  return out;
}

export function newStats() {
  return {
    mermaid: 0,
    codeBlocks: 0,
    details: 0,
    redactions: 0,
    callouts: {},
    brokenTableRows: [],
    structure: newStructureStats(),
    code: newCodeStats(),
    siteNotes: { applied: [], missing: [] }
  };
}

/**
 * The twin writes a diagram's alt text as a `**Diagram:** …` line above its fence. The site
 * gives it to the chart as its accessible title instead (Omega shows it only to screen
 * readers), so the line is dropped from the text.
 */
function dropDiagramLabel(out) {
  let last = out.length - 1;
  while (last >= 0 && out[last] === '') last -= 1;
  if (last >= 0 && /^\s*\*\*Diagram:\*\*\s/.test(out[last]) && (last === 0 || out[last - 1] === '')) out.splice(last, out.length - last);
}

/**
 * Convert a page body (its lines) to MDX lines. `options`: rewriteLink, stats, and for code
 * provenance `codeFrame` (provenance.mjs) and `sourceFences` (the page's source fences, or
 * null). Fence k of the twin is paired with source fence k; when the two lists do not match
 * (count or languages), the page is converted again without the pairing and `stats`
 * records it in `unpaired`.
 */
export function convertBody(lines, { rewriteLink, stats, codeFrame = null, sourceFences = null, page = null, recipes = null }) {
  const run = (provenance, into) => {
    const ctx = { rewriteLink, recipes, stats: into, codeFrame, provenance, fences: [], quoteDepth: 0 };
    ctx.convertInline = (text) => convertInline(text, rewriteLink, recipes);
    const out = convertLines(lines, ctx);
    return { out, fences: ctx.fences };
  };
  if (!sourceFences) return run(null, stats).out;
  const scratch = newStats();
  const paired = run(sourceFences, scratch);
  const matches =
    paired.fences.length === sourceFences.length && paired.fences.every((language, index) => language === sourceFences[index].language);
  if (matches) {
    mergeStats(stats, scratch);
    return paired.out;
  }
  stats.unpaired = stats.unpaired ?? [];
  stats.unpaired.push(`${page ?? '?'} (${paired.fences.length} fences in the twin, ${sourceFences.length} in the source)`);
  return run(null, stats).out;
}

/** Add the counts of `from` into `into`. */
function mergeStats(into, from) {
  for (const key of ['mermaid', 'codeBlocks', 'details', 'redactions']) into[key] += from[key];
  for (const [kind, count] of Object.entries(from.callouts)) into.callouts[kind] = (into.callouts[kind] ?? 0) + count;
  into.brokenTableRows.push(...from.brokenTableRows);
  for (const [key, value] of Object.entries(from.structure)) {
    if (value instanceof Set) for (const item of value) into.structure[key].add(item);
    else into.structure[key] += value;
  }
  for (const [key, value] of Object.entries(from.code)) into.code[key] += value;
}
