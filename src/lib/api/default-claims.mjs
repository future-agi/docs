/**
 * Every default a request field's description states, in the order it states them (page-request.mjs
 * compares the first with the backend and fails two of them as a pair).
 *
 * Wordings read: "Defaults to `x`", "Default: `x`", "default is x", and a value used when the field
 * is left out: "When omitted, `x` is used", "If not provided, it is `x`", "`x` is used when absent",
 * "Uses `x` if omitted", "falls back to `x` when not sent", "`x` by default", "By default, it is
 * `x`", "(default `x`)". A value is a code span, a quoted string,
 * true, false, null or a number; a code span that names a documented field ("When omitted, `personas`
 * is used") is a field, not a value.
 *
 * Launch-review finding (r4 docs r3 verify4, P3): next to "Defaults to `casual`", the sentence "When
 * omitted, `formal` is used." passed: only "Defaults to" wordings were read.
 */
const VALUE = String.raw`(\x60[^\x60]+\x60|"[^"]+"|'[^']+'|\btrue\b|\bfalse\b|\bnull\b|-?\d+(?:\.\d+)?)`;
const OMIT = String.raw`(?:omitted|absent|left\s+out|missing|unset|not\s+(?:sent|given|provided|set|passed|specified|supplied|included))`;
const WHEN = String.raw`(?:when|if)\s+(?:it\s+is\s+|it's\s+|this\s+(?:field\s+)?is\s+|the\s+field\s+is\s+|you\s+leave\s+it\s+out|)${OMIT}?`;
const USED = String.raw`(?:is|will\s+be|gets)\s+(?:used|assumed|applied|sent|stored|set|taken)`;
const SUBJECT = String.raw`(?:it\s+|the\s+(?:backend|server|endpoint|view|api|field)\s+)?`;

const WORDINGS = [
  String.raw`\bdefaults?\s*(?:to|is)\s+${VALUE}`,
  String.raw`\bdefault\s*:\s*${VALUE}`,
  // "When omitted, `x` is used", "If not provided, the default `x` is used"
  String.raw`\b${WHEN}\s*,?\s*(?:the\s+(?:default\s+)?(?:value\s+)?)?${VALUE}\s+${USED}`,
  // "`x` is used when omitted"
  String.raw`${VALUE}\s+${USED}\s+${WHEN}`,
  // "Uses `x` if omitted", "falls back to `x` when not sent"
  String.raw`\b(?:uses|assumes|falls?\s+back\s+to|becomes)\s+${VALUE}\s+${WHEN}`,
  // "If omitted, it is `x`", "When absent, the backend uses `x`", "If not sent, falls back to `x`"
  String.raw`\b${WHEN}\s*,?\s*${SUBJECT}(?:uses|assumes|falls?\s+back\s+to|is|becomes)\s+${VALUE}`,
  // "`x` by default", "Uses `x` by default", "By default, it is `x`", "(default `x`)"
  String.raw`${VALUE}\s+by\s+default\b`,
  String.raw`\bby\s+default\s*,?\s*${SUBJECT}(?:uses\s+|is\s+|becomes\s+)?${VALUE}`,
  String.raw`\(default\s+${VALUE}\)`,
].map((w) => new RegExp(w, 'gid'));
const OMITTED = new RegExp(String.raw`${OMIT}|leave\s+it\s+out|\bdefaults?\b`, 'i');

const bare = (v) => v.replace(/^[`"'](.*)[`"']$/, '$1');

/** The raw default values `text` states, in order; `names` holds the documented field names. */
export function statedDefaults(text, names = new Set()) {
  const found = new Map();
  for (const re of WORDINGS) {
    for (const m of String(text || '').matchAll(re)) {
      const at = m.indices[1][0];
      if (/^`/.test(m[1]) && names.has(bare(m[1]))) continue;
      // An "omitted" wording must say it is omitted (or name the default): WHEN's OMIT part is
      // optional only so that "if you leave it out" reads; a bare "when `x` is used" is not a default.
      if (!OMITTED.test(m[0])) continue;
      if (!found.has(at)) found.set(at, m[1]);
    }
  }
  return [...found.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}
