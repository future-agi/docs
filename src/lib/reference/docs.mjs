/**
 * The one Markdown pipeline of the reference (spec section 2.12). Every doc,
 * README and member doc goes through it once and the HTML is cached on a
 * WeakMap (never written back to the shards).
 *
 *   pre-pass  {@link X}, RST roles and literals, admonitions, Google-style
 *             sections, relative links: normalised to plain CommonMark
 *   micromark CommonMark + GFM; raw HTML is escaped, javascript: links dropped
 *   post      headings shifted to the page's level, tables wrapped, fenced
 *             code highlighted with the site's Shiki theme and given a copy button
 *
 * textOf() is the plain-text form used by cards, list rows, search, <meta>
 * and llms.txt, so raw markup never reaches a snippet.
 */
import { micromark } from 'micromark';
import { gfm, gfmHtml } from 'micromark-extension-gfm';
import { createHighlighterCoreSync } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import langTs from 'shiki/langs/typescript.mjs';
import langJs from 'shiki/langs/javascript.mjs';
import langTsx from 'shiki/langs/tsx.mjs';
import langPy from 'shiki/langs/python.mjs';
import langBash from 'shiki/langs/bash.mjs';
import langJson from 'shiki/langs/json.mjs';
import langYaml from 'shiki/langs/yaml.mjs';
import langToml from 'shiki/langs/toml.mjs';
import themeDark from 'shiki/themes/github-dark-default.mjs';
import themeLight from 'shiki/themes/github-light-default.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hrefOf } from './model.mjs';
import { isExcludedRoute } from '../excluded-routes.mjs';
import { unlinkHiddenMarkdown } from '../hidden-markdown.mjs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// ── Shiki: one synchronous highlighter for the whole build ──────────────────
let shiki = null;
const LANG = { ts: 'typescript', typescript: 'typescript', mts: 'typescript', js: 'javascript', javascript: 'javascript', mjs: 'javascript', jsx: 'tsx', tsx: 'tsx',
  py: 'python', python: 'python', python3: 'python', pycon: 'python', bash: 'bash', sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', shellscript: 'bash',
  json: 'json', jsonc: 'json', json5: 'json', yaml: 'yaml', yml: 'yaml', toml: 'toml' };
function highlighter() {
  if (!shiki) {
    shiki = createHighlighterCoreSync({
      themes: [themeDark, themeLight],
      langs: [langTs, langJs, langTsx, langPy, langBash, langJson, langYaml, langToml],
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    });
  }
  return shiki;
}
/** A code card: highlighted when the language is known, escaped text otherwise. */
export function codeCard(code, lang = '', title = '') {
  const id = LANG[String(lang).toLowerCase()];
  let pre;
  if (id) {
    try {
      // Both themes as CSS variables (--shiki-light / --shiki-dark): code cards follow the site theme
      // (spec 4.6 as amended by plan D3), reference.css picks one.
      pre = highlighter().codeToHtml(code, { lang: id, themes: { light: 'github-light-default', dark: 'github-dark-default' }, defaultColor: false })
        .replace(/^<pre class="shiki[^"]*"[^>]*>/, '<pre class="shiki" tabindex="0">');
    } catch { pre = null; }
  }
  if (!pre) pre = `<pre tabindex="0"><code>${esc(code)}</code></pre>`;
  const bar = title ? `<div class="ref-code-title">${esc(title)}</div>` : '';
  return `<div class="ref-code${title ? ' has-title' : ''}" data-lang="${esc(id || lang || 'text')}">${bar}${pre}<button type="button" class="ref-copy" data-copy aria-label="Copy code">Copy</button></div>`;
}

