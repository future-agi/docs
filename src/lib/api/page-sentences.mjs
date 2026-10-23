/**
 * Every sentence a reader sees on an API page, with the slot it stands in, for the truth gate
 * (truth-gate.mjs). A slot names where on the page a sentence is:
 *
 *   title, description             the frontmatter title (whole) and description
 *   body.<path>, query.<name>      a request field's description (<ParamField body|query>), dotted path
 *   path.<name>, header.<name>     a path parameter; an Authentication header (<ParamField name="X-...">)
 *   status.<code>                  an Errors row (<ParamField name="404">)
 *   response.<path>                a Response field (<ResponseField>), dotted path
 *   tryit.<in>.<name>              a Try it parameter description (the <ApiPlayground> parameters prop)
 *   note                           a <Note>, <Tip>, <Warning> or <Info>
 *   prose                          anything else: paragraphs, headings, lists, table cells, cards
 *
 * Structural text is not a sentence, and is checked here instead: the ApiSection titles (a fixed
 * set), a collapsible's "Show N properties" (N must be the number of fields it holds), the fixed
 * headings and table column names below (with the HTTP reason phrases a status table uses), a bare
 * status code, a card title that links to an API page, and prose that is only code spans (a table
 * cell such as `X-Api-Key`).
 * Anything else is a sentence the gate must find generated or in the ledger.
 */
import { evaluateLiteral } from './page-contract.mjs';
import { balancedEnd, blank, proseProps, splitSentences, visibleText, withoutExampleProps } from './page-text.mjs';

export const SECTION_TITLES = new Set(['Authentication', 'Request body', 'Response', 'Errors', 'Path parameters', 'Query parameters']);
export const STRUCTURAL_HEADINGS = new Set(['About', 'API Categories', 'Authentication', 'Base URL', 'Code Examples', 'cURL', 'Error Handling', 'Errors', 'JavaScript', 'Path Parameters', 'Python', 'Query Parameters', 'Rate Limits', 'Request Body', 'Response', 'Response Fields', 'Responses', 'Common Error Codes']);
export const TABLE_WORDS = new Set(['Parameter', 'Type', 'Required', 'Description', 'Header', 'Code', 'Field', 'Name', 'Value', 'Default', 'Status', 'string', 'integer', 'number', 'boolean', 'UUID', 'array', 'object', 'Yes', 'No',
  // HTTP reason phrases, as a status table names its codes.
  'Bad Request', 'Unauthorized', 'Payment Required', 'Forbidden', 'Not Found', 'Conflict', 'Too Many Requests', 'Internal Server Error', 'Service Unavailable']);
const NOTE_TAGS = new Set(['Note', 'Tip', 'Warning', 'Info']);
const GROUP_TAGS = new Set(['ApiCollapsible', 'Expandable']);
const TAG = /<(\/?)([A-Z][A-Za-z]*)\b((?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^{}]*\})*?)(\/?)>/g;
const attr = (attrs, name) => {
  const m = new RegExp(`(?<![\\w-])${name}="([^"]*)"`).exec(attrs);
  return m ? m[1] : null;
};

/**
 * Whether a sentence is structure, not a claim. `title` is the page title (an H1 may repeat it). Text
 * that is only code spans is structure in prose (a table cell such as `X-Api-Key`); in a field,
 * parameter, status or response slot it is a sentence like any other (`American`, `Neutral`).
 */
