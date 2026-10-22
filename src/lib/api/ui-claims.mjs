/**
 * Sentences on API pages that describe the product's user interface (the dashboard, a tab, a panel,
 * a button, a link into app.futureagi.com). The API checks read backend code, not frontend code, so
 * such a sentence is a claim nothing else verifies. Each one must match a `uiClaims` entry in
 * src/data/api/backend-evidence.json that cites the frontend code it describes: a file under
 * frontend/ and a string that must occur in it (a backend .py file may be cited with a symbol, as
 * elsewhere in the evidence). `api-contract-check --git <future-agi>` re-reads every needle.
 *
 * What is read: the frontmatter title and description, the prose, headings, table rows, and the
 * text inside components (ParamField, ResponseField, Note, ...), including the Try it parameter
 * descriptions. What is not: fenced code blocks, `code spans` (identifiers such as `visible_ui`),
 * import lines, and the request and response example props (requestBody, responseExample), which
 * are sample data.
 *
 * Launch-review finding (r4 docs r3 verify2, P2): updatepersona and createpersona said "The dashboard
 * offers ..." ten times with the backend's reference lists, which the dashboard does not show. The
 * class fix found a second one on 144 pages: "find and manage your API keys in the Dashboard under
 * Settings". The Keys page is /dashboard/keys, a sidebar item for Owners and Admins; the Settings
 * area has no API key item (the profile menu's "API Keys" link is commented out).
 */
import { pythonSymbolSource } from './python-source.mjs';

export const UI_WORD = /\b(?:dashboard|UI|user interface|interface|front[- ]?end|console(?!\.\w)|panel|screen|button|side ?bar|drawer|tab|menu|click(?:s|ed|ing)?|web app|in-app|modal|dialog|drop-?down|check ?box)\b|app\.futureagi\.com/i;

const EXAMPLE_PROPS = ['requestBody', 'responseExample', 'responseExamples', 'requestExample', 'example'];

/** The end index (exclusive) of the balanced {...} or [...] that opens at `start`, skipping strings. */
function balancedEnd(text, start) {
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let quote = null;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === open) depth++;
    else if (ch === close && --depth === 0) return i + 1;
  }
  return text.length;
}

/** `text` with the example props (`requestBody={{...}}`), whose values are sample data, blanked. */
function withoutExampleProps(text, blank) {
  let out = text;
  for (const prop of EXAMPLE_PROPS) {
    const re = new RegExp(String.raw`\b${prop}\s*=\s*\{`, 'g');
    let m;
    while ((m = re.exec(out))) {
      const end = balancedEnd(out, m.index + m[0].length - 1);
      out = out.slice(0, m.index) + blank(out.slice(m.index, end)) + out.slice(end);
      re.lastIndex = end;
    }
  }
  return out;
}

/**
 * The visible text blocks of an MDX page: [{ line, text }], one per source line, with markdown
 * links written `text (url)` and JSX tags removed. Code spans are kept (they are part of the
 * sentence); uiSentences masks them before looking for UI words.
 */
