/**
 * Turn the body of an MDX page into plain Markdown without losing what the reader sees.
 *
 * Components are unwrapped, not removed: their text stays, and the attributes a page shows (titles, links, parameter
 * names, endpoints, examples) become text. Code blocks and inline code are copied as they are. The text is read once from
 * start to end, so the time grows with its length only.
 */
import { createRequire } from 'node:module';

// A classic script (see its header), so it is loaded at run time from the root of the repository
const requests = createRequire(`${process.cwd()}/`)('./src/lib/api/request-sample.cjs');

type Attributes = Map<string, string | true>;

interface Tag {
  name: string;
  closing: boolean;
  /** `<Tag />` */
  alone: boolean;
  attributes: Attributes;
  /** Index of the first character after the tag */
  end: number;
}

const HTML_TAGS = new Set([
  'a', 'abbr', 'article', 'aside', 'b', 'blockquote', 'br', 'center', 'cite', 'code', 'col', 'colgroup', 'dd',
  'del', 'details', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'header', 'hr', 'i', 'iframe', 'img', 'kbd', 'li', 'main', 'mark', 'nav', 'ol', 'p', 'picture', 'pre', 's',
  'script', 'section', 'small', 'source', 'span', 'strong', 'style', 'sub', 'summary', 'sup', 'svg', 'path', 'table',
  'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul', 'video',
]);
const HTML_BLOCKS = new Set([
  'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt', 'figure', 'footer', 'header', 'hr', 'li',
  'main', 'nav', 'ol', 'p', 'section', 'summary', 'table', 'tr', 'ul',
]);
/** Attributes that name a parameter. The first one present is its name. */
const FIELD_NAMES = ['name', 'path', 'query', 'body', 'header'];
/** Attributes that hold a value, not text. They stay as the JavaScript of the page's source. */
const VALUES = new Set(['requestBody', 'hiddenFields', 'responseExample']);
const ENTITIES: Record<string, string> = {
  '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&#123;': '{', '&#125;': '}',
};
const IMPORT = /import\s+(?:[\w*{},$\s]+?\s+from\s+)?(['"])[^'"\n]+\1[ \t]*;?[ \t]*(?=\n|$)/y;
const EXPORT = /export\s+(?:default\s+)?(?:const|let|var|class|(?:async\s+)?function)\s/y;
const FENCE = /[ \t]*(`{3,}|~{3,})[^\n]*(?:\n|$)/y;

// Marks for the text being built, removed before it is returned.
// Code inside prose sits between OPEN and CLOSE, so that decoding never changes it.
const OPEN = '\u0001';
const CLOSE = '\u0002';
/** What follows belongs on the same line */
const JOIN = '\u0003';
/** A component or block started or ended here, so the next line sets a new indentation */
const BLOCK = '\u0004';
/** The properties of the field above start and end here */
const PROPERTIES = '\u0005';
const PROPERTIES_END = '\u0006';

export function mdxToMarkdown(source: string): string {
  const text = source.replace(/\r\n?/g, '\n').replace(/[\u0001-\u0006]/g, '');
  const out: string[] = [];
  const openLinks: string[] = [];
  let prose = '';
  let i = 0;

  while (i < text.length) {
    if (i === 0 || text[i - 1] === '\n') {
      // Only here, between the tags: an attribute may hold lines that look like a code block
      const fenceEnd = endOfFence(text, i);
      if (fenceEnd > i) {
        out.push(decodeProse(prose), text.slice(i, fenceEnd));
        prose = '';
        i = fenceEnd;
        continue;
      }
      const statementEnd = endOfStatement(text, i);
      if (statementEnd > i) {
        i = statementEnd;
        continue;
      }
    }

    const char = text[i];
    if (char === '`') {
      const end = endOfInlineCode(text, i);
      prose += protect(text.slice(i, end));
      i = end;
    } else if (char === '\\' && i + 1 < text.length) {
      // An escaped character (\<, \{) is text, never the start of a tag
      prose += text.slice(i, i + 2);
      i += 2;
    } else if (text.startsWith('<!--', i)) {
      i = after(text, '-->', i);
    } else if (text.startsWith('{/*', i)) {
      i = after(text, '*/}', i);
    } else if (char === '{') {
      const string = readString(text, i);
      prose += string ? protect(string.markdown) : char;
      i = string ? string.end : i + 1;
    } else if (char === '<') {
      const tag = readTag(text, i);
      const element = tag && readElement(text, tag);
      // A row of a table is one line
      const inRow = tag?.name === 'br' && /^[ \t]*\|/.test(text.slice(text.lastIndexOf('\n', i) + 1, i));
      prose += inRow ? ' ' : element ? element.markdown : tag ? renderTag(tag, openLinks) : char;
      if (tag && !inRow && (/^[A-Z]/.test(tag.name) || HTML_BLOCKS.has(tag.name))) prose += BLOCK;
      i = (element ?? tag)?.end ?? i + 1;
    } else {
      prose += char;
      i++;
    }
  }
  out.push(decodeProse(prose));

  return layOut(out.join(''));
}

