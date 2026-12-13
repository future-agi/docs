/**
 * The frontmatter as the build reads it. @astrojs/mdx (safeParseFrontmatter) and Astro's Markdown
 * pages parse it with parseFrontmatter from @astrojs/markdown-remark, which is js-yaml; a block that
 * does not parse stops the whole-site build. buildFrontmatter is that same call, so a local check can
 * say what the build will say without building.
 *
 * On an API page the truth gate reads the title and description with a line regex
 * (page-sentences.mjs `frontmatter`: the text after the key, its outer quotes removed). That is what
 * the reader sees only when the build parses the value to the same text, so frontmatterProblems also
 * fails a value the two read differently: an escape (\" or \\), a doubled '' or a value over several
 * lines.
 *
 * Launch review (DOCS-API-SWEEP cloud gates at 54fe054a74, 2026-10-24, findings 1 and 2): a
 * double-quoted description with raw inner double quotes (clone-dataset.mdx) stopped the build with
 * "bad indentation of a mapping entry", and check:api-contract passed it, because nothing local parsed
 * frontmatter (the sweep's mdx-compile harness stripped it before compiling the body).
 */
import { parseFrontmatter, isFrontmatterValid } from '@astrojs/markdown-remark';
import { frontmatter } from './page-sentences.mjs';

// The opening delimiter as parseFrontmatter finds it (a BOM or blank lines may come first).
const OPENING = /^(?:﻿?|\s*\n)(?:---|\+\+\+)/;

/**
 * The build's reading of a page's frontmatter: { data } (an object; {} when the page has none), or
 * { error: { line, column, reason } } with the line and column in the file (1-based).
 */
export function buildFrontmatter(source) {
  const src = String(source ?? '');
  const head = OPENING.exec(src);
  // The parsed text starts right after the opening delimiter, on its line.
  const first = head ? src.slice(0, head.index + head[0].length).split('\n').length : 1;
  let data;
  try {
    ({ frontmatter: data } = parseFrontmatter(src, { frontmatter: 'empty-with-spaces' }));
  } catch (e) {
    const mark = e?.mark || {};
    return { error: { line: first + (Number.isInteger(mark.line) ? mark.line : 0), column: (Number.isInteger(mark.column) ? mark.column : 0) + 1, reason: e?.reason || e?.message || String(e) } };
  }
  if (!isFrontmatterValid(data) || Array.isArray(data)) return { error: { line: first, column: 1, reason: 'the frontmatter is not a mapping of keys to values' } };
  return { data };
}

/** Problems with an API page's frontmatter: it does not parse, or the build and the truth gate read its title or description differently. */
export function frontmatterProblems(rel, source) {
  const r = buildFrontmatter(source);
  if (r.error) return [`${rel}:${r.error.line}:${r.error.column}: the frontmatter is not valid YAML (${r.error.reason}), so the build stops here; in a double-quoted value write no raw " (use a code span)`];
  const fm = frontmatter(String(source ?? ''));
  const out = [];
  for (const key of ['title', 'description']) {
    const built = r.data[key];
    const read = fm[key];
    if (built === undefined && read === null) continue;
    if (built !== read) out.push(`${rel}:${fm.lines[key] || 1}: the build shows the ${key} as ${JSON.stringify(built)}, the truth gate read ${JSON.stringify(read)}; write it on one line, double-quoted, with no escapes`);
  }
  return out;
}
