/**
 * @module omega/lib/mermaid
 *
 * Omega's site draws its diagrams with its own renderer (docs/public-docs/site/diagram/),
 * which reads a Mermaid-like flowchart dialect. This site hands the source to mermaid@11
 * in the browser, which is stricter in two ways the Omega source runs into:
 *
 * - `call` and `graph` are keywords to mermaid (`click x call fn()`, `graph TD`), so a
 *   node with one of those ids stops the parse ("Parse error ... Expecting 'SEMI'").
 *   They are renamed (`call_`, `graph_`) wherever they are an id, never inside a label.
 * - A quoted label that opens with a backtick is a mermaid "markdown string" and must
 *   close with one ("`createMemoryRecord`: id and timestamps" is a lexical error), and
 *   elsewhere the backticks show literally. Omega uses them for code; mermaid has no
 *   code style in labels, so backticks inside labels are dropped.
 *
 * Only flowcharts (`flowchart` / `graph`) are touched; other diagram types pass through.
 */

const RESERVED_IDS = new Set(['call', 'graph']);
const OPEN = { '[': ']', '(': ')', '{': '}' };

/** One flowchart line with reserved ids renamed and backticks removed from labels. */
function fixLine(line) {
  let out = '';
  const stack = [];
  let quote = false;
  let pipe = false;
  for (let index = 0; index < line.length; ) {
    const char = line[index];
    const inLabel = quote || pipe || stack.length > 0;
    if (char === '"') {
      quote = !quote;
      out += char;
      index += 1;
      continue;
    }
    if (inLabel) {
      if (!quote && char === '|' && stack.length === 0) pipe = false;
      else if (!quote && OPEN[char]) stack.push(OPEN[char]);
      else if (!quote && stack.length > 0 && char === stack[stack.length - 1]) stack.pop();
      if (char !== '`') out += char;
      index += 1;
      continue;
    }
    if (char === '|') {
      pipe = true;
      out += char;
      index += 1;
      continue;
    }
    if (OPEN[char]) {
      stack.push(OPEN[char]);
      out += char;
      index += 1;
      continue;
    }
    const word = /^[A-Za-z_]\w*/.exec(line.slice(index));
    if (word && !/\w/.test(line[index - 1] ?? '')) {
      out += RESERVED_IDS.has(word[0]) ? `${word[0]}_` : word[0];
      index += word[0].length;
      continue;
    }
    out += char;
    index += 1;
  }
  return out;
}

/** The chart source with the fixes above applied (a no-op for anything but a flowchart). */
export function mermaidCompat(chart) {
  const lines = chart.split('\n');
  const first = lines.findIndex((line) => line.trim() !== '' && !line.trim().startsWith('%%'));
  if (first < 0 || !/^\s*(flowchart|graph)\b/.test(lines[first])) return chart;
  return lines.map((line, index) => (index <= first || line.trim().startsWith('%%') ? line : fixLine(line))).join('\n');
}

/**
 * Omega's diagram renderer colours four node classes itself (`class A,B ok`, `A:::warn`):
 * ok (a check passed, green), warn (a failure path, amber), accent (the step a diagram is
 * about) and muted (context). Its charts use them without a `classDef`, which mermaid needs,
 * so without these a chart loses its colouring. Colours suit the site's dark mermaid theme.
 */
const OMEGA_CLASSES = {
  ok: 'fill:#12301f,stroke:#3fb950,color:#e6edf3',
  warn: 'fill:#3a2a0a,stroke:#d29922,color:#e6edf3',
  accent: 'fill:#1c2a4a,stroke:#58a6ff,color:#e6edf3',
  muted: 'fill:#1f2328,stroke:#6e7681,color:#9da7b3,stroke-dasharray:4 3'
};

const isFlowchart = (lines) => {
  const first = lines.find((line) => line.trim() !== '' && !line.trim().startsWith('%%'));
  return Boolean(first && /^\s*(flowchart|graph)\b/.test(first));
};

/** The chart with a `classDef` for each of Omega's classes it uses but does not define. */
export function withOmegaClasses(chart) {
  const lines = chart.split('\n');
  if (!isFlowchart(lines)) return { chart, added: 0 };
  const used = new Set();
  for (const line of lines) {
    const statement = /^\s*class\s+\S+\s+([\w-]+)\s*;?\s*$/.exec(line);
    if (statement) used.add(statement[1]);
    for (const match of line.matchAll(/:::([\w-]+)/g)) used.add(match[1]);
  }
  const defined = new Set(lines.map((line) => /^\s*classDef\s+([\w-]+)/.exec(line)?.[1]).filter(Boolean));
  const missing = Object.keys(OMEGA_CLASSES).filter((name) => used.has(name) && !defined.has(name));
  if (missing.length === 0) return { chart, added: 0 };
  const indent = /^(\s*)/.exec(lines.find((line, index) => index > 0 && line.trim() !== '') ?? '')[1] || '  ';
  return { chart: [...lines, ...missing.map((name) => `${indent}classDef ${name} ${OMEGA_CLASSES[name]}`)].join('\n'), added: missing.length };
}

/**
 * The chart with `accTitle:` set to `title` (the fence's `title="…"`, which Omega uses as the
 * diagram's accessible name), right after the diagram type line, unless it has one.
 */
export function withAccessibleTitle(chart, title) {
  const text = String(title ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return chart;
  const lines = chart.split('\n');
  if (lines.some((line) => /^\s*accTitle\s*:/.test(line))) return chart;
  const header = lines.findIndex((line) => line.trim() !== '' && !line.trim().startsWith('%%'));
  if (header < 0) return chart;
  const indent = /^(\s*)/.exec(lines[header + 1] ?? '')[1] || '  ';
  return [...lines.slice(0, header + 1), `${indent}accTitle: ${text}`, ...lines.slice(header + 1)].join('\n');
}