/** Changes the prose of a Markdown text and leaves its code blocks and inline code as they are. */
export function mapProse(markdown: string, change: (prose: string) => string): string {
  let out = '';
  let from = 0;
  const keep = (start: number, end: number) => {
    out += change(markdown.slice(from, start)) + markdown.slice(start, end);
    from = end;
  };
  for (let i = 0; i < markdown.length; ) {
    const fenceEnd = i === 0 || markdown[i - 1] === '\n' ? endOfFence(markdown, i) : i;
    const end = fenceEnd > i ? fenceEnd : markdown[i] === '`' ? endOfInlineCode(markdown, i) : i;
    if (end > i) keep(i, end);
    i = Math.max(end, i + 1);
  }
  return out + change(markdown.slice(from));
}

/** `<a href="x">text</a>` becomes `[text](x)`. The address is known at the start and needed at the end. */
function openLink(openLinks: string[], href: string | true | undefined): string {
  const address = typeof href === 'string' ? href.trim() : '';
  openLinks.push(address);
  return address ? '[' : '';
}

function closeLink(openLinks: string[]): string {
  const address = openLinks.pop();
  return address ? `](${address})` : '';
}

interface Found {
  markdown: string;
  /** Index of the first character after it */
  end: number;
}

/** `{"text"}` between the tags shows its text. Null for any other expression. */
function readString(text: string, start: number): Found | null {
  const open = /^\{\s*(?=["'`])/.exec(text.slice(start, start + 40));
  if (!open) return null;
  const from = start + open[0].length;
  const to = endOfString(text, from);
  const close = /^\s*\}/.exec(text.slice(to, to + 40));
  return close && { markdown: unwrapExpression(text.slice(from, to)), end: to + close[0].length };
}

/** Elements that are read whole: their Markdown cannot be written tag by tag, or nobody sees what is in them. */
const ELEMENTS: Record<string, (inside: string) => string> = { code: inlineCode, table: tableOf, script: () => '', style: () => '' };

function readElement(text: string, tag: Tag): Found | null {
  if (tag.closing || tag.alone || !Object.hasOwn(ELEMENTS, tag.name)) return null;
  const close = `</${tag.name}>`;
  const at = text.indexOf(close, tag.end);
  return at < 0 ? null : { markdown: ELEMENTS[tag.name](text.slice(tag.end, at)), end: at + close.length };
}

/** Its text stands in the page as it is, or as a string in braces when it holds braces itself. */
function inlineCode(inside: string): string {
  const text = inside.trim();
  const code = readString(text, 0)?.markdown ?? decodeEntities(text.replace(/<\/?[a-z][^<>]*>/gi, ''));
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((ticks) => ticks.length));
  const ticks = '`'.repeat(longest + 1);
  return code && protect(longest > 0 ? `${ticks} ${code} ${ticks}` : `${ticks}${code}${ticks}`);
}

/** One line for each row, and the first row is the head. */
function tableOf(inside: string): string {
  const cells = (row: string) =>
    row.split(/<t[hd]\b/).slice(1).map((cell) =>
      mdxToMarkdown(cell.slice(cell.indexOf('>') + 1).split(/<\/t[hdr]>/)[0]).replace(/\s*\n\s*/g, ' ').replaceAll('|', '\\|'));
  const [head, ...rows] = inside.split(/<tr\b/).slice(1).map(cells);
  if (!head) return '';
  const lines = [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`);
  return `\n\n${protect(lines.join('\n'))}\n\n`;
}

/** The text that replaces a tag. Its children follow by themselves. */
function renderTag({ name, closing, alone, attributes }: Tag, openLinks: string[]): string {
  const value = (key: string): string | undefined => {
    const found = attributes.get(key);
    return typeof found === 'string' && found.trim() ? found.trim() : undefined;
  };

  if (!/^[A-Z]/.test(name)) {
    if (name === 'a') return closing ? closeLink(openLinks) : openLink(openLinks, attributes.get('href'));
    if (name === 'img') return value('src') ? `![${value('alt') ?? ''}](${value('src')})` : '';
    if ((name === 'video' || name === 'iframe') && !closing && value('src')) return `\n\n[${value('title') ?? 'Video'}](${value('src')})\n\n`;
    if (name === 'source') return value('src') && !/image/.test(value('type') ?? '') ? `\n\n[Video](${value('src')})\n\n` : '';
    if (name === 'summary') return closing ? '**\n\n' : '\n\n**';
    return HTML_BLOCKS.has(name) ? '\n' : '';
  }
  // Its title is the label of a button, "Show 3 properties"
  if (name === 'ApiCollapsible') return `\n${closing ? PROPERTIES_END : PROPERTIES}`;
  if (closing) return '\n';

  switch (name) {
    case 'ParamField':
    case 'ResponseField': {
      const kind = FIELD_NAMES.find((key) => value(key));
      const details = [
        value('type'),
        kind && kind !== 'name' ? `${kind} parameter` : undefined,
        attributes.has('required') && value('required') !== 'false' ? 'required' : undefined,
        attributes.has('optional') && value('optional') !== 'false' ? 'optional' : undefined,
        value('constraint'),
        value('enum') ? `one of ${value('enum')}` : undefined,
        value('default') ? `default ${value('default')}` : undefined,
      ].filter(Boolean);
      const label = kind ? protect(`\`${value(kind)}\``) : '';
      return `\n- ${label}${details.length > 0 ? ` (${details.join(', ')})` : ''}${alone ? '\n' : `:${JOIN}`}`;
    }
    case 'ApiPlayground':
    case 'ApiEndpoint': {
      const method = value('method')?.toUpperCase();
      const url = `${value('baseUrl') ?? ''}${value('endpoint') ?? value('path') ?? ''}`;
      const request = requests.build({
        method, url, contentType: value('contentType'), body: valueOf(value('requestBody')), hidden: valueOf(value('hiddenFields')),
      });
      const response = valueOf(value('responseExample'));
      const status = value('responseStatus');
      const block = (language: string, code: string) => `\`\`\`${language}\n${code}\n\`\`\``;
      return `\n\n${protect([
        `\`${method} ${url}\``,
        ...(request.mode === 'json' ? ['Example request body:', block('json', JSON.stringify(request.fields, null, 2))] : []),
        ...(request.mode === 'multipart' ? ['Example request:', block('sh', requests.render('curl', request))] : []),
        ...(response === undefined ? [] : [`Example response${status ? ` (${status})` : ''}:`, block('json', JSON.stringify(response, null, 2))]),
      ].join('\n\n'))}\n\n`;
    }
    case 'ApiSection': {
      const status = [value('status'), value('statusText')].filter(Boolean).join(' ');
      return value('title') ? `\n\n**${value('title')}${status ? ` (${status})` : ''}**\n\n` : '\n';
    }
    case 'Mermaid':
      return value('chart') ? `\n\n${protect(`\`\`\`mermaid\n${value('chart')}\n\`\`\``)}\n\n` : '\n';
    case 'CodeBlock':
      // The code fence inside carries the same title
      return '\n';
    default: {
      const title = value('title') ?? value('label');
      if (!title) return '\n';
      return value('href') ? `\n\n[${title}](${value('href')})\n\n` : `\n\n**${title}**\n\n`;
    }
  }
}

/** An example in a page's source is JavaScript. The build of the page runs the same expression. */
function valueOf(expression: string | undefined): unknown {
  return expression && new Function(`return (${expression}\n);`)();
}

/** Read one JSX or HTML tag, or return null when `<` is just text. */
function readTag(text: string, start: number): Tag | null {
  const head = /^<(\/?)([A-Za-z][\w.]*)?/.exec(text.slice(start, start + 80));
  if (!head) return null;
  const closing = head[1] === '/';
  const name = head[2] ?? '';
  let i = start + head[0].length;

  if (!name) {
    // <> and </>
    return text[i] === '>' ? { name: 'div', closing, alone: false, attributes: new Map(), end: i + 1 } : null;
  }
  if (!/^[A-Z]/.test(name) && !HTML_TAGS.has(name)) return null;

  const attributes: Attributes = new Map();
  while (i < text.length) {
    const char = text[i];
    if (char === '>') return { name, closing, alone: text[i - 1] === '/', attributes, end: i + 1 };
    if (char === '/' || /\s/.test(char)) {
      i++;
      continue;
    }
    if (char === '{') {
      // {...spread} or {/* comment */}
      i = endOfBraces(text, i);
      continue;
    }
    const attribute = /^[\w:@.-]+/.exec(text.slice(i, i + 80));
    if (!attribute) return null;
    i += attribute[0].length;
    if (text[i] !== '=') {
      attributes.set(attribute[0], true);
      continue;
    }
    i++;
    if (text[i] === '"' || text[i] === "'") {
      const end = text.indexOf(text[i], i + 1);
      if (end < 0) return null;
      const string = decodeEntities(text.slice(i + 1, end));
      attributes.set(attribute[0], VALUES.has(attribute[0]) ? JSON.stringify(string) : string);
      i = end + 1;
    } else if (text[i] === '{') {
      const end = endOfBraces(text, i);
      const expression = text.slice(i + 1, end - 1).trim();
      if (VALUES.has(attribute[0])) attributes.set(attribute[0], expression);
      // A diagram stays as it is written, with the \n in its labels
      else if (attribute[0] === 'chart') attributes.set(attribute[0], expression.replace(/^`|`$/g, '').trim());
      else attributes.set(attribute[0], unwrapExpression(expression));
      i = end;
    } else {
      return null;
    }
  }
  return null;
}

/** `"text"`, `'text'` and `` `text` `` become the text; any other expression stays as written. */
function unwrapExpression(expression: string): string {
  const trimmed = expression.trim();
  const quote = trimmed[0];
  if ((quote === '"' || quote === "'" || quote === '`') && endOfString(trimmed, 0) === trimmed.length) {
    return trimmed.slice(1, -1).replace(/\\n/g, '\n').replace(/\\(["'`\\])/g, '$1');
  }
  return trimmed;
}

/** Index after the `}` that closes the `{` at `start`, skipping strings and comments. */
function endOfBraces(text: string, start: number): number {
  let depth = 0;
  let i = start;
  while (i < text.length) {
    const char = text[i];
    if (char === '"' || char === "'" || char === '`') {
      i = endOfString(text, i);
      continue;
    }
    if (text.startsWith('/*', i)) {
      i = after(text, '*/', i);
      continue;
    }
    if (char === '{') depth++;
    if (char === '}' && --depth === 0) return i + 1;
    i++;
  }
  return text.length;
}

function endOfString(text: string, start: number): number {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === text[start]) return i + 1;
  }
  return text.length;
}