// ── Link resolution ─────────────────────────────────────────────────────────
const nameIndex = new WeakMap(); // model -> Map(pkgId -> Map(name -> id))
function lookupName(model, pkgId, name) {
  if (!model || !pkgId) return null;
  let byPkg = nameIndex.get(model);
  if (!byPkg) nameIndex.set(model, (byPkg = new Map()));
  let names = byPkg.get(pkgId);
  if (!names) {
    names = new Map();
    for (const id of model.packages.get(pkgId)?.symbolIds || []) {
      const s = model.symbols.get(id);
      if (!names.has(s.name)) names.set(s.name, id);
    }
    byPkg.set(pkgId, names);
  }
  return names.get(name) || null;
}
/** The id of the symbol named `name` in package `pkgId` (the first one in shard order), or null. */
export const symbolIdByName = (model, pkgId, name) => lookupName(model, pkgId, name);
/** Href for a symbolic reference ('Foo', 'Foo.bar', 'a.b.Foo#bar'), or null. */
export function resolveRef(ref, ctx = {}) {
  const { model, pkgId, links } = ctx;
  const expr = String(ref).trim().replace(/\(\)$/, '');
  const link = (links || []).find((l) => l.text === expr || l.text === ref);
  if (link?.target && model) {
    // A '#member' target links to the member only when the page renders it (no private or missing members).
    const [base, anchor] = link.target.split('#');
    const owner = model.symbols.get(base);
    const shown = anchor && owner?.members?.some((x) => (x.anchor || x.name) === anchor && !x.inheritedFrom && x.visibility !== 'private' && !/^_[^_]/.test(x.name));
    const h = hrefOf(model, shown ? link.target : base);
    if (h) return h;
  }
  if (link?.href && /^https?:\/\//.test(link.href)) return link.href;
  if (/^https?:\/\//.test(expr)) return expr;
  const parts = expr.split(/[.#]/).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const id = lookupName(model, pkgId, parts[i]);
    if (!id) continue;
    const member = parts[i + 1];
    const s = model.symbols.get(id);
    const m = member && s.members?.find((x) => x.name === member);
    return hrefOf(model, m ? `${id}#${m.anchor || m.name}` : id);
  }
  return null;
}
const mdLink = (label, href) => (href ? `[\`${label.replace(/`/g, '')}\`](${href})` : `\`${label.replace(/`/g, '')}\``);

// ── Pre-pass ────────────────────────────────────────────────────────────────
const ROLE = /:(?:py:)?(?:meth|class|func|attr|mod|exc|data|obj|const|ref):`(~?)([^`<]+?)(?:\s*<([^>]+)>)?`/g;
// The same role with its backticks already stripped by an extractor (':func:run_bench').
const ROLE_BARE = /:(?:py:)?(?:meth|class|func|attr|mod|exc|data|obj|const|ref):(~?)([A-Za-z_][\w.]*)/g;
const LINK_TAG = /\{@(link|linkcode|linkplain)\s+([^}|\s]+)(?:\s*\|\s*([^}]+)|\s+([^}]+))?\}/g;
const ADMONITION = /^(?:!!!|\?\?\?\+?)\s*(\w+)(?:\s+"([^"]*)")?\s*$/;
const RST_ADMONITION = /^\.\.\s+(note|tip|hint|important|warning|caution|danger|attention|error|seealso|deprecated|versionadded|versionchanged)::\s*(.*)$/i;
const TONE = { tip: 'tip', hint: 'tip', success: 'tip', warning: 'warning', caution: 'warning', attention: 'warning', deprecated: 'warning', danger: 'danger', error: 'danger', bug: 'danger', failure: 'danger' };
const GOOGLE = /^(Args|Arguments|Parameters|Params|Keyword Args|Keyword Arguments|Kwargs|Returns|Return|Yields|Raises|Throws|Attributes|Example|Examples|Note|Notes|Warning|Warnings|See Also|Todo|Usage):\s*$/;
const LISTY = new Set(['Args', 'Arguments', 'Parameters', 'Params', 'Keyword Args', 'Keyword Arguments', 'Kwargs', 'Raises', 'Throws', 'Attributes']);

/**
 * Text clean-up that runs before everything else, outside fenced code (plan SP1-20, SP2-2, SP2-4, SP2-5):
 *   - a sentence "Tested in `examples/...`" (a repository path) is dropped: the Learn block shows "Tested in CI";
 *   - an RST literal-block marker ("Usage::") becomes a colon;
 *   - a word split by a line wrap at its hyphen ("short-\nlived") is joined again;
 *   - a {@link} that spans two comment lines loses the comment's " * ".
 */
/**
 * A quoted example section ('> **example**' then '> ```python …'), as some Python docstring renderers write
 * Google-style 'Example:': unquoted under `heading`, so it reads as an Example section, not a lowercase label.
 */
