/**
 * What a ledger sentence's words commit it to, checked against its citations (truth-ledger.mjs checks
 * the entry's shape; the gate re-reads each token under --git):
 *
 *   - A gloss (basis "gloss": the sentence only names what a field is, cited to the line that declares
 *     or reads it) states no unit, no bound or range, no number, no format and nothing about whether
 *     a value may be empty, null or left out (CLAIMS below). Those are behaviour: such an entry is
 *     reviewed against the code that computes or validates the value (basis "reviewed", with that
 *     code cited), or the words go.
 *   - A sentence that states a unit (UNITS below), whatever its basis, cites a token that carries the
 *     unit: a name, a help text or a conversion (`response_time_ms`, `duration_seconds`, `/ 1000`,
 *     `* 100`, `cost_cents`). A token that only reads the value (`float(metrics.get("avg_response"))`)
 *     proves no unit. A token that carries two units is a conversion (`round(response_time_ms / 1000,
 *     3)`, "Convert response_time_ms to seconds") and proves only the unit it converts to (`to`
 *     below); when it names no target it proves neither, and another citation must carry the unit.
 *
 *   - A sentence that states a requirement (REQUIREMENT below: "must", "is required", "required when",
 *     "requires `x`", "is refused", "rejects", "at least one of"; a negated one, "does not require",
 *     "not refused", states none) cites, at every location, a token that enforces something (ENFORCES:
 *     a raise, a ValidationError, an error response or a 4xx status, a strict serializer,
 *     required=True, a min/max or allow_*=False, an error message, a uniqueness constraint,
 *     a lookup that fails, `if not`, a comparison, `.exists()`). A token that only computes a value
 *     enforces nothing.
 *
 * Words inside code spans are names, not claims, and are not read; a literal in a code span (`null`,
 * `None`, `true`, `false`, a number) is read as its word, so "or `null`" is a nullability claim.
 *
 * Launch review (DOCS-API-SWEEP fix-round verify, 2026-10-23, finding 1, P2): getkpis said "Average
 * response time in seconds" and "Average agent latency in seconds" for ROUND(AVG(response_time_ms))
 * and ROUND(AVG(avg_agent_latency_ms)), and updatepersona said "Non-empty description" for a
 * ModelSerializer over TextField(blank=True, null=True). All three were glosses whose token named the
 * field, not its unit or its constraint, and the migration's triage split had no unit or emptiness
 * word, so none was reviewed as behaviour.
 *
 * Launch review (DOCS-API-SWEEP verify after ruling 105, 2026-10-23, finding 2, P2): eval-task-
 * aggregations said "At least one of `eval_aggregation` or `span_aggregation` must be `true`", cited
 * only to `is_aggregation = attrs["eval_aggregation"] or attrs["span_aggregation"]`, which computes a
 * flag and refuses nothing; no code requires it. The requirement rule found two more such texts:
 * "Must be a positive integer" for a paginator `limit` (DRF falls back to the page size), and
 * requirement sentences cited to the query that builds the valid set, not to the check.
 */

