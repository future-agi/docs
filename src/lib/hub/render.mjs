/** Build-time rendering for hub pages: README markdown and highlighted files. */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { codeToHtml } from 'shiki';

const THEME = 'github-dark-default';
const LANGS = new Set(['ts', 'tsx', 'js', 'mjs', 'json', 'bash', 'sh', 'html', 'css', 'md', 'yaml', 'yml', 'text']);
const alias = { mts: 'ts', shell: 'bash', zsh: 'bash', txt: 'text', ts: 'ts' };
const lang = (name) => { const l = alias[name] ?? name; return LANGS.has(l) ? l : 'text'; };

export const highlight = (code, language) => codeToHtml(code, { lang: lang(language), theme: THEME });

/** A URL is safe when it has no scheme (relative, #anchor) or an allowed one. Anything else is dropped. */
export function safeUrl(value, schemes = ['http', 'https', 'mailto']) {
  const url = String(value ?? '').replace(/[\p{Cc}\p{Cf}\s]/gu, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url);
  return !scheme || schemes.includes(scheme[1].toLowerCase());
}

const textOf = (node) => (node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join(''));

/** Walks the hast: drops unsafe href/src, marks external links, drops the first h1, highlights fenced code. */
function rehypeHub() {
  return async (tree) => {
    const blocks = [];
    let droppedH1 = false;
    const walk = (node, parent) => {
      if (node.type === 'element') {
        const props = node.properties ?? (node.properties = {});
        if (node.tagName === 'a') {
          if (props.href !== undefined && !safeUrl(props.href)) delete props.href;
          else if (/^https?:/i.test(String(props.href ?? ''))) props.rel = 'noopener noreferrer';
        }
        if (node.tagName === 'img' && props.src !== undefined && !safeUrl(props.src, ['http', 'https'])) delete props.src;
        if (node.tagName === 'h1' && !droppedH1 && parent) { droppedH1 = true; parent.children.splice(parent.children.indexOf(node), 1); return; }
        const code = node.tagName === 'pre' && node.children?.length === 1 && node.children[0].tagName === 'code' ? node.children[0] : null;
        if (code) {
          const cls = [].concat(code.properties?.className ?? []).find((c) => String(c).startsWith('language-'));
          blocks.push({ node, parent, code: textOf(code).replace(/\n$/, ''), language: cls ? String(cls).slice(9) : 'text' });
          return;
        }
      }
      for (const child of [...(node.children ?? [])]) walk(child, node);
    };
    walk(tree, null);
    for (const block of blocks) {
      const html = await highlight(block.code, block.language);
      block.parent.children[block.parent.children.indexOf(block.node)] = { type: 'raw', value: html };
    }
  };
}

/** Markdown -> HTML. Raw HTML in the source is dropped, unsafe URLs are removed, fenced code is highlighted. */
export async function renderMarkdown(markdown) {
  return String(await unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeHub).use(rehypeStringify, { allowDangerousHtml: true }).process(markdown));
}