export function unquoteExamples(md, heading = '**Example**') {
  if (!md || !/^>\s*\*\*(?:examples?|usage)\*\*\s*$/im.test(md)) return md;
  const lines = String(md).split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^>\s*\*\*(examples?|usage)\*\*\s*$/i);
    if (!m) { out.push(lines[i]); continue; }
    out.push(heading.replace('Example', m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase()), '');
    while (i + 1 < lines.length && /^>/.test(lines[i + 1])) out.push(lines[++i].replace(/^>\s?/, ''));
  }
  return out.join('\n');
}
export function cleanDoc(md) {
  if (!md) return md;
  return outsideCode(String(md), (t) => t
    .replace(/\{@(link|linkcode|linkplain)\b[^}]*\}/g, (m) => m.replace(/\s*\n\s*\*?\s*/g, ' '))
    .replace(/(^|[.!?]\s+)Tested in `?(?:examples|packages)\/[^\n]*?(?:[.!?](?=\s|$)|$)/gm, '$1')
    .replace(/([A-Za-z])-\n[ \t]*(?:\*[ \t]+)?([a-z])/g, '$1-$2')
    .replace(/(\w)::[ \t]*$/gm, '$1:'));
}

/** Symbolic references: {@link}, RST roles. Unambiguous, so they run before code spans are split off. */
function refPass(text, ctx) {
  return text
    .replace(LINK_TAG, (_, tag, target, label1, label2) => {
      const label = (label1 || label2 || target).trim();
      const href = resolveRef(target, ctx);
      return tag === 'linkplain' && href ? `[${label}](${href})` : mdLink(label, href);
    })
    .replace(ROLE, (_, tilde, target, explicit) => {
      const t = (explicit || target).trim().replace(/^~/, '');
      const label = explicit ? target.trim() : tilde ? t.split('.').pop() : t;
      return mdLink(label, resolveRef(t, ctx));
    })
    .replace(ROLE_BARE, (_, tilde, target) => mdLink(tilde ? target.split('.').pop() : target, resolveRef(target, ctx)));
}
/** Text outside code spans: relative links (private repos: the label alone). */
function textPass(text) {
  return text.replace(/\[([^\]]+)\]\((?!https?:|\/|#|mailto:)([^)\s]+)\)/g, (_, label) => label);
}
const inlinePass = (text, ctx) => textPass(refPass(text, ctx));
/** Run `fn` on every stretch outside fenced code (inline code spans are protected by `fn`). */
function outsideCode(md, fn) {
  const out = [];
  const lines = md.split('\n');
  let fence = null;
  let buf = [];
  const flush = () => { if (buf.length) { out.push(fn(buf.join('\n'))); buf = []; } };
  for (const l of lines) {
    const f = l.match(/^\s*(```+|~~~+)/);
    if (fence) { out.push(l); if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null; continue; }
    if (f) { flush(); fence = f[1]; out.push(l); continue; }
    buf.push(l);
  }
  flush();
  return out.join('\n');
}
const indentOf = (l) => l.match(/^\s*/)[0].length;
function dedent(lines) {
  const ind = Math.min(...lines.filter((l) => l.trim()).map(indentOf), 99);
  return lines.map((l) => l.slice(Math.min(ind, indentOf(l))));
}
/**
 * Block pass: admonitions become placeholders rendered separately; Google
 * sections become headings with lists; `.. code-block::` becomes a fence.
 * Returns { md, asides: [{tone, title, md}] }.
 */