// `proof`: the token names the unit or converts to it. `to`: the token converts to the unit (an
// operator or "to/in/as <unit>"), read only when the token carries more than one unit. A unit word
// inside another's ("milliseconds", "percentage") is not that unit.
const into = (words) => new RegExp(`\\b(?:to|into|in|as)\\s+(?:${words})\\b`, 'i');
export const UNITS = Object.freeze([
  { unit: 'milliseconds', word: /\bmilliseconds?\b|\bms\b/i, proof: /_ms\b|\bms\b|millisecond|\*\s*1000\b|\b1000\s*\*/i, to: /\*\s*1000\b|\b1000\s*\*|\b(?:to|into|in|as)\s+(?:milliseconds?|ms)\b/i },
  // "second" and "min" alone are not units ("the second annotator", "Min `1`"): a unit is plural or "per".
  { unit: 'seconds', word: /\bseconds\b|\bsecs?\b|\bper second\b/i, proof: /(?<!milli)seconds?|_secs?\b|\bsecs?\b|\/\s*1000(?:\.0)?\b|total_seconds|\btime\.time\(\)/i, to: /\/\s*1000(?:\.0)?\b|total_seconds|\b(?:to|into|in|as)\s+seconds\b/i },
  { unit: 'minutes', word: /\bminutes\b|\bmins\b|\bper minute\b/i, proof: /minute|_mins?\b|\bmins\b|[*/]\s*60\b|wpm\b/i, to: /\/\s*60\b|\b(?:to|into|in|as|per)\s+minutes?\b/i },
  { unit: 'hours', word: /\bhours\b|\bhrs\b|\bper hour\b/i, proof: /hour|_hrs?\b|3600/i, to: /\/\s*3600\b|\b(?:to|into|in|as|per)\s+hours?\b/i },
  { unit: 'days', word: /\bdays\b|\bper day\b/i, proof: /\bdays?\b|_days?\b/i, to: into('days') },
  // A value printed as "{x}%" marks a percent too.
  { unit: 'percent', word: /\bpercent(?:age)?s?\b|%/i, proof: /percent|_pct\b|\*\s*100\b|\b100\s*\*|\/\s*100\b|\}%/i, to: /\*\s*100\b|\b100\s*\*|\}%|\b(?:to|into|in|as)\s+(?:a\s+)?percent(?:age)?\b/i },
  { unit: 'cents', word: /\bcents?\b/i, proof: /\bcents?\b|_cents?\b/i, to: into('cents') },
  { unit: 'bytes', word: /\b(?:bytes?|kilobytes?|megabytes?|[KMG]i?B)\b/, proof: /byte|_[kmg]b\b|\b[KMG]i?B\b|1024/i, to: /\/\s*1024\b|\b(?:to|into|in|as)\s+(?:bytes|kilobytes|megabytes|[KMG]i?B)\b/i },
]);

/** Whether a cited token carries unit `u`: it names the unit, or it converts to it (see the header). */
export function tokenProves(u, token) {
  const t = String(token || '');
  if (!u.proof.test(t)) return false;
  return UNITS.filter((x) => x.proof.test(t)).length === 1 || u.to.test(t);
}

/** Words a gloss may not carry: [name, regex] (a unit is one of UNITS). */
export const CLAIMS = Object.freeze([
  ['a bound or range', /\b(?:at (?:most|least)|up to|max(?:imum)?|min(?:imum)?|range|limit(?:ed|s)?|cap(?:ped)?|no more than|fewer than|less than|greater than|more than)\b/i],
  ['a number', /\d/],
  ['a format', /\b(?:ISO|UTC|RFC|epoch|Unix time)\b/i],
  ['whether it may be empty, null or left out', /\b(?:null|nullable|none|empty|non-empty|blank|optional|required|omitted|missing|if (?:set|any|present|given|configured|applicable|available|known))\b/i],
]);

