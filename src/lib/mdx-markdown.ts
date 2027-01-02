/**
 * Turn the body of an MDX page into plain Markdown without losing what the reader sees.
 *
 * Components are unwrapped, not removed: their text stays, and the attributes a page shows (titles, links, parameter
 * names, endpoints, examples) become text. Code blocks and inline code are copied as they are. The text is read once from
 * start to end, so the time grows with its length only.
 */

type Attributes = Map<string, string | true>;

interface Tag {
  name: string;
  closing: boolean;
  attributes: Attributes;
  /** Index of the first character after the tag */
  end: number;
}

const HTML_TAGS = new Set([
  'a', 'abbr', 'article', 'aside', 'b', 'blockquote', 'br', 'center', 'cite', 'code', 'col', 'colgroup', 'dd',
  'del', 'details', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'header', 'hr', 'i', 'iframe', 'img', 'kbd', 'li', 'main', 'mark', 'nav', 'ol', 'p', 'picture', 'pre', 's',
  'section', 'small', 'source', 'span', 'strong', 'sub', 'summary', 'sup', 'svg', 'path', 'table', 'tbody', 'td',
  'tfoot', 'th', 'thead', 'tr', 'u', 'ul', 'video',
]);
const HTML_BLOCKS = new Set([
  'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt', 'figure', 'footer', 'header', 'hr', 'li',
  'main', 'nav', 'ol', 'p', 'section', 'summary', 'table', 'tr', 'ul',
]);
/** Attributes that name a parameter. The first one present is its name. */
const FIELD_NAMES = ['name', 'path', 'query', 'body', 'header'];
const ENTITIES: Record<string, string> = {
  '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&#123;': '{', '&#125;': '}',
};
const IMPORT = /import\s+(?:[\w*{},$\s]+?\s+from\s+)?(['"])[^'"\n]+\1[ \t]*;?[ \t]*(?=\n|$)/y;
const EXPORT = /export\s+(?:default\s+)?(?:const|let|var|class|(?:async\s+)?function)\s/y;
const FENCE = /[ \t]*(`{3,}|~{3,})[^\n]*(?:\n|$)/y;

// Marks for the text being built, removed before it is returned.
// Code inside prose sits between OPEN and CLOSE, so that tidying never changes it.
const OPEN = '\u0001';
const CLOSE = '\u0002';
/** What follows belongs on the same line */
const JOIN = '\u0003';

export function mdxToMarkdown(source: string): string {
  const text = source.replace(/\r\n?/g, '\n').replace(/[\u0001-\u0003]/g, '');
  const out: string[] = [];
  const openLinks: string[] = [];
  let prose = '';
  let i = 0;

  while (i < text.length) {
    if (i === 0 || text[i - 1] === '\n') {
      // Only here, between the tags: an attribute may hold lines that look like a code block
      const fenceEnd = endOfFence(text, i);
      if (fenceEnd > i) {
        out.push(tidyProse(prose), text.slice(i, fenceEnd));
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
      const space = /^\{\s*(['"])\s*\1\s*\}/.exec(text.slice(i, i + 12));
      prose += space ? ' ' : char;
      i += space ? space[0].length : 1;
    } else if (char === '<') {
      const tag = readTag(text, i);
      prose += tag ? renderTag(tag, openLinks) : char;
      i = tag ? tag.end : i + 1;
    } else {
      prose += char;
      i++;
    }
  }
  out.push(tidyProse(prose));

  return out.join('').replace(/\u0003\s*/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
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

/** The text that replaces a tag. Its children follow by themselves. */
function renderTag({ name, closing, attributes }: Tag, openLinks: string[]): string {
  const value = (key: string): string | undefined => {
    const found = attributes.get(key);
    return typeof found === 'string' && found.trim() ? found.trim() : undefined;
  };

  if (!/^[A-Z]/.test(name)) {
    if (name === 'a') return closing ? closeLink(openLinks) : openLink(openLinks, attributes.get('href'));
    if (name === 'img') return value('src') ? `![${value('alt') ?? ''}](${value('src')})` : '';
    if ((name === 'video' || name === 'iframe') && !closing && value('src')) return `\n\n[${value('title') ?? 'Video'}](${value('src')})\n\n`;
    if (name === 'source') return value('src') && !/image/.test(value('type') ?? '') ? `\n\n[Video](${value('src')})\n\n` : '';
    if (name === 'td' || name === 'th') return closing ? ' | ' : '';
    if (name === 'summary') return closing ? '**\n\n' : '\n\n**';
    return HTML_BLOCKS.has(name) ? '\n' : '';
  }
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
      return `\n- ${label}${details.length > 0 ? ` (${details.join(', ')})` : ''}:${JOIN}`;
    }
    case 'ApiPlayground':
    case 'ApiEndpoint': {
      const endpoint = `${value('method')?.toUpperCase() ?? ''} ${value('baseUrl') ?? ''}${value('endpoint') ?? value('path') ?? ''}`.trim();
      const status = value('responseStatus');
      const example = (title: string, key: string) => (value(key) ? `\n\n${title}:\n\n${protect(exampleOf(value(key)!))}` : '');
      return `\n\n${endpoint ? protect(`\`${endpoint}\``) : ''}${example('Example request body', 'requestBody')}${example(`Example response${status ? ` (${status})` : ''}`, 'responseExample')}\n\n`;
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

/** An example in a page's source is JavaScript, written by us and run by the build anyway. Readers want JSON. */
function exampleOf(code: string): string {
  try {
    return `\`\`\`json\n${JSON.stringify(new Function(`return (${code}\n);`)(), null, 2)}\n\`\`\``;
  } catch {
    return `\`\`\`js\n${code}\n\`\`\``;
  }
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
    return text[i] === '>' ? { name: 'div', closing, attributes: new Map(), end: i + 1 } : null;
  }
  if (!/^[A-Z]/.test(name) && !HTML_TAGS.has(name)) return null;

  const attributes: Attributes = new Map();
  while (i < text.length) {
    const char = text[i];
    if (char === '>') return { name, closing, attributes, end: i + 1 };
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
      attributes.set(attribute[0], decodeEntities(text.slice(i + 1, end)));
      i = end + 1;
    } else if (text[i] === '{') {
      const end = endOfBraces(text, i);
      const expression = text.slice(i + 1, end - 1).trim();
      // A diagram stays as it is written, with the \n in its labels
      attributes.set(attribute[0], attribute[0] === 'chart' ? expression.replace(/^`|`$/g, '').trim() : unwrapExpression(expression));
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

/** Decode entities and drop the indentation that came from nested components, outside code only. */
function tidyProse(prose: string): string {
  return prose
    .split(/(\u0001[^\u0002]*\u0002)/)
    .map((part, index) =>
      index % 2 === 1
        ? part.slice(1, -1)
        : decodeEntities(part)
            .replace(/\\([<>{}])/g, '$1')
            .replace(/[ \t]+(?=\n)/g, '')
            // Four spaces would turn a component's text into a code block. List items keep their indentation.
            .replace(index === 0 ? /(^|\n)[ \t]+(?![ \t]|[-*+] |\d+[.)] )/g : /(\n)[ \t]+(?![ \t]|[-*+] |\d+[.)] )/g, '$1'),
    )
    .join('');
}
