/**
 * Markup an API page may use. MDX can put text on a page through channels that no sentence check
 * reads (page-sentences.mjs reads prose, component text, string props and the Try it descriptions);
 * each such channel is refused, or held to a form some check compares with the backend:
 *
 *   an expression prop             prop={...} only for the data props DATA_PROPS (request and response
 *                                  examples, the Try it parameters, status codes, layout numbers), whose
 *                                  values the contract check compares or which print no text; a
 *                                  title={"..."} or tip={"..."} would print text nothing reads
 *   an MDX expression in text      {...} outside code: none (an expression prints what it evaluates to)
 *   an import or export            none outside code (an exported string shown through {name} is text)
 *   a Try it parameter             only the keys TRYIT_KEYS, the ones ApiExplorer.astro renders as a
 *                                  name, a type, a Required mark and a description; "enum" would print
 *                                  a value dropdown, and a value list comes only from the generator;
 *                                  its type is type words (shown-text.mjs TYPE)
 *   a field's one-line text        no space before the closing tag, and a full stop at the end
 *   the frontmatter                parses as the build parses it (js-yaml), to the same title and
 *                                  description the truth gate reads (page-frontmatter.mjs)
 *   a ```json block                parses as JSON (no comments), and stands either inside the field it
 *                                  shows (a ParamField or ResponseField) or under a 2xx heading at the
 *                                  left margin, where page-contract.mjs compares its keys with the
 *                                  backend's response; anywhere else nothing compares it
 *
 * The landing page (src/pages/docs/api/index.mdx) keeps its error envelope block; checkLandingSource
 * in api-contract-check.mjs reads it.
 *
 * Launch review (DOCS-API-SWEEP fix-round-1 verify, 2026-10-23, finding 2): plants with a Try it
 * "enum", <Card title={"..."}>, <Note title={"..."}>, <Tooltip tip={"..."}>, an exported string shown
 * through {tipText}, a // comment in a json block and a json block of invented keys with no heading
 * all passed.
 */
import { evaluateLiteral } from './page-contract.mjs';
import { balancedEnd } from './page-text.mjs';
import { TYPE } from './shown-text.mjs';
import { frontmatterProblems } from './page-frontmatter.mjs';

export const DATA_PROPS = new Set(['parameters', 'params', 'requestBody', 'responseExample', 'responseExamples', 'requestExample', 'example', 'hiddenFields', 'responseStatus', 'status', 'cols']);
export const TRYIT_KEYS = new Set(['name', 'in', 'required', 'description', 'type']);
const LANDING = 'src/pages/docs/api/index.mdx';

const lineAt = (src, i) => src.slice(0, i).split('\n').length;
/** `src` with code fences and inline code spans blanked (offsets kept). */
const withoutCode = (src) => src
  .replace(/```[\s\S]*?(?:```|$)/g, (m) => m.replace(/[^\n]/g, ' '))
  .replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));

/** The tags of a source (component or HTML): [{ index, end, name, attrs }], attribute braces balanced. */
function tags(src) {
  const out = [];
  const re = /<\/?([A-Za-z][\w.]*)/g;
  let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length;
    while (i < src.length && src[i] !== '>') {
      if (src[i] === '{') { i = balancedEnd(src, i); continue; }
      if (src[i] === '"' || src[i] === "'") { const q = src[i]; i = src.indexOf(q, i + 1); if (i < 0) i = src.length; }
      i++;
    }
    out.push({ index: m.index, end: Math.min(i + 1, src.length), name: m[1], attrs: src.slice(m.index + m[0].length, i) });
    re.lastIndex = i + 1;
  }
  return out;
}