export function visibleLines(source) {
  let text = String(source || '');
  // Frontmatter: keep the title and description values on their own lines, blank the rest, so
  // every line number stays the source's.
  const fm = /^---\n[\s\S]*?\n---(?:\n|$)/.exec(text);
  if (fm) {
    const head = fm[0].split('\n').map((l) => (/^(?:title|description)\s*:/.test(l)
      ? l.replace(/^\w+\s*:\s*/, '').replace(/^(["'])(.*)\1$/, '$2') : '')).join('\n');
    text = head + text.slice(fm[0].length);
  }
  const blank = (m) => m.replace(/[^\n]/g, ' ');
  text = text.replace(/```[\s\S]*?(?:```|$)/g, blank);
  text = text.replace(/^\s*(?:import|export)\s.*$/gm, '');
  text = withoutExampleProps(text, blank);
  const out = [];
  text.split('\n').forEach((raw, i) => {
    let l = raw;
    // Try it parameter descriptions: keep only the description strings of the parameters prop.
    if (/^\s*(?:parameters=\{\[)?\s*\{\s*"?name"?\s*:/.test(l)) {
      l = [...l.matchAll(/"?description"?\s*:\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join(' ');
    }
    l = visibleText(l.replace(/<\/?[A-Za-z][^>]*>/g, ' ').replace(/^\s*#+\s*/, ''));
    if (l) out.push({ line: i + 1, text: l });
  });
  return out;
}

/** Markdown as it reads: links written `text (url)`, no emphasis markers, whitespace collapsed. */
export const visibleText = (s) => String(s || '')
  .replace(/\[([^\]]*)\]\(([^)\s]*)\)/g, '$1 ($2)')
  .replace(/\*\*|__/g, '')
  .replace(/\s+/g, ' ')
  .trim();

/** A sentence for comparison: as it reads, without a trailing full stop. */
export const normaliseSentence = (s) => visibleText(s).replace(/[.;:]$/, '');

/** The sentences of a line, split outside code spans and outside URLs. */
function splitSentences(line) {
  const spans = [];
  const masked = line.replace(/`[^`]*`|\(https?:[^)]*\)/g, (m) => `\u0000${spans.push(m) - 1}\u0000`);
  return masked.split(/(?<=[.;!?])\s+(?=[A-Z`(\u0000])|\s+[—]\s+/)
    .map((s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => spans[Number(i)]))
    .map(normaliseSentence).filter(Boolean);
}

/** The sentences of a page that name the user interface: [{ line, sentence, word }]. */
export function uiSentences(source) {
  const out = [];
  for (const { line, text } of visibleLines(source)) {
    for (const sentence of splitSentences(text)) {
      const bare = sentence.replace(/`[^`]*`/g, ' ');
      const m = UI_WORD.exec(bare);
      if (m) out.push({ line, sentence, word: m[0] });
    }
  }
  return out;
}

/** Problems with one proof of a ui claim: `{ file, needle }`, plus `symbol` for a .py file. */
function proofProblems(where, proof, readFile) {
  if (!proof?.file || !proof?.needle) return [`${where}: a proof needs file and needle`];
  if (/\.py$/.test(proof.file) && !proof.symbol) return [`${where}: a proof in a .py file needs its symbol`];
  if (!readFile) return [];
  let text;
  try { text = readFile(proof.file); } catch { return [`${where}: ${proof.file} is not in the backend`]; }
  const src = proof.symbol ? pythonSymbolSource(text, proof.symbol) : text;
  if (src === null) return [`${where}: ${proof.symbol} is not in ${proof.file}`];
  return src.includes(proof.needle) ? [] : [`${where}: ${proof.file}${proof.symbol ? ` ${proof.symbol}` : ''} no longer contains ${JSON.stringify(proof.needle)}`];
}

/**
 * Problems: every UI sentence on `pages` ([{ rel, source }]) must equal the `text` of a claim in
 * `claims` (evidence.uiClaims); every claim needs a why and a proof, is used by some page, and its
 * proofs are re-read when `readFile` is given.
 */
export function checkUiClaims(pages, claims = [], readFile = null, file = 'src/data/api/backend-evidence.json') {
  const out = [];
  const byText = new Map();
  (Array.isArray(claims) ? claims : []).forEach((c, i) => {
    const where = `${file}: uiClaims[${i}]`;
    if (!c?.text) { out.push(`${where}: no text`); return; }
    if (!c.why) out.push(`${where}: no why`);
    if (!Array.isArray(c.proof) || !c.proof.length) out.push(`${where}: no proof`);
    else c.proof.forEach((p, j) => out.push(...proofProblems(`${where} proof ${j}`, p, readFile)));
    byText.set(normaliseSentence(c.text), { claim: c, used: 0 });
  });
  for (const pg of pages) {
    for (const s of uiSentences(pg.source)) {
      const hit = byText.get(s.sentence);
      if (hit) { hit.used++; continue; }
      out.push(`${pg.rel}:${s.line}: "${s.sentence.slice(0, 120)}" describes the user interface ("${s.word}"); cite the frontend code in uiClaims (${file}) or say what the API does`);
    }
  }
  for (const [text, { used }] of byText) if (!used) out.push(`${file}: uiClaims "${text.slice(0, 60)}" is on no API page`);
  return out;
}
