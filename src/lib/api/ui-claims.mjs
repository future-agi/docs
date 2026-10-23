/**
 * Sentences on API pages that describe the product's user interface (the dashboard, a tab, a panel,
 * a button, a link into app.futureagi.com). The API checks read backend code, not frontend code, so
 * such a sentence is a claim nothing else verifies. Each one must match a `uiClaims` entry in
 * src/data/api/backend-evidence.json that cites the frontend code it describes: a file under
 * frontend/ and a string that must occur in it (a backend .py file may be cited with a symbol, as
 * elsewhere in the evidence). `api-contract-check --git <future-agi>` re-reads every needle.
 *
 * What is read: the frontmatter title and description, the prose, headings, table rows, the text
 * inside components (ParamField, ResponseField, Note, ...), the Try it parameter descriptions, and
 * every string prop a reader sees (a title="..." on one line or across lines). Identifier props
 * (body, name, type, method, endpoint, href, ...) are not prose. What is not read: fenced code
 * blocks, `code spans` (identifiers such as `visible_ui`), import lines, and the request and response
 * example props (requestBody, responseExample), which are sample data.
 *
 * A UI sentence is one with a UI word (dashboard, button, tab, ...) or a UI shape: a capitalised name
 * before a UI noun ("the Labels page", "the Personas view", "the Multilingual toggle"), a menu path
 * ("Settings > API Keys"), "the app" or "the Future AGI app", "Settings" past a sentence's first
 * word, or a toggle, chip or card. Lower-case "page" (pagination), "settings" (a settings object) and
 * "form data" are not.
 *
 * Launch-review finding (r4 docs r3 verify2, P2): updatepersona and createpersona said "The dashboard
 * offers ..." ten times with the backend's reference lists, which the dashboard does not show. The
 * class fix found a second one on 144 pages: "find and manage your API keys in the Dashboard under
 * Settings". The Keys page is /dashboard/keys, a sidebar item for Owners and Admins; the Settings
 * navigation has no API key item (the profile menu's "API Keys" link is commented out, and the
 * /dashboard/settings/api_keys route it pointed to opens only for the organization Owner).
 *
 * Launch-review finding (r4 docs r3 verify3, P2): 9 of 9 edge plants passed. "Find and manage your API
 * keys under Settings > API Keys" (the false sentence without "Dashboard"), "the Analytics page of the
 * app", "the Personas view", "the Multilingual toggle on the persona form", "chips on the persona
 * card", "Matches the Edit Persona page", "as on the Labels page" and "Keys live under Settings in the
 * Future AGI app" named no UI word; an `<ApiCollapsible title="... dashboard ... drawer ...">` on one
 * line was blanked with its tag.
 */
import { pythonSymbolSource } from './python-source.mjs';

export const UI_WORD = /\b(?:dashboard|UI|user interface|interface|front[- ]?end|console(?!\.\w)|panel|screen|button|side ?bar|drawer|tab|menu|click(?:s|ed|ing)?|web app|in-app|modal|dialog|drop-?down|check ?box|toggle[sd]?|chips?|cards?)\b|app\.futureagi\.com/i;

// UI shapes without a UI word (case matters, so these are not /i).
const UI_NOUN = String.raw`(?:page|view|form|toggle|switch|card|tab|screen|panel|table|grid|chip|button|menu|drawer|dialog|modal|picker|selector|wizard|editor|sidebar)s?`;
// A capitalised name before a UI noun: "the Labels page", "the Edit Persona page", "the Personas view".
const NAMED_UI = new RegExp(String.raw`\b((?:[A-Z][\w-]*\s+)*[A-Z][\w-]*)\s+${UI_NOUN}\b`, 'g');
// A sentence's first word is capitalised anyway: "The page this response holds", "One page of
// personas", "Current page number", "The view does not ..." name no screen.
const STARTERS = /^(?:The|A|An|One|Each|Every|This|That|These|Those|Current|Next|Previous|First|Last|Any|No|Its|Their|Your|Our|Which|What|Per|Same|Whole|Full|Single|Supports|Returns|Zero-[\w-]+|One-[\w-]+)$/;
function namedUi(bare) {
  for (const m of bare.matchAll(NAMED_UI)) {
    const words = m[1].split(/\s+/);
    if (m.index === 0 && words.length === 1 && STARTERS.test(words[0])) continue;
    // A data type or acronym is not a screen: "a JSON list", "the UUID list", "The JSON form".
    const name = words.filter((w) => !STARTERS.test(w));
    if (name.length && name.every((w) => /^[A-Z0-9]{2,}s?$/.test(w))) continue;
    return m[0];
  }
  return null;
}