function blockPass(md) {
  const lines = md.split('\n');
  const out = [];
  const asides = [];
  let i = 0;
  let fence = null;
  const block = (from) => { // the indented block after line `from`
    let j = from;
    const body = [];
    while (j < lines.length && (lines[j].trim() === '' || indentOf(lines[j]) > indentOf(lines[from - 1]))) { body.push(lines[j]); j++; }
    while (body.length && !body[body.length - 1].trim()) { body.pop(); j--; }
    return { body: dedent(body), end: j };
  };
  while (i < lines.length) {
    const l = lines[i];
    const f = l.match(/^\s*(```+|~~~+)/);
    if (fence) { out.push(l); if (f && f[1][0] === fence[0]) fence = null; i++; continue; }
    if (f) { fence = f[1]; out.push(l); i++; continue; }
    let m;
    if ((m = l.trim().match(ADMONITION)) || (m = l.trim().match(RST_ADMONITION))) {
      const kind = m[1].toLowerCase();
      const { body, end } = block(i + 1);
      const inline = m[2] && RST_ADMONITION.test(l.trim()) ? [m[2]] : [];
      const title = ADMONITION.test(l.trim()) ? (m[2] ?? kind[0].toUpperCase() + kind.slice(1)) : kind[0].toUpperCase() + kind.slice(1);
      asides.push({ tone: TONE[kind] || 'note', title, md: [...inline, ...body].join('\n') });
      out.push('', `REFASIDE${asides.length - 1}`, '');
      i = end; continue;
    }
    if ((m = l.trim().match(/^\.\.\s+code(?:-block)?::\s*(\w*)/))) {
      const { body, end } = block(i + 1);
      out.push('```' + (m[1] || ''), ...body.filter((x, k) => k > 0 || x.trim()), '```');
      i = end; continue;
    }
    if ((m = l.match(GOOGLE)) && indentOf(l) === 0 && i + 1 < lines.length && indentOf(lines[i + 1]) > 0 && lines[i + 1].trim()) {
      const name = m[1];
      const { body, end } = block(i + 1);
      out.push('', `#### ${name}`, '');
      if (LISTY.has(name)) {
        for (const b of body) {
          const e = b.match(/^(\*{0,2}[\w.]+)\s*(?:\(([^)]*)\))?\s*:\s*(.*)$/);
          if (e && indentOf(b) === 0) out.push(`- \`${e[1]}\`${e[2] ? ` (${e[2]})` : ''}: ${e[3]}`);
          else if (b.trim()) out.push(`  ${b.trim()}`);
        }
        out.push('');
      } else out.push(...body, '');
      i = end; continue;
    }
    out.push(l);
    i++;
  }
  return { md: out.join('\n'), asides };
}

// ── Render ──────────────────────────────────────────────────────────────────
const mm = (md) => micromark(md, { extensions: [gfm()], htmlExtensions: [gfmHtml()] });
const DOCS_ORIGIN = 'https://docs.futureagi.com';
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
let oldDocsMap = null;
/**
 * Where a path of the previous docs site ('/future-agi/...') lands now: the site's redirect map
 * (src/lib/redirects.ts, read as text so this module stays plain JavaScript), or null.
 */
export function oldDocsTarget(p) {
  if (!oldDocsMap) {
    oldDocsMap = new Map();
    const candidates = [
      path.join(process.cwd(), 'src', 'lib', 'redirects.ts'),
      path.join(REPO_ROOT, 'src', 'lib', 'redirects.ts'),
    ];
    for (const candidate of candidates) {
      try {
        const text = fs.readFileSync(candidate, 'utf8');
        for (const m of text.matchAll(/^\s*'(\/future-agi\/[^']+)':\s*'([^']+)'/gm)) oldDocsMap.set(m[1], m[2]);
        if (oldDocsMap.size) break;
      } catch { /* try the next source-root candidate */ }
    }
  }
  return oldDocsMap.get(String(p).replace(/\/+$/, '')) || null;
}
/**
 * A docstring link to the previous docs site's paths (docs.futureagi.com/future-agi/...) goes to the page its
 * redirect reaches, without the anchor: that page's headings did not move with it. A link that shows its URL
 * shows the new one (recheck r2: the text kept '#evaluate-using-sdk' after the href dropped it).
 */
