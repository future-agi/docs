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
const unescape = (html) => html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x26;|&amp;/g, '&').replace(/&#x27;|&#39;/g, "'");

export const highlight = (code, language) => codeToHtml(code, { lang: lang(language), theme: THEME });

/** Markdown -> HTML. Raw HTML in the source is dropped; fenced code is highlighted. */
export async function renderMarkdown(markdown) {
  const html = String(await unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeStringify).process(markdown));
  const blocks = [...html.matchAll(/<pre><code(?: class="language-([\w-]+)")?>([\s\S]*?)<\/code><\/pre>/g)];
  let out = html;
  for (const block of blocks) out = out.replace(block[0], await highlight(unescape(block[2]).replace(/\n$/, ''), block[1] ?? 'text'));
  return out
    .replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" rel="noopener noreferrer"')
    .replace(/<h1>[\s\S]*?<\/h1>\n?/, '');
}