/** Problems with one page's markup (`rel` for messages). */
export function pageMarkupProblems(rel, source) {
  const src = String(source || '');
  const out = [];
  const at = (i) => `${rel}:${lineAt(src, i)}`;
  // The frontmatter parses as the build parses it, to the title and description the gate read (page-frontmatter.mjs).
  out.push(...frontmatterProblems(rel, src));
  const body = src.replace(/^---\n[\s\S]*?\n---(?:\n|$)/, (m) => m.replace(/[^\n]/g, ' '));
  const code = withoutCode(body);
  const tagList = tags(code);
  let text = code;
  for (const t of tagList) {
    for (const p of t.attrs.matchAll(/(?<![\w-])([A-Za-z][\w-]*)\s*=\s*\{/g)) {
      if (!DATA_PROPS.has(p[1])) out.push(`${at(t.index)}: <${t.name} ${p[1]}={...}> prints what the expression evaluates to, which no check reads; write ${p[1]}="..." (a string prop is read as a sentence) or leave it out`);
    }
    text = text.slice(0, t.index) + ' '.repeat(t.end - t.index) + text.slice(t.end);
  }
  for (const m of text.matchAll(/(?<!\\)\{/g)) out.push(`${at(m.index)}: an MDX expression {...} in the text prints what it evaluates to, which no check reads; write the words, or put code in a code span`);
  for (const m of code.matchAll(/^[ \t]*(?:import|export)\s/gm)) out.push(`${at(m.index)}: an ${/export/.test(m[0]) ? 'export' : 'import'} statement on an API page; the docs plugin injects components, and an exported value shown through {name} is text no check reads`);
  // Try it parameters.
  for (const t of tagList.filter((x) => x.name === 'ApiPlayground')) {
    const raw = src.slice(t.index, t.end);
    const p = /\bparameters\s*=\s*\{/.exec(raw);
    if (!p) continue;
    const start = p.index + p[0].length - 1;
    let list;
    try { list = evaluateLiteral(raw.slice(start + 1, balancedEnd(raw, start) - 1)); } catch { continue; }
    if (!Array.isArray(list)) continue;
    for (const q of list) {
      if (!q || typeof q !== 'object') continue;
      for (const k of Object.keys(q)) if (!TRYIT_KEYS.has(k)) out.push(`${at(t.index)}: Try it parameter ${q.name}: key "${k}" ${k === 'enum' ? 'prints a value dropdown; a value list comes only from the generator' : 'is not one the Try it panel renders'} (keys: ${[...TRYIT_KEYS].join(', ')})`);
      if (q.type !== undefined && !TYPE.test(String(q.type))) out.push(`${at(t.index)}: Try it parameter ${q.name} is typed "${q.type}"; a type is type words only`);
    }
  }
  // A field's one-line description: no space before its closing tag, and a full stop at its end.
  // (DOCS-API-SWEEP verify3 round 2, finding 7: "LiveKit URL. ", "Array of Score objects. ", and the six
  // item_id descriptions "The queue item ID" with no full stop.)
  const lineList = src.split('\n');
  lineList.forEach((l, i) => {
    const f = /<(ParamField|ResponseField)\b[^>]*>(.*)<\/\1>\s*$/.exec(l);
    if (!f) return;
    const text = f[2];
    if (/\s$/.test(text)) out.push(`${rel}:${i + 1}: a ${f[1]} description ends in a space before </${f[1]}>`);
    else if (text.trim() && !/[.!?]["')\]`*_]*$/.test(text.trim())) out.push(`${rel}:${i + 1}: a ${f[1]} description ends without a full stop ("${text.trim().slice(-40)}")`);
  });
  // json blocks: parse, and placement.
  const lines = src.split('\n');
  let status = null;
  let offset = 0;
  const fieldDepthAt = (i) => {
    let depth = 0;
    for (const t of tagList) {
      if (t.index >= i) break;
      if (!/^(?:ParamField|ResponseField)$/.test(t.name)) continue;
      if (src[t.index + 1] === '/') depth = Math.max(0, depth - 1);
      else if (!/\/\s*$/.test(t.attrs)) depth++;
    }
    return depth;
  };
  for (let i = 0; i < lines.length; offset += lines[i].length + 1, i++) {
    const h = /^#{1,6}\s+(\d{3})?/.exec(lines[i]);
    if (h) { status = h[1] ? Number(h[1]) : null; continue; }
    const f = /^([ \t]*)```json\s*$/.exec(lines[i]);
    if (!f) continue;
    let j = i + 1;
    while (j < lines.length && !/^\s*```\s*$/.test(lines[j])) j++;
    const block = lines.slice(i + 1, j).join('\n');
    try { JSON.parse(block); } catch (e) { out.push(`${rel}:${i + 1}: a json block that does not parse (${String(e.message).slice(0, 60)}); JSON has no comments, so say it in a sentence`); }
    const inField = fieldDepthAt(offset) > 0;
    const under2xx = !f[1] && status >= 200 && status < 300;
    if (!inField && !under2xx && rel !== LANDING) out.push(`${rel}:${i + 1}: a json block outside a field and not under a 2xx heading; nothing compares its keys with the backend (put it under "### 200 — ..." or in the ParamField or ResponseField it shows)`);
    for (; i < j; i++) offset += lines[i].length + 1;
  }
  return out;
}