export const UI_SHAPES = [
  // a menu path: "Settings > API Keys", "Profile › Keys"
  /\b[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*\s*(?:>|›|→|»)\s*[A-Z]/,
  // the product itself: "the app", "the Future AGI app", "our app", "in the product"
  /\b(?:the|our|Future AGI|web|mobile|desktop)\s+(?:app|product)\b(?!\s+of\b)/i,
  // "the persona page", "use the settings view", "from the labels screen" (not the next page of results)
  new RegExp(String.raw`\b[Tt]he\s+(?!(?:next|previous|prev|first|last|same|current|following|given|requested|results?|response|whole|entire|final|initial|default|paginated|single|one|other|materialized|database)\b)[a-z][\w-]*(?:\s+[a-z][\w-]*)?\s+(?:page|view|screen|form|tab)s?\b`),
  // Future AGI as a place: "Edit it in Future AGI" (not "Future AGI Cloud", the deployment, or its API)
  /\b(?:in|on|inside|within|from)\s+(?:the\s+)?Future AGI\b(?!\s+(?:Cloud|API|SDK|platform|backend|server|REST)\b)/,
  // a named list after "the": "The Personas list shows" (not "Comma-separated list of", "the JSON list")
  /\b[Tt]he\s+(?![A-Z0-9]{2,}s?\b)[A-Z][a-z][\w-]*(?:\s+[A-Z][\w-]*)*\s+lists?\b/,
  // the settings area of an account: "in your account settings", "workspace settings"
  /\b(?:account|profile|user|workspace|organization|org|team)\s+settings\b/i,
];

/** The UI word or shape a sentence (code spans masked) names, or null. */
export function uiWordOf(bare) {
  const w = UI_WORD.exec(bare);
  if (w) return w[0];
  const named = namedUi(bare);
  if (named) return named.trim();
  for (const re of UI_SHAPES) {
    const m = re.exec(bare);
    if (m) return m[0].trim();
  }
  // "Settings" past the first word (a sentence that starts with it may be a heading or a field name)
  const settings = /\S\s+(Settings)\b/.exec(bare);
  return settings ? settings[1] : null;
}

// Props whose values are identifiers, URLs or numbers, not prose.
const IDENTIFIER_PROPS = new Set(['body', 'query', 'path', 'name', 'type', 'method', 'endpoint', 'header', 'default', 'href', 'src', 'id', 'class', 'className', 'baseUrl', 'status', 'statusText', 'responseStatus', 'responseStatusText', 'lang', 'language', 'icon', 'kind', 'contentType', 'slug', 'cols', 'size', 'color', 'variant']);
const STRING_PROP = /(?<![\w-])([A-Za-z][\w-]*)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')/g;

/** The prose a reader sees in a tag's attribute text: each non-identifier string prop, as a sentence. */
function propProse(attrs) {
  return [...String(attrs).matchAll(STRING_PROP)]
    .filter((m) => !IDENTIFIER_PROPS.has(m[1]))
    .map((m) => (m[2] ?? m[3]).trim())
    .filter(Boolean)
    .map((v) => (/[.!?]$/.test(v) ? v : `${v}.`))
    .join(' ');
}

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
    // A tag keeps the prose of its string props (title="..."); a line of a tag that spans lines
    // (`  title="..."`) is only props.
    if (/^\s*(?:[A-Za-z][\w-]*\s*=\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\{[^}]*\})\s*)+\/?>?\s*$/.test(l)) l = propProse(l);
    l = visibleText(l.replace(/<\/?([A-Za-z][\w.]*)([^>]*)>/g, (_, tag, attrs) => ` ${propProse(attrs)} `).replace(/^\s*#+\s*/, ''));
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
      const word = uiWordOf(bare);
      if (word) out.push({ line, sentence, word });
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