function oldDocsLink(_, oldPath, anchor, label) {
  const target = oldDocsTarget(oldPath) || oldPath;
  const href = `${DOCS_ORIGIN}${target}`;
  const shown = unesc(label).trim();
  const text = shown === `${DOCS_ORIGIN}${oldPath}${anchor || ''}` || shown === `${DOCS_ORIGIN}${oldPath}` ? esc(href) : label;
  return `<a href="${esc(href)}">${text}</a>`;
}
function post(html, base) {
  const levels = [...html.matchAll(/<h([1-6])>/g)].map((m) => Number(m[1]));
  const top = levels.length ? Math.min(...levels) : base;
  return html
    .replace(/<(\/?)h([1-6])>/g, (_, close, n) => `<${close}h${Math.min(6, base + Number(n) - top)}>`)
    .replace(/<table>/g, '<div class="ref-table-wrap"><table class="ref-table ref-table--doc">').replace(/<\/table>/g, '</table></div>')
    // Short inline code with a space or a '-' stays on one line ('omega help --all' broke after its first '-'); a
    // fenced block always ends in a newline, so this never matches one.
    .replace(/<code>([^<\n]{1,64})<\/code>/g, (m, t) => (unesc(t).length <= 24 && /[\s-]/.test(t) ? `<code class="ref-nw">${t}</code>` : m))
    .replace(/<pre><code(?: class="language-([^"]+)")?>([\s\S]*?)<\/code><\/pre>/g, (_, lang, code) => codeCard(unesc(code).replace(/\n$/, ''), lang || ''))
    .replace(/<a href="https:\/\/docs\.futureagi\.com(\/future-agi\/[^"#]+)(#[^"]*)?">([\s\S]*?)<\/a>/g, oldDocsLink)
    .replace(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (all, href, label) => isExcludedRoute(unesc(href)) ? label : all)
    .replace(/<a href="(https?:\/\/[^"]+)">/g, '<a href="$1" rel="noopener">');
}
function renderMd(md, ctx, base) {
  const { md: body, asides } = blockPass(outsideCode(cleanDoc(unquoteExamples(md.replace(/\r\n/g, '\n'))), (t) => inlinePass(t, ctx)));
  let html = post(mm(body), base);
  html = html.replace(/<p>REFASIDE(\d+)<\/p>/g, (_, n) => {
    const a = asides[Number(n)];
    return `<aside class="ref-callout" data-tone="${a.tone}"><p class="ref-callout-title">${esc(a.title)}</p>${renderMd(a.md, ctx, base)}</aside>`;
  });
  return html;
}

const cache = new WeakMap();
/** Full HTML of a doc body (or a Markdown string). `level` is the heading level of the doc's top headings. */
export function mdHtml(markdown, ctx = {}, level = 4) {
  if (!markdown || !String(markdown).trim()) return '';
  return renderMd(String(markdown), ctx, level);
}
export function docHtml(doc, ctx = {}, level = 4) {
  if (!doc) return '';
  if (typeof doc === 'string') return mdHtml(doc, ctx, level);
  let byLevel = cache.get(doc);
  if (!byLevel) cache.set(doc, (byLevel = new Map()));
  if (!byLevel.has(level)) byLevel.set(level, mdHtml(doc.markdown || doc.summary || '', { ...ctx, links: doc.links }, level));
  return byLevel.get(level);
}
/**
 * Gives each heading of a README's HTML the id GitHub gives it ('## Local Studio' -> id="local-studio",
 * a repeat gets -1, -2), so a README's own '#local-studio' link lands on the site as it does on GitHub.
 * Only README pages call it: symbol docs share a page, and their headings would collide.
 */
