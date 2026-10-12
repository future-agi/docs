/**
 * String renderers for the hot parts of a reference page: printed types and
 * signatures with linked spans, doc bodies. They return HTML strings (escaped
 * here) so a 20k-page build does not pay a component-instance cost per token.
 */
import { hrefOf } from './model.mjs';

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const KEYWORDS = new Set(('function class interface type enum const let var async await extends implements new readonly keyof typeof infer is as in of void '
  + 'null undefined true false export default import from return def self cls None True False lambda static abstract public protected private declare namespace '
  + 'string number boolean any unknown never object symbol bigint').split(' '));
const TOKEN = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b\d[\d_.]*\b)|([A-Za-z_$][\w$]*)|(=>|->|\.\.\.|[{}()[\]<>,:;|&?=*+\-./])|(\s+)|(.)/g;

/** Light syntax classes for a printed signature fragment; no grammar, so it never fails. */
export function highlight(text) {
  let out = '';
  TOKEN.lastIndex = 0;
  let m;
  while ((m = TOKEN.exec(text))) {
    if (m[1]) out += `<span class="t-str">${esc(m[1])}</span>`;
    else if (m[2]) out += `<span class="t-num">${esc(m[2])}</span>`;
    else if (m[3]) out += KEYWORDS.has(m[3]) ? `<span class="t-kw">${esc(m[3])}</span>` : esc(m[3]);
    else if (m[4]) out += `<span class="t-pun">${esc(m[4])}</span>`;
    else out += esc(m[0]);
  }
  return out;
}

/** Link target for a TypeText ref, or null when the target is not a page of this reference. */
function refHref(ref, model) {
  if (ref.target) {
    return hrefOf(model, ref.target);
  }
  if (ref.external?.href && /^(https?:)?\/\//.test(ref.external.href)) return ref.external.href;
  return null;
}

/** TypeText -> HTML: text with the [start,end) spans linked. */
export function typeHtml(tt, model) {
  if (!tt) return '';
  const text = tt.text ?? '';
  const refs = [...(tt.refs || [])].filter((r) => r.start >= 0 && r.end > r.start && r.end <= text.length).sort((a, b) => a.start - b.start);
  let out = '';
  let pos = 0;
  for (const r of refs) {
    if (r.start < pos) continue;
    out += highlight(text.slice(pos, r.start));
    const label = text.slice(r.start, r.end);
    const href = refHref(r, model);
    if (href && r.target) out += `<a class="t-ref" href="${esc(href)}">${esc(label)}</a>`;
    else if (href) out += `<a class="t-ref t-ext" href="${esc(href)}" rel="noopener">${esc(label)}</a>`;
    else out += `<span class="t-id">${esc(label)}</span>`;
    pos = r.end;
  }
  return out + highlight(text.slice(pos));
}

/**
 * Break a printed signature into one parameter per line when it is longer than
 * `width`. Edits the text and shifts the ref offsets; returns a new TypeText.
 */
export function formatSignature(tt, width = 80) {
  const text = tt?.text ?? '';
  if (!tt || text.length <= width || text.includes('\n')) return tt;
  // First top-level '(' (outside <...>), its matching ')' and the commas between at depth 1.
  let angle = 0, open = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') { i = skipString(text, i); continue; }
    if (c === '<') angle++;
    else if (c === '>' && text[i - 1] !== '=' && text[i - 1] !== '-') angle = Math.max(0, angle - 1);
    else if (c === '(' && angle === 0) { open = i; break; }
  }
  if (open < 0) return tt;
  const commas = [];
  let depth = 0, close = -1;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') { i = skipString(text, i); continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { depth--; if (depth === 0) { close = i; break; } }
    else if (c === '<') depth++;
    else if (c === '>' && text[i - 1] !== '=' && text[i - 1] !== '-') depth--;
    else if (c === ',' && depth === 1) commas.push(i);
  }
  if (close < 0 || close === open + 1) return tt;
  // edits: [pos, deleteCount, insert]
  const edits = [[open + 1, 0, '\n  ']];
  for (const p of commas) {
    let del = 0;
    while (text[p + 1 + del] === ' ') del++;
    edits.push([p + 1, del, '\n  ']);
  }
  edits.push([close, 0, '\n']);
  let out = '';
  let last = 0;
  const shifts = []; // [pos, delta]
  for (const [pos, del, ins] of edits) {
    out += text.slice(last, pos) + ins;
    last = pos + del;
    shifts.push([pos, ins.length - del]);
  }
  out += text.slice(last);
  const shift = (p) => { let d = 0; for (const [pos, delta] of shifts) { if (pos <= p) d += delta; else break; } return d; };
  const refs = (tt.refs || []).map((r) => ({ ...r, start: r.start + shift(r.start), end: r.end + shift(r.end - 1) }));
  return { text: out, refs };
}
function skipString(text, i) {
  const q = text[i];
  for (let j = i + 1; j < text.length; j++) { if (text[j] === '\\') j++; else if (text[j] === q) return j; }
  return text.length;
}

export const signatureHtml = (sig, model) => typeHtml(formatSignature(sig.text), model);

/** Minimal, safe Markdown -> HTML used only when the ingest has not filled Doc.html. */
export function markdownFallback(md) {
  const blocks = String(md || '').replace(/\r\n/g, '\n').split(/\n{2,}/);
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]*)\)/g, '<a href="$2">$1</a>');
  const out = [];
  let fence = null;
  for (const b of blocks) {
    if (fence) { fence.push(b); if (b.includes('```')) { out.push(codeBlock(fence.join('\n\n'))); fence = null; } continue; }
    if (b.trimStart().startsWith('```')) {
      if ((b.match(/```/g) || []).length >= 2) out.push(codeBlock(b)); else fence = [b];
    } else if (/^\s*[-*] /.test(b)) {
      out.push('<ul>' + b.split('\n').map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('') + '</ul>');
    } else out.push(`<p>${inline(b.replace(/\n/g, ' '))}</p>`);
  }
  if (fence) out.push(codeBlock(fence.join('\n\n')));
  return out.join('\n');
}
function codeBlock(b) {
  const m = b.match(/^\s*```(\w*)\n?([\s\S]*?)\n?```\s*$/);
  const [lang, code] = m ? [m[1], m[2]] : ['', b];
  return `<pre><code${lang ? ` class="language-${esc(lang)}"` : ''}>${esc(code)}</code></pre>`;
}

export const docHtml = (doc) => (doc ? doc.html ?? (doc.markdown ? markdownFallback(doc.markdown) : '') : '');

/**
 * Whether a signature's parameter table shows anything its code block does not:
 * a description, an inline options object's properties, or a default missing
 * from the signature text. Without one of those the table only repeats names,
 * types and defaults, so it is left out (OmegaClient: 116 such tables, 277 kB
 * of a 540 kB article; 0 of its 856 parameters has a description).
 */
export const paramTableAdds = (sig, params) => {
  const text = sig?.text?.text || '';
  return (params || []).some((p) => docHtml(p.doc).trim() !== '' || p.properties?.length > 0 || (p.default !== undefined && p.default !== null && !text.includes(String(p.default))));
};

/** Anchor id for a member: '#name' or '#static-name', taken from the model when present. */
export const anchorOf = (member) => member.anchor || (member.static ? `static-${member.name}` : member.name);

export const kindClass = (k) => `kind-${String(k).replace(/[^a-z-]/g, '')}`;
export const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const shortCommit = (c) => (c || '').slice(0, 7);