export function isStructural(sentence, title = null, slot = 'prose') {
  const s = sentence.trim();
  if (!s.replace(/`[^`]*`/g, '').replace(/[\s,.;:|/()-]+/g, '')) return slot === 'prose' || !/`/.test(s);
  if (/^\d{3}$/.test(s)) return true;
  if (slot === 'prose' && TABLE_WORDS.has(s)) return true;
  return s === title;
}

/** The frontmatter: { title, description, end } (end: the offset after the closing ---). */
function frontmatter(source) {
  const fm = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(source);
  if (!fm) return { title: null, description: null, end: 0, lines: {} };
  const value = (key) => {
    const m = new RegExp(`^${key}\\s*:\\s*(.*)$`, 'm').exec(fm[1]);
    return m ? m[1].trim().replace(/^(["'])(.*)\1$/, '$2') : null;
  };
  const lineOf = (key) => fm[1].split('\n').findIndex((l) => new RegExp(`^${key}\\s*:`).test(l)) + 2;
  return { title: value('title'), description: value('description'), end: fm[0].length, lines: { title: lineOf('title'), description: lineOf('description') } };
}

/** Blocks of a text segment: paragraphs, list items, table cells and headings, each with its line. */
function blocks(text, firstLine) {
  const out = [];
  let para = null;
  const flush = () => { if (para) out.push(para); para = null; };
  text.split('\n').forEach((raw, i) => {
    const line = firstLine + i;
    const l = raw.replace(/`[^`]*`|<[a-z][^>]*>/g, (m) => (m.startsWith('`') ? m : ' ')).trim();
    if (!l) { flush(); return; }
    if (/^#{1,6}\s/.test(l)) { flush(); out.push({ line, text: l.replace(/^#+\s*/, ''), heading: true }); return; }
    if (/^\|/.test(l)) {
      flush();
      if (/^\|[\s:|-]*$/.test(l)) return;
      for (const cell of l.replace(/^\||\|$/g, '').split('|')) if (cell.trim()) out.push({ line, text: cell.trim(), cell: true });
      return;
    }
    if (/^(?:[-*+]|\d+\.)\s+/.test(l)) { flush(); para = { line, text: l.replace(/^(?:[-*+]|\d+\.)\s+/, '') }; return; }
    if (para) para.text += ` ${l}`; else para = { line, text: l };
  });
  flush();
  return out;
}

/** The Try it parameters of an <ApiPlayground> tag: [{ name, in, description, line }]. */
function playgroundParams(tag, offset, lineAt) {
  const m = /\bparameters\s*=\s*\{/.exec(tag);
  if (!m) return [];
  const start = m.index + m[0].length;
  const end = balancedEnd(tag, start);
  let list;
  try { list = evaluateLiteral(tag.slice(start, end)); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list.filter((p) => p && typeof p === 'object' && p.name && p.description).map((p) => {
    const at = tag.indexOf(JSON.stringify(p.description).slice(1, -1), start);
    return { name: p.name, in: p.in || 'query', description: p.description, line: lineAt(offset + (at < 0 ? start : at)) };
  });
}

/**
 * The page's sentences and its structural problems:
 * { sentences: [{ slot, line, text }], problems: [string], collapsibles: [{ line, title, want }], title }.
 */
export function pageSentences(source) {
  const src = String(source || '');
  const lineAt = (i) => src.slice(0, i).split('\n').length;
  const fm = frontmatter(src);
  const sentences = [];
  const problems = [];
  const collapsibles = [];
  const add = (slot, line, text) => {
    for (const s of splitSentences(visibleText(text))) if (!isStructural(s, fm.title, slot)) sentences.push({ slot, line, text: s });
  };
  if (fm.title) sentences.push({ slot: 'title', line: fm.lines.title, text: visibleText(fm.title) });
  if (fm.description) add('description', fm.lines.description, fm.description);

  let text = blank(src.slice(0, fm.end)) + src.slice(fm.end);
  text = text.replace(/```[\s\S]*?(?:```|$)/g, blank).replace(/^\s*(?:import|export)\s.*$/gm, blank);
  // Try it parameter descriptions, then the whole <ApiPlayground> tag, which is props only.
  text = text.replace(/<ApiPlayground\b[\s\S]*?\/>/g, (tag, offset) => {
    for (const p of playgroundParams(tag, offset, lineAt)) add(`tryit.${p.in}.${p.name}`, p.line, p.description);
    const rest = withoutExampleProps(tag).replace(/\bparameters\s*=\s*\{[\s\S]*$/, '');
    for (const { value } of proseProps(rest)) add('prose', lineAt(offset), value);
    return blank(tag);
  });
  text = withoutExampleProps(text);

  const stack = [];
  let section = null;
  let lastBody = null;
  let lastResponse = null;
  const slotOf = () => [...stack].reverse().find((f) => f.slot)?.slot || 'prose';
  const parentPath = (kind) => {
    for (const f of [...stack].reverse()) {
      if (f.kind === kind && f.path) return f.path;
      if (f.group && f.owner?.kind === kind) return f.owner.path;
    }
    return null;
  };
  const emitText = (from, to) => {
    if (to <= from) return;
    const slot = slotOf();
    for (const b of blocks(text.slice(from, to), lineAt(from))) {
      if (slot === 'prose' && b.heading && (STRUCTURAL_HEADINGS.has(b.text) || b.text === fm.title)) continue;
      if (b.cell && TABLE_WORDS.has(visibleText(b.text))) continue;
      add(slot, b.line, b.text);
    }
  };
  let cursor = 0;
  for (const m of text.matchAll(TAG)) {
    emitText(cursor, m.index);
    cursor = m.index + m[0].length;
    const [, closing, tag, attrs, selfClosing] = m;
    const line = lineAt(m.index);
    if (closing) {
      const i = stack.map((f) => f.tag).lastIndexOf(tag);
      if (i < 0) continue;
      const [frame] = stack.splice(i, stack.length - i);
      if (frame.group) {
        const n = frame.children;
        const want = `Show ${n} ${n === 1 ? 'property' : 'properties'}`;
        if (frame.title !== want) {
          collapsibles.push({ line: frame.line, title: frame.title, want });
          problems.push(`line ${frame.line}: the collapsible says "${frame.title}"; it holds ${n} field${n === 1 ? '' : 's'}, so it must say "${want}"`);
        }
      }
      if (frame.kind === 'body') { lastBody = frame; lastResponse = null; }
      if (frame.kind === 'response') { lastResponse = frame; lastBody = null; }
      if (tag === 'ApiSection') { section = null; lastBody = null; lastResponse = null; }
      continue;
    }
    const frame = { tag, line };
    if (tag === 'ApiSection') {
      section = attr(attrs, 'title');
      if (!SECTION_TITLES.has(section)) problems.push(`line ${line}: section title "${section}" is not one of the fixed titles (${[...SECTION_TITLES].join(', ')})`);
    } else if (tag === 'ParamField') {
      const body = attr(attrs, 'body');
      const query = attr(attrs, 'query');
      const path = attr(attrs, 'path');
      const name = attr(attrs, 'name') ?? attr(attrs, 'header');
      if (body !== null) {
        const parent = parentPath('body');
        Object.assign(frame, { kind: 'body', path: parent ? `${parent}.${body}` : body });
        frame.slot = `body.${frame.path}`;
      } else if (query !== null) frame.slot = `query.${query}`;
      else if (path !== null) frame.slot = `path.${path}`;
      else if (name !== null && /^\d{3}$/.test(name)) frame.slot = `status.${name}`;
      else if (name !== null) frame.slot = section === 'Authentication' ? `header.${name}` : `param.${name}`;
      else frame.slot = 'prose';
      lastBody = null;
    } else if (tag === 'ResponseField') {
      const parent = parentPath('response');
      Object.assign(frame, { kind: 'response', path: parent ? `${parent}.${attr(attrs, 'name')}` : attr(attrs, 'name') });
      frame.slot = `response.${frame.path}`;
      lastResponse = null;
    } else if (GROUP_TAGS.has(tag)) {
      const inner = [...stack].reverse().find((f) => f.kind);
      Object.assign(frame, { group: true, title: attr(attrs, 'title'), children: 0, owner: lastBody || lastResponse || inner || null });
      lastBody = null;
      lastResponse = null;
    } else if (NOTE_TAGS.has(tag)) frame.slot = 'note';
    else if (tag === 'Card') frame.slot = 'prose';
    if ((tag === 'ParamField' || tag === 'ResponseField')) {
      const group = [...stack].reverse().find((f) => f.group || f.kind);
      if (group?.group) group.children++;
    }
    if (!GROUP_TAGS.has(tag) && tag !== 'ApiSection') {
      for (const { prop, value } of proseProps(attrs)) {
        // A card's title is the label of the API page it links to (internal-links.mjs checks the link).
        if (tag === 'Card' && prop === 'title' && /^\/docs\/api\//.test(attr(attrs, 'href') || '')) continue;
        add(frame.slot || slotOf(), line, value);
      }
    }
    if (!selfClosing) stack.push(frame);
    else if (frame.kind === 'body') lastBody = frame;
    else if (frame.kind === 'response') lastResponse = frame;
  }
  emitText(cursor, text.length);
  return { sentences, problems, collapsibles, title: fm.title };
}
