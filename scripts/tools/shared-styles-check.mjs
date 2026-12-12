#!/usr/bin/env node
/**
 * shared-styles-check.mjs: a component that every section shows (the header, the search modal, the
 * menu) must be styled on every page, so none of its classes may be styled only by a section
 * stylesheet. A section stylesheet (src/styles/*.css other than global.css: reference.css, hub.css)
 * is bundled only into the pages of the layout that imports it.
 *
 * Launch-review finding: the search modal's scope buttons (All, Docs, Reference) were styled only in
 * reference.css, so outside /reference they showed as unstyled text with no selected state.
 *
 *   node scripts/tools/shared-styles-check.mjs [--root <repo dir>]
 *
 * Shared components: every component imported by two or more layouts (src/layouts/*.astro), plus
 * BaseLayout, and everything they import in turn. Their classes are the class attributes in their
 * markup and in their script strings, and classList calls. A class is "styled everywhere" when a
 * selector in global.css or in a <style> block of a shared component names it.
 *
 * Exit 0 clean, 1 problems.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d = null) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const ROOT = path.resolve(arg('root') || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
const SRC = path.join(ROOT, 'src');
const ALIASES = { '@docs/': 'src/components/docs/', '@layouts/': 'src/layouts/', '@components/': 'src/components/', '@lib/': 'src/lib/' };

const read = (f) => fs.readFileSync(f, 'utf8');
// Classes a shared component renders only for one section, each with the reason. An entry the
// components no longer use is reported, so the list cannot go stale.
const SECTION_ONLY = {
  'ref-guides-link': 'Header renders it only when ReferenceLayout passes guidesHref',
};

/** The component files (.astro, .tsx, .jsx) a file imports, resolved to absolute paths. */
function componentImports(file) {
  const out = [];
  const src = read(file);
  for (const m of src.matchAll(/import\s+(?:[\w{},\s*]+\s+from\s+)?['"]([^'"]+)['"]/g)) {
    let spec = m[1];
    if (!/\.(astro|tsx|jsx)$/.test(spec)) continue;
    const alias = Object.keys(ALIASES).find((a) => spec.startsWith(a));
    const abs = alias ? path.join(ROOT, ALIASES[alias], spec.slice(alias.length)) : spec.startsWith('.') ? path.resolve(path.dirname(file), spec) : null;
    if (abs && fs.existsSync(abs)) out.push(abs);
  }
  return out;
}

const layoutsDir = path.join(SRC, 'layouts');
const layouts = fs.readdirSync(layoutsDir).filter((f) => f.endsWith('.astro')).map((f) => path.join(layoutsDir, f));
const importedBy = new Map();
for (const l of layouts) for (const c of componentImports(l)) {
  if (c.startsWith(layoutsDir)) continue;
  importedBy.set(c, (importedBy.get(c) || 0) + 1);
}
const roots = [path.join(layoutsDir, 'BaseLayout.astro'), ...[...importedBy].filter(([, n]) => n >= 2).map(([c]) => c)];
const shared = new Set();
const queue = [...roots];
while (queue.length) {
  const f = queue.pop();
  if (shared.has(f)) continue;
  shared.add(f);
  for (const c of componentImports(f)) if (!c.startsWith(layoutsDir)) queue.push(c);
}

// Classes the shared components put on the page.
const TOKEN = /^-?[A-Za-z_][\w-]*$/;
const sharedClasses = new Map(); // class -> first file that uses it
const addTokens = (value, file) => {
  for (const t of value.replace(/\$\{[^}]*\}/g, ' ').split(/\s+/)) if (TOKEN.test(t) && !sharedClasses.has(t)) sharedClasses.set(t, file);
};
for (const f of shared) {
  const src = read(f);
  for (const m of src.matchAll(/\bclass(?:Name)?\s*=\s*(?:"([^"]*)"|'([^']*)'|\{?`([^`]*)`)/g)) addTokens(m[1] ?? m[2] ?? m[3] ?? '', f);
  for (const m of src.matchAll(/class=\\?["']([^"'\\]*)\\?["']/g)) addTokens(m[1], f);
  for (const m of src.matchAll(/classList\.(?:add|remove|toggle|contains)\(\s*['"]([^'"]+)['"]/g)) addTokens(m[1], f);
}

/** Class names in the selectors of a stylesheet, with the line each first appears on. */
function selectorClasses(css) {
  const out = new Map();
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  for (const m of clean.matchAll(/([^{}]+)\{/g)) {
    const sel = m[1].trim();
    if (!sel || sel.startsWith('@')) continue;
    const line = clean.slice(0, m.index + m[1].length - m[1].trimStart().length).split('\n').length;
    for (const c of sel.replace(/"[^"]*"|'[^']*'/g, '').matchAll(/\.(-?[A-Za-z_][\w-]*)/g)) if (!out.has(c[1])) out.set(c[1], line);
  }
  return out;
}
const styleBlocks = (src) => [...src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');

const everywhere = new Set();
for (const c of selectorClasses(read(path.join(SRC, 'styles', 'global.css'))).keys()) everywhere.add(c);
for (const f of shared) for (const c of selectorClasses(styleBlocks(read(f))).keys()) everywhere.add(c);

const problems = [];
const stylesDir = path.join(SRC, 'styles');
const sections = fs.readdirSync(stylesDir).filter((f) => f.endsWith('.css') && f !== 'global.css');
for (const s of sections) {
  for (const [cls, line] of selectorClasses(read(path.join(stylesDir, s)))) {
    if (sharedClasses.has(cls) && !everywhere.has(cls) && !SECTION_ONLY[cls]) {
      problems.push(`src/styles/${s}:${line} styles .${cls}, which ${path.relative(ROOT, sharedClasses.get(cls))} shows on every page, and nothing outside ${s} styles it`);
    }
  }
}

for (const cls of Object.keys(SECTION_ONLY)) if (!sharedClasses.has(cls)) problems.push(`SECTION_ONLY lists .${cls}, which no shared component uses any more`);

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`${problems.length} shared classes are styled only by a section stylesheet`);
  process.exit(1);
}
console.log(`ok: ${sharedClasses.size} classes from ${shared.size} shared components; none is styled only by ${sections.join(', ')}`);
