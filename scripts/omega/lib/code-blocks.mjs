/**
 * @module omega/lib/code-blocks
 *
 * One fenced block of a twin, as MDX.
 *
 * - A `mermaid` fence becomes `<Mermaid chart={…} />`: made mermaid@11-safe (mermaid.mjs),
 *   with Omega's node classes defined and the fence's `title="…"` as the chart's accTitle.
 * - Any other fence is kept as written. Astro's code highlighter drops a fence's meta, so
 *   a block with a title (an author's `title="…"`, or the file an include fills it from) is
 *   wrapped in the site's `<CodeBlock title=…>`, and its provenance (the source lines on
 *   GitHub, the test that runs it, "Verified by" markers, output checked in CI) is a caption
 *   line under it. provenance.mjs works out both; `ctx.codeFrame` is its `codeFrame`.
 *   Annotated blocks lose their `// (n)` markers, as on the Omega site, since the numbered
 *   notes follow the block.
 *
 * Every fence outside a blockquote counts as fence k of the page (`ctx.fences`), the index
 * provenance.mjs pairs with fence k of the Omega source. Omega reads no fence inside a
 * blockquote, so neither is counted here.
 */

import { mermaidCompat, withAccessibleTitle, withOmegaClasses } from './mermaid.mjs';
import { infoTitle, stripAnnotationMarker } from './provenance.mjs';
import { rewriteNpmSpecifiers } from './npm-specifiers.mjs';

const stripIndent = (line, width) => {
  let index = 0;
  while (index < width && line[index] === ' ') index += 1;
  return line.slice(index);
};

/** The language of a fence's info string, lower case ('' for none). */
export const fenceLanguage = (info) => (info.trim().split(/[\s{]/)[0] ?? '').toLowerCase();

/** The frame fence `index` of the page would get (null for a plain block), for container decisions. */
export function frameAt(ctx, index, info) {
  if (!ctx.codeFrame) return null;
  return ctx.codeFrame(info, ctx.provenance?.[index] ?? null);
}

/**
 * The MDX lines for one fence: `line` is its opener, `info` its info string, `body` its
 * lines, `closer` its closing line. Returns { lines, mermaid }.
 */
export function renderFence({ line, indent, info, body, closer }, ctx) {
  const language = fenceLanguage(info);
  const index = ctx.quoteDepth > 0 ? null : ctx.fences.push(language) - 1;
  if (language === 'mermaid') {
    const compat = mermaidCompat(body.map((text) => stripIndent(text, indent.length)).join('\n'));
    const { chart, added } = withOmegaClasses(compat);
    ctx.stats.mermaid += 1;
    ctx.stats.code.classDefs += added;
    const titled = withAccessibleTitle(chart, infoTitle(info));
    return { lines: [`${indent}<Mermaid chart={${JSON.stringify(titled)}} />`], mermaid: true };
  }
  ctx.stats.codeBlocks += 1;
  const frame = index === null ? null : frameAt(ctx, index, info);
  if (infoTitle(info)) ctx.stats.code.titled += 1;
  const annotated = frame?.annotated ? body.map(stripAnnotationMarker) : body;
  const code = annotated.length === 0 ? [] : rewriteNpmSpecifiers(annotated.join('\n'), { language, stats: ctx.stats.npmNames, page: ctx.page }).split('\n');
  if (frame?.annotated) ctx.stats.code.annotated += 1;
  const fence = [line, ...code, closer];
  if (!frame || (!frame.title && !frame.caption)) return { lines: fence, mermaid: false };
  if (frame.caption) ctx.stats.code.captions += 1;
  if (frame.caption.includes('Verified by:')) ctx.stats.code.verifiedBy += (frame.caption.match(/Verified by:/g) ?? []).length;
  if (indent !== '' || ctx.quoteDepth > 0) {
    // JSX inside a list item or a quote is fragile in MDX: the block stays a plain fence,
    // and the caption is a line of its own under it.
    const caption = frame.caption ? ['', `${indent}${frame.title ? `${frame.title}. ` : ''}${frame.caption}`] : [];
    return { lines: [...fence, ...caption], mermaid: false };
  }
  const out = [];
  if (frame.title) {
    ctx.stats.code.framed += 1;
    const language = frame.language ? ` language=${JSON.stringify(frame.language)}` : '';
    out.push('', `<CodeBlock title={${JSON.stringify(frame.title)}}${language}>`, '', ...fence, '', '</CodeBlock>', '');
  } else {
    out.push(...fence);
  }
  if (frame.caption) out.push('', '<div class="omega-code-caption text-xs -mt-3 mb-4">', '', frame.caption, '', '</div>', '');
  return { lines: out, mermaid: false };
}

export function newCodeStats() {
  return { titled: 0, framed: 0, captions: 0, verifiedBy: 0, annotated: 0, classDefs: 0 };
}