/** Index after the code block that starts on this line, or `start` when none does. It ends with the mark it began with. */
function endOfFence(text: string, start: number): number {
  FENCE.lastIndex = start;
  const open = FENCE.exec(text);
  if (!open || (open[1][0] === '`' && open[0].trim().slice(open[1].length).includes('`'))) return start;
  const close = new RegExp(`^[ \\t]*${open[1][0]}{${open[1].length},}[ \\t]*$`, 'mg');
  close.lastIndex = FENCE.lastIndex;
  const found = close.exec(text);
  if (!found) return text.length;
  const end = found.index + found[0].length;
  return text[end] === '\n' ? end + 1 : end;
}

/** Index after an import or export statement that starts on this line, or `start` when none does. */
function endOfStatement(text: string, start: number): number {
  IMPORT.lastIndex = start;
  if (IMPORT.test(text)) return IMPORT.lastIndex;
  EXPORT.lastIndex = start;
  if (!EXPORT.test(text)) return start;

  let depth = 0;
  let i = EXPORT.lastIndex;
  while (i < text.length) {
    const char = text[i];
    if (char === '"' || char === "'" || char === '`') {
      i = endOfString(text, i);
      continue;
    }
    if ('{[('.includes(char)) depth++;
    if ('}])'.includes(char)) depth--;
    if (char === '\n' && depth <= 0) return i;
    i++;
  }
  return text.length;
}

