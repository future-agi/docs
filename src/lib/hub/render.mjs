/** Build-time rendering for hub pages: README markdown and highlighted files. */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { codeToHtml } from 'shiki';

const THEME = 'github-dark-default';
const LANGS = new Set(['ts', 'tsx', 'js', 'mjs', 'json', 'bash', 'sh', 'html', 'css', 'md', 'yaml', 'yml', 'text']);
// The registry's file languages (typescript, javascript, markdown, csv, cast, svg) and fenced-code names.
const alias = { mts: 'ts', typescript: 'ts', javascript: 'js', markdown: 'md', shell: 'bash', zsh: 'bash', txt: 'text', csv: 'text', cast: 'text', svg: 'text', ts: 'ts' };
const lang = (name) => { const l = alias[name] ?? name; return LANGS.has(l) ? l : 'text'; };

export const highlight = (code, language) => codeToHtml(code, { lang: lang(language), theme: THEME });

/** A URL is safe when it has no scheme (relative, #anchor) or an allowed one. Anything else is dropped. */
export function safeUrl(value, schemes = ['http', 'https', 'mailto']) {
  const url = String(value ?? '').replace(/[\p{Cc}\p{Cf}\s]/gu, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url);
  return !scheme || schemes.includes(scheme[1].toLowerCase());
}

const textOf = (node) => (node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join(''));

const isRemote = (src) => /^(?:https?:|\/\/)/i.test(src);

/** Resolve a README bundle path without allowing traversal, encoded separators or root paths. */
export function bundleLink(value, fileBase) {
  if (!fileBase || /[\p{Cc}\p{Cf}\\]/u.test(value)) return null;
  const [, path, suffix = ''] = /^([^?#]*)([?#].*)?$/.exec(value) ?? [];
  if (!path || path.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(path)) return null;
  const clean = path.replace(/^\.\//, '');
  try {
    const parts = clean.split('/').map(decodeURIComponent);
    if (parts.some((part) => !part || part === '..' || part === '.' || /[/\\\p{Cc}\p{Cf}]/u.test(part))) return null;
    return `${fileBase}/${parts.map(encodeURIComponent).join('/')}${suffix}`;
  } catch { return null; }
}

/**
 * An image becomes a link to it, never an <img> (SPEC §1.2: no third-party loads, no tracking pixels).
 * A remote image links to its URL; an image in the bundle links to the registry's copy when `fileBase`
 * is known; anything else, or an image already inside a link, is left as its alt text.
 */
function imageAsLink(props, insideLink, fileBase) {
  const src = String(props.src ?? '').trim();
  const alt = String(props.alt ?? '').trim();
  const label = { type: 'text', value: `Image: ${alt || src.split('/').pop() || 'untitled'}` };
  if (insideLink || !safeUrl(src, ['http', 'https']) || !src) return { type: 'text', value: alt ? `[${alt}]` : '' };
  if (isRemote(src)) return { type: 'element', tagName: 'a', properties: { href: src, rel: 'nofollow noopener noreferrer', className: ['hub-img-link'] }, children: [label] };
  const href = bundleLink(src, fileBase);
  if (!href) return { type: 'text', value: alt ? `[${alt}]` : '' };
  return { type: 'element', tagName: 'a', properties: { href, rel: 'nofollow noopener noreferrer', className: ['hub-img-link'] }, children: [label] };
}

/** Walks the hast: images become links, unsafe href is dropped, external links are marked, the first h1 goes, fenced code is highlighted. */
function rehypeHub({ fileBase = null } = {}) {
  return async (tree) => {
    const blocks = [];
    let droppedH1 = false;
    const walk = (node, parent, insideLink = false) => {
      if (node.type === 'element') {
        const props = node.properties ?? (node.properties = {});
        if (node.tagName === 'a') {
          const href = String(props.href ?? '');
          if (!safeUrl(href)) delete props.href;
          else if (isRemote(href)) props.rel = 'nofollow noopener noreferrer';
          else if (href && !href.startsWith('#') && !/^mailto:/i.test(href)) {
            const resolved = bundleLink(href, fileBase);
            if (resolved) { props.href = resolved; props.rel = 'nofollow noopener noreferrer'; }
            else delete props.href;
          }
        }
        if (node.tagName === 'img' && parent) { parent.children[parent.children.indexOf(node)] = imageAsLink(props, insideLink, fileBase); return; }
        if (node.tagName === 'h1' && !droppedH1 && parent) { droppedH1 = true; parent.children.splice(parent.children.indexOf(node), 1); return; }
        const code = node.tagName === 'pre' && node.children?.length === 1 && node.children[0].tagName === 'code' ? node.children[0] : null;
        if (code) {
          const cls = [].concat(code.properties?.className ?? []).find((c) => String(c).startsWith('language-'));
          blocks.push({ node, parent, code: textOf(code).replace(/\n$/, ''), language: cls ? String(cls).slice(9) : 'text' });
          return;
        }
      }
      for (const child of [...(node.children ?? [])]) walk(child, node, insideLink || (node.type === 'element' && node.tagName === 'a'));
    };
    walk(tree, null);
    for (const block of blocks) {
      const html = await highlight(block.code, block.language);
      block.parent.children[block.parent.children.indexOf(block.node)] = { type: 'raw', value: html };
    }
  };
}

/**
 * Markdown -> HTML. Raw HTML in the source is dropped, unsafe URLs are removed, images become links and
 * fenced code is highlighted. `fileBase` is the registry URL of the version's files, for relative images.
 */
export async function renderMarkdown(markdown, { fileBase = null } = {}) {
  return String(await unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeHub, { fileBase }).use(rehypeStringify, { allowDangerousHtml: true }).process(String(markdown ?? '')));
}
