// The frontmatter as the build parses it (page-frontmatter.mjs). Launch review (DOCS-API-SWEEP cloud
// gates at 54fe054a74, 2026-10-24, findings 1 and 2): clone-dataset.mdx's description had raw inner
// double quotes, the whole-site build stopped on it, and check:api-contract passed it; escaping the
// quotes let the build parse it but changed the text the truth gate read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFrontmatter, frontmatterProblems } from './page-frontmatter.mjs';
import { pageMarkupProblems } from './page-markup.mjs';

const REL = 'src/pages/docs/api/datasets/clone-dataset.mdx';
const page = (description) => `---\ntitle: "Clone Dataset"\ndescription: ${description}\n---\n\nBody.\n`;
const RAW_QUOTES = '"Create a copy named by `new_dataset_name` or, by default, "Copy of" and the source dataset\'s name."';
const FIXED = '"Create a copy named by `new_dataset_name` or, by default, `Copy of` followed by the source dataset\'s name."';

test('raw inner double quotes are a YAML error at the line and column the build reports', () => {
  const r = buildFrontmatter(page(RAW_QUOTES));
  assert.equal(r.error?.line, 3);
  // The column (1-based) of the C after the quote that closes the string: 205 on the real page.
  assert.equal(r.error?.column, 'description: '.length + RAW_QUOTES.indexOf('"Copy of"') + 2);
  assert.match(r.error.reason, /bad indentation of a mapping entry/);
  const problems = frontmatterProblems(REL, page(RAW_QUOTES));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /clone-dataset\.mdx:3:\d+: the frontmatter is not valid YAML \(bad indentation of a mapping entry\), so the build stops here/);
  // check:api-contract reads it through pageMarkupProblems.
  assert.match(pageMarkupProblems(REL, page(RAW_QUOTES)).join('\n'), /the frontmatter is not valid YAML/);
});

test('the fixed line parses to the text the truth gate reads', () => {
  const r = buildFrontmatter(page(FIXED));
  assert.equal(r.error, undefined);
  assert.equal(r.data.description, FIXED.slice(1, -1));
  assert.deepEqual(frontmatterProblems(REL, page(FIXED)), []);
  assert.deepEqual(pageMarkupProblems(REL, page(FIXED)), []);
});

test('a value the build and the gate read differently is refused: an escape, a doubled quote, several lines', () => {
  const escaped = frontmatterProblems(REL, page(RAW_QUOTES.replace('"Copy of"', '\\"Copy of\\"')));
  assert.equal(escaped.length, 1);
  assert.match(escaped[0], /clone-dataset\.mdx:3: the build shows the description as .*, the truth gate read .*; write it on one line, double-quoted, with no escapes/);
  assert.equal(frontmatterProblems(REL, page("'The source dataset''s name.'")).length, 1);
  assert.equal(frontmatterProblems(REL, page('>-\n  Folded over\n  two lines.')).length, 1);
  // A plain or single-quoted value that reads the same both ways stands.
  assert.deepEqual(frontmatterProblems(REL, page("'Copy the dataset.'")), []);
  assert.deepEqual(frontmatterProblems(REL, page('Copy the dataset.')), []);
});

test('no frontmatter is an empty mapping; a list is not a mapping; the line counts from a leading blank line', () => {
  assert.deepEqual(buildFrontmatter('Body only.\n'), { data: {} });
  assert.deepEqual(frontmatterProblems(REL, 'Body only.\n'), []);
  assert.match(buildFrontmatter('---\n- a\n- b\n---\n').error.reason, /not a mapping/);
  assert.equal(buildFrontmatter(`\n${page(RAW_QUOTES)}`).error.line, 4);
});