export function withHeadingIds(html, aliases = {}) {
  const seen = new Map();
  const rendered = String(html || '').replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (_, n, inner) => {
    const text = unesc(inner.replace(/<[^>]+>/g, '')).trim().toLowerCase();
    const base = text.replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const id = count ? `${base}-${count}` : base;
    return id ? `<h${n} id="${esc(id)}">${inner}</h${n}>` : `<h${n}>${inner}</h${n}>`;
  });
  const reserved = new Set([...rendered.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const byTarget = new Map();
  for (const [from, to] of Object.entries(aliases)) {
    if (!/^[\p{L}\p{N}_-]+$/u.test(from) || reserved.has(from) || !reserved.has(to)) continue;
    reserved.add(from);
    byTarget.set(to, (byTarget.get(to) || '') + `<span id="${esc(from)}" aria-hidden="true"></span>`);
  }
  return rendered.replace(/<h[1-6] id="([^"]+)"/g, (heading, id) => (byTarget.get(id) || '') + heading);
}
/** Inline HTML of a one-line text (a summary): code and links, no blocks. */
export function inlineHtml(text, ctx = {}) {
  if (!text) return '';
  const html = mm(outsideCode(String(text).replace(/\s*\n\s*/g, ' '), (t) => inlinePass(t, ctx)).replace(/^(#+|[-*+]|\d+[.)])\s+/, ''));
  return html.replace(/^<p>|<\/p>\s*$/g, '').replace(/<\/?(p|h\d|ul|ol|li|pre|blockquote)>/g, ' ').trim();
}

/** Plain text: Markdown stripped, link labels kept, code ticks removed, whitespace collapsed. */
export function textOf(s) {
  if (!s) return '';
  return cleanDoc(String(s))
    .replace(LINK_TAG, (_, __, target, a, b) => (a || b || target).trim())
    .replace(ROLE, (_, tilde, target, explicit) => (explicit ? target.trim() : tilde ? target.trim().split('.').pop() : target.trim()))
    .replace(ROLE_BARE, (_, tilde, target) => (tilde ? target.split('.').pop() : target))
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`+([^`]*)`+/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/^\s{0,3}(#{1,6}|>|!!!\s*\w+)\s*/gm, '')
    // Only HTML tags go: a placeholder such as <url>, <kit-module>, <value> or <T> is text (plan SP1-1).
    .replace(/<\/?(?:br|code|a|span|p|em|strong|sup|sub|div|b|i|u|ul|ol|li|pre|kbd|small|img|hr|table|thead|tbody|tr|td|th)\b[^>]*>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const firstPara = (md) => String(md || '').trim().split(/\n\s*\n/)[0] || '';
// A sentence never ends at an abbreviation: 'a vendor:model string (e.g. openai:gpt-4o).' is one.
const ABBR = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|approx|incl|esp|viz)\.$/i;
const firstSentence = (t) => {
  const re = /[.!?](?=\s|$)/g;
  for (let m; (m = re.exec(t));) { const head = t.slice(0, m.index + 1); if (!ABBR.test(head)) return head; }
  return t;
};
/**
 * The lede of a symbol, as Markdown: the doc summary, unless the extractor's
 * summary runs past the first paragraph (griffe joins lines), then the first
 * sentence of the first paragraph.
 */
export function ledeOf(doc) {
  if (!doc) return '';
  const para = firstPara(doc.markdown);
  const sum = doc.summary || firstSentence(para.replace(/\s+/g, ' '));
  if (para && doc.summary) {
    const tp = textOf(para);
    const ts = textOf(doc.summary);
    // The summary ran past its paragraph. A paragraph that introduces a list ('Whether a connector ships in a
    // package:') is a sentence as a lede: it ends with a period, and the list stays in the description (recheck r2).
    if (ts.length > tp.length && ts.startsWith(tp)) return para.replace(/\s+/g, ' ').replace(/\s*:$/, '.');
  }
  // The extractor cut its summary at an abbreviation ('(e.g.'): take the whole first sentence.
  if (para && ABBR.test(textOf(sum))) return firstSentence(para.replace(/\s+/g, ' '));
  return listCut(sum.length > 400 ? firstSentence(sum) : sum, doc);
}
/** A summary cut at the start of a numbered list the doc goes on with ('Build a brief by: 1.') keeps the clause before it. */
function listCut(t, doc) {
  if (!/:\s*1\.$/.test(t) || textOf(doc?.markdown).length <= textOf(t).length + 3) return t;
  return `${t.replace(/:\s*1\.$/, '').replace(/[\s,;]+(?:by|as follows|in|with|to)?$/i, '').replace(/[\s,;]+$/, '')}.`;
}
/**
 * The lede of a CLI command (spec 2.7), as Markdown: the sentence after the dash of its help title
 * ('omega run — Run an agent spec once.'), else its doc summary. A stray help line is no lede: one that
 * ends in ':' ('Options:'), starts with '--', or is an 'Example' line (plan SP0-12).
 */
export function cliLede(sym) {
  const c = sym?.cli || {};
  const first = (c.helpText || '').split('\n')[0] || '';
  const dash = first.match(/^\S.*?\s[—–-]{1,2}\s(.+)$/);
  const raw = String(dash ? dash[1] : sym?.doc?.summary || '').trim();
  const t = textOf(raw);
  if (!t || /:$/.test(t) || /^--/.test(t) || /^Examples?\b/i.test(t)) return '';
  const out = raw.charAt(0).toUpperCase() + raw.slice(1);
  // A lede is a sentence: 'Browse and install hub entries' gets its period.
  return /[\p{L}\p{N}`'")\]]$/u.test(out) ? `${out}.` : out;
}

/**
 * A card or row summary as plain text: the doc summary; the first paragraph when the extractor's summary
 * runs past it ('Client for API key operations This client can be used in two ways: 1.'); the whole first
 * sentence when the summary stops at an abbreviation. A summary cut at the start of a list ('… as
 * follows: 1.') ends at the colon's clause instead.
 */
export function summaryText(doc) {
  const s = doc?.summary || '';
  const ts = textOf(s);
  const tp = textOf(firstPara(doc?.markdown));
  let t = ABBR.test(ts) || (tp && ts.length > tp.length && ts.startsWith(tp)) ? textOf(ledeOf(doc)) : ts;
  return listCut(t, doc);
}
// A paragraph that opens with a pronoun ('It returns the definition unchanged.') needs the sentence it refers to.
const PRONOUN = /^(It|Its|This|These|They|Their)\b/;
const BLOCK_START = /^\s*(```|~~~|[-*+] |\d+\. |#|\||>)/;
/**
 * The description Markdown, without the sentences that repeat the lede, in two parts. `intro` is a first
 * paragraph that opens with a pronoun ("It ...", "This ..."), in the lede's paragraph or the next one: it
 * needs the lede it refers to, so the page prints it right under the lede, and the Description below starts
 * with `body`, the rest. Neither repeats the lede (plan SP1-3, recheck R1-3; recheck r2 found 421
 * descriptions that opened with the lede again). An intro that ends with a colon keeps the list, table or
 * code block it introduces ('This processor:' and its list); an example section never moves up.
 */
export function ledeAndBody(markdown, lede) {
  const md = String(markdown || '').trim();
  if (!md || !lede) return { intro: '', body: md };
  const paras = withoutLede(md, lede).split(/\n\s*\n/);
  // A paragraph that says the lede again (an OpenAPI description that repeats its summary) goes too.
  const same = textOf(lede).replace(/[.!?:]$/, '');
  while (paras.length && textOf(paras[0]).replace(/[.!?:]$/, '') === same) paras.shift();
  const rest = paras.join('\n\n').trim();
  if (!rest || BLOCK_START.test(paras[0]) || !PRONOUN.test(textOf(paras[0]))) return { intro: '', body: rest };
  const n = /:\s*$/.test(paras[0]) && /^\s*(```|~~~|[-*+] |\d+\. |\|)/.test(paras[1] || '') ? 2 : 1;
  return { intro: [paras[0].trim().replace(/\s*\n\s*/g, ' '), ...paras.slice(1, n)].join('\n\n'), body: paras.slice(n).join('\n\n').trim() };
}
/** The description Markdown without the lede and without the intro that goes under it (ledeAndBody). */
export const bodyWithoutLede = (markdown, lede) => ledeAndBody(markdown, lede).body;
function withoutLede(md, lede) {
  const target = textOf(lede).replace(/[.!?:]$/, '');
  const paras = md.split(/\n\s*\n/);
  const p0 = paras[0];
  if (/^\s*(```|~~~|[-*+] |\d+\. |#|\||>)/.test(p0)) return md;
  const sentences = p0.replace(/\s*\n\s*/g, ' ').split(/(?<=[.!?:])\s+/);
  let acc = '';
  for (let k = 0; k < sentences.length; k++) {
    acc = (acc ? acc + ' ' : '') + sentences[k];
    const t = textOf(acc).replace(/[.!?:]$/, '');
    if (t === target) return [sentences.slice(k + 1).join(' '), ...paras.slice(1)].filter((x) => x.trim()).join('\n\n');
    if (t.length > target.length) break;
  }
  return md;
}

const EXAMPLE_HEAD = /^(#{1,6})\s+(Examples?|Usage)\b.*$|^(Examples?|Usage):\s*$|^\*\*(Examples?|Usage):?\*\*:?\s*$/;
/**
 * Moves example sections out of a doc: '## Example', '#### Examples', 'Example:', '**Example**'.
 * Returns { markdown, examples: [{ title, lang, code }] }. Fences elsewhere stay.
 */
export function splitExamples(markdown) {
  const lines = unquoteExamples(String(markdown || ''), '#### Example').split('\n');
  const keep = [];
  const examples = [];
  let i = 0;
  while (i < lines.length) {
    const m = lines[i].match(EXAMPLE_HEAD);
    if (!m) { keep.push(lines[i]); i++; continue; }
    const depth = m[1] ? m[1].length : 0;
    const sectionTitle = (m[2] || m[3] || m[4]).replace(/s$/, '');
    let j = i + 1;
    const body = [];
    let inFence = false;
    for (; j < lines.length; j++) {
      const l = lines[j];
      if (/^\s*(```|~~~)/.test(l)) inFence = !inFence;
      if (!inFence) {
        const h = l.match(/^(#{1,6})\s/);
        if (h && (depth === 0 || h[1].length <= depth)) break;
        if (depth === 0 && /^\S/.test(l) && GOOGLE.test(l) && !EXAMPLE_HEAD.test(l)) break;
      }
      body.push(l);
    }
    const text = depth === 0 ? dedent(body) : body;
    let caption = '';
    let found = 0;
    for (let k = 0; k < text.length; k++) {
      const f = text[k].match(/^\s*(```+|~~~+)\s*([\w+-]*)/);
      if (!f) { if (text[k].trim()) caption = textOf(text[k]).replace(/:$/, ''); continue; }
      const code = [];
      let e = k + 1;
      for (; e < text.length && !text[e].trim().startsWith(f[1]); e++) code.push(text[e]);
      examples.push({ title: caption && caption.length <= 80 ? caption : sectionTitle, lang: f[2] || '', code: dedent(code).join('\n').replace(/\n+$/, '') });
      found++;
      caption = '';
      k = e;
    }
    if (!found) { keep.push(...lines.slice(i, j)); }
    i = j;
  }
  return { markdown: keep.join('\n').replace(/\n{3,}/g, '\n\n').trim(), examples };
}

/** Markdown for the .md twins: the pre-pass output with links made absolute. */
export function mdForTwin(markdown, ctx = {}, site = 'https://docs.futureagi.com') {
  if (!markdown) return '';
  const md = outsideCode(cleanDoc(String(markdown)), (t) => inlinePass(t, ctx))
    .replace(/\]\((\/reference\/[^)#\s]+)(#[^)\s]*)?\)/g, (_, p, a) => `](${site}${p}.md${a || ''})`)
    .replace(/\]\((\/docs\/[^)\s]*)\)/g, (_, p) => `](${site}${p})`);
  return unlinkHiddenMarkdown(md, '/reference');
}