/** Index after inline code. A lone backtick is text. */
function endOfInlineCode(text: string, start: number): number {
  const ticks = /^`+/.exec(text.slice(start, start + 20))![0];
  const paragraphEnd = text.indexOf('\n\n', start);
  const limit = paragraphEnd < 0 ? text.length : paragraphEnd;
  let i = start + ticks.length;
  while (i < limit) {
    if (text[i] !== '`') {
      i++;
      continue;
    }
    const run = /^`+/.exec(text.slice(i, i + 20))![0];
    i += run.length;
    if (run.length === ticks.length) return i;
  }
  return start + ticks.length;
}

function after(text: string, marker: string, from: number): number {
  const at = text.indexOf(marker, from);
  return at < 0 ? text.length : at + marker.length;
}

function decodeEntities(text: string): string {
  return text.replace(/&(?:lt|gt|amp|quot|nbsp|#39|#123|#125);/g, (entity) => ENTITIES[entity]);
}

function protect(code: string): string {
  return `${OPEN}${code}${CLOSE}`;
}

/** Entities and escaped characters, outside code only. What would read as a tag, such as `\<server>`, stays escaped. */
function decodeProse(prose: string): string {
  return prose
    .split(/(\u0001[^\u0002]*\u0002)/)
    .map((part, index) =>
      index % 2 === 1 ? part.slice(1, -1) : decodeEntities(part.replace(/(?:&lt;|\\<)(?=[a-z/!?])/gi, '\\\\<')).replace(/\\(\\<|[<>{}])/g, '$1'))
    .join('');
}

/**
 * The last step, line by line. Nested components indent what is in them, and with four spaces Markdown shows a text, or a
 * code block with its marks, as code. So each line loses the indentation of its component; in a list it keeps the rest,
 * which says what belongs to an item. The properties of a field are a list inside its item. More than one blank line
 * becomes one, but not in code.
 */
function layOut(text: string): string {
  const lines: string[] = [];
  const levels = [''];
  let base = 0;
  let newBase = true;
  let inList = false;
  let join = false;

  for (let i = 0; i < text.length; ) {
    const fenceEnd = endOfFence(text, i);
    if (fenceEnd > i) {
      const block = text.slice(i, fenceEnd).replace(/\n$/, '');
      const indent = indentOf(block);
      if (newBase) base = indent;
      if (newBase) inList = false;
      newBase = join = false;
      const plain = block.replace(new RegExp(`^[ \\t]{0,${inList ? Math.min(base, indent) : indent}}`, 'gm'), '');
      lines.push(plain.replace(/^(?=.)/gm, levels.at(-1)!));
      i = fenceEnd;
      continue;
    }

    const newline = text.indexOf('\n', i);
    const raw = text.slice(i, newline < 0 ? text.length : newline);
    i += raw.length + 1;
    if (raw.includes(BLOCK)) newBase = true;
    // Without a field above, they are a list of their own
    if (raw.includes(PROPERTIES)) levels.push(levels.at(-1)! + (inList ? '  ' : ''));
    if (raw.includes(PROPERTIES_END) && levels.length > 1) inList = levels.pop() !== levels.at(-1);
    const line = raw.replace(/[\u0004-\u0006]/g, '').replace(/\u0003\s*/, ' ').trimEnd();
    const content = line.trimStart();
    if (!content) {
      if (lines.at(-1) && !join) lines.push('');
      continue;
    }

    const indent = indentOf(line);
    const item = /^(?:[-*+]|\d+[.)])\s/.test(content);
    if (newBase) base = indent;
    // The description of a field belongs to its item
    if (newBase && !join) inList = false;
    newBase = false;
    if (join && !item) {
      lines.push(`${lines.pop()} ${content}`);
    } else {
      const rest = Math.max(0, indent - base);
      // A paragraph at the edge ends the list
      if (!item && rest === 0 && !lines.at(-1)) inList = false;
      lines.push(levels.at(-1)! + ' '.repeat(inList ? rest : item ? Math.min(rest, 3) : 0) + content);
      if (item) inList = true;
    }
    join = raw.replace(/[\u0004-\u0006]/g, '').trimEnd().endsWith(JOIN);
    if (join) newBase = true;
  }
  return lines.join('\n').trim();
}

function indentOf(line: string): number {
  return /^[ \t]*/.exec(line)![0].length;
}