// A requirement claim, and its negations (which claim no requirement).
export const REQUIREMENT = /\bmust\b|\b(?:is|are|be)\s+(?:also\s+)?required\b|\brequired\s+(?:when|if|for|unless|with|in)\b|^required\b|\brequires?\s+(?:`|a\b|an\b|the\b|both\b|at\b|one\b|every\b|each\b)|\b(?:is|are)\s+(?:refused|rejected)\b|\brejects?\b|\brefuses?\b|\bat least one of\b|\bneeds?\s+(?:`|a\b|an\b|the\b)/i;
const NEGATED = /\b(?:does|do|did)\s+not\s+(?:require|refuse|reject|need)\b|\bnot\s+(?:be\s+)?(?:required|refused|rejected)\b|\bwithout\s+requiring\b/gi;
export const ENFORCES = Object.freeze([
  /\braise\b/, /ValidationError/, /is_valid\(\s*raise_exception\s*=\s*True/,
  /\b(?:bad_request|forbidden_response|not_found|error_response|custom_error_response|validation_error_response|unprocessable\w*|conflict\w*|payment_required\w*|too_large\w*)\b/,
  /HTTP_4\d\d|status(?:_code)?\s*=\s*4\d\d|\b(?:status|code|answers?|returns?)\D{0,12}4\d\d\b/i,
  /\brequired\s*=\s*True\b/, /\b(?:min|max)_(?:length|value)\s*=/, /\ballow_(?:null|blank|empty)\s*=\s*False\b/,
  // A strict serializer refuses unknown keys. A bare field declaration (`x = serializers.BooleanField(`)
  // enforces nothing the token shows: cite the line with required=True, min_length or the validator.
  /\bStrict\w*Serializer\b/,
  /["'][^"']*\b(?:required|requires?|must|invalid|not allowed|cannot|can't|only|at least|exceed\w*|unknown|not found|does not|already|duplicate|exists?)\b[^"']*["']?/i,
  /get_error_message\(|objects\.get\(/, /\bunique/i,
  /get_object_or_404|DoesNotExist|PermissionDenied|NotFound|NotAuthenticated|AuthenticationFailed|APIException|FeatureUnavailable|check_ee_\w+/,
  /\bif\s+not\b|\bif\b[^\n]*(?:\bnot in\b|\bis None\b|[!=]=|[<>]=?)/, /\bassert\b/, /\.exists\(\)/,
  /\bchoices\s*=/,
]);

/** Whether a sentence states a requirement (outside code spans, negations aside). */
export const statesRequirement = (text) => REQUIREMENT.test(String(text).replace(/`[^`]*`/g, '`x`').replace(NEGATED, ' '));
/** Whether a cited token enforces something (see the header). */
export const tokenEnforces = (token) => ENFORCES.some((re) => re.test(String(token || '')));

const plain = (text) => String(text).replace(/`([^`]*)`/g, (_, t) => (/^(?:null|None|true|false|-?\d[\d.,]*)$/.test(t.trim()) ? ` ${t.trim()} ` : ' '));

/** The units a sentence states: [UNITS entry]. */
export const statedUnits = (text) => UNITS.filter((u) => u.word.test(plain(text)));

/** What a gloss's words claim beyond naming a field: [name]. */
export function glossClaims(text) {
  const t = plain(text);
  return [...statedUnits(text).map((u) => `a unit (${u.unit})`), ...CLAIMS.filter(([, re]) => re.test(t)).map(([name]) => name)];
}

/** Problems with the ledger's claims: a gloss that states behaviour, a unit no citation carries. */
export function checkClaimWords(ledger, file = 'docs-truth/sentences.json') {
  const out = [];
  for (const [key, e] of Object.entries(ledger?.sentences || {})) {
    if (typeof e?.text !== 'string') continue;
    const where = `${file}: ${key.slice(0, 12)} "${e.text.slice(0, 70)}"`;
    if (e.basis === 'gloss') {
      const claims = glossClaims(e.text);
      if (claims.length) out.push(`${where}: a gloss only names what a field is; this states ${claims.join(', ')}, so review it against the code that computes or checks the value and cite that code (basis "reviewed"), or say less`);
    }
    if (e.basis !== 'gloss' && statesRequirement(e.text)) {
      for (const loc of e.at || []) {
        const tokens = (e.cite || []).filter((c) => !c?.at || c.at.includes(loc)).map((c) => String(c?.token || ''));
        if (!tokens.some(tokenEnforces)) out.push(`${where} at ${loc}: states a requirement, and no citation's token enforces one (cite the check that refuses the request: the raise, the error response, the validator or the serializer field; a line that only computes a value proves no requirement)`);
      }
    }
    for (const u of statedUnits(e.text)) {
      for (const loc of e.at || []) {
        const tokens = (e.cite || []).filter((c) => !c?.at || c.at.includes(loc)).map((c) => String(c?.token || ''));
        if (!tokens.some((t) => tokenProves(u, t))) out.push(`${where} at ${loc}: states ${u.unit}, and no citation's token carries it (cite the line that names the unit or converts to it; a token that converts from it to another unit proves the other)`);
      }
    }
  }
  return out;
}
