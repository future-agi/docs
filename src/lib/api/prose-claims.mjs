/**
 * What an API page's prose says about request values, compared with the backend: the values listed
 * for a field the backend restricts, the ranges the prose states, the Try it sample against those
 * ranges, and code-cited rules (src/data/api/backend-evidence.json `claims`) that OpenAPI cannot
 * express. Pure: request-compare.mjs calls these with the page (page-request.mjs) and the backend
 * request shape after the evidence claims are applied.
 *
 * Launch-review findings (r2 verify3, P3): adding `replace` to assign-items' action list, or `loud`
 * to createpersona's tone values, passed, because only a sentence that starts "Values:" was read and
 * tone's values are enforced by a validate_tone method the swagger does not show; a paraphrase of the
 * select_all exclusion claim passed; and an add-empty-rows sample of num_rows 500 passed although
 * the page and validate_num_rows cap it at 100. fetchassistantfromprovider listed `livekit`, which
 * the provider ChoiceField refuses, in a "supported values include" sentence.
 */
const UNQUOTE = (t) => t.replace(/^(["'])(.*)\1$/, '$2');
const LITERALS = new Set(['true', 'false', 'null']);

/** The sentences of a description, split outside `code spans` (so `1.0` stays whole). */
export function sentences(text) {
  const spans = [];
  const masked = String(text || '').replace(/`[^`]*`/g, (m) => `\u0000${spans.push(m) - 1}\u0000`);
  return masked.split(/[.;!?](?:\s|$)/).map((s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => spans[Number(i)]));
}

/** The backend enum of a request shape: the field's own, or its array items'. */
export const enumOf = (shape) => (Array.isArray(shape?.enum) ? shape.enum : Array.isArray(shape?.items?.enum) ? shape.items.enum : null);

/**
 * Values the page lists for a field the backend restricts that the backend refuses. In each sentence
 * of the field's description that names at least one backend value, every other `token` must be a
 * backend value too, unless it names a field the page documents (`scenario_ids`) or is a literal.
 * `shapeOf(field)` returns the backend shape of the field, or null.
 */
export function compareEnumTokens(fields, shapeOf, names) {
  const out = [];
  for (const field of fields || []) {
    const values = enumOf(shapeOf(field));
    if (!values) continue;
    const allowed = new Set(values.map(String));
    for (const s of sentences(field.description)) {
      const tokens = [...s.matchAll(/`([^`]+)`/g)].map((m) => UNQUOTE(m[1].trim()));
      if (!tokens.some((t) => allowed.has(t))) continue;
      const bad = tokens.filter((t) => !allowed.has(t) && !LITERALS.has(t) && !names.has(t) && !names.has(t.split('.')[0]));
      if (bad.length) out.push(`${field.kind} field ${field.path}: lists ${bad.map((t) => `\`${t}\``).join(', ')}, which the backend refuses (it accepts ${values.join(', ')})`);
    }
  }
  return out;
}

const NUM = String.raw`\x60?(-?\d+(?:\.\d+)?)(?!\d)\x60?`;
const RANGE = [
  new RegExp(String.raw`\bbetween\s+${NUM}\s+and\s+${NUM}`, 'i'),
  new RegExp(String.raw`${NUM}\s*(?:–|—|-|to)\s*${NUM}`, 'i'),
];

/** The range a field's prose states: { minimum, maximum } (either may be missing), or null. */
export function proseRange(text) {
  const t = String(text || '');
  for (const re of RANGE) {
    const m = re.exec(t);
    if (m) return { minimum: Number(m[1]), maximum: Number(m[2]) };
  }
  const out = {};
  const min = new RegExp(String.raw`\b(?:min(?:imum)?|at\s+least)\s*:?\s*${NUM}`, 'i').exec(t);
  const max = new RegExp(String.raw`\b(?:max(?:imum)?|at\s+most|up\s+to|cannot\s+exceed)\s*:?\s*${NUM}(?!\s*(?:characters|chars|items|per|MB|KB|GB))`, 'i').exec(t);
  if (min) out.minimum = Number(min[1]);
  if (max) out.maximum = Number(max[1]);
  return Object.keys(out).length ? out : null;
}

/**
 * Every bound the prose states, not only the first: { minimum: [n], maximum: [n] }. Launch review
 * (r4 docs r3 verify3, P3): list-labels' limit said "1 to 500" and then "Maximum `1000`"; only the
 * first range was read.
 */
export function proseBounds(text) {
  const t = String(text || '');
  const out = { minimum: [], maximum: [] };
  for (const re of RANGE) {
    for (const m of t.matchAll(new RegExp(re.source, 'gi'))) { out.minimum.push(Number(m[1])); out.maximum.push(Number(m[2])); }
  }
  for (const m of t.matchAll(new RegExp(String.raw`\b(?:min(?:imum)?|at\s+least)\s*:?\s*${NUM}`, 'gi'))) out.minimum.push(Number(m[1]));
  for (const m of t.matchAll(new RegExp(String.raw`\b(?:max(?:imum)?|at\s+most|up\s+to|cannot\s+exceed)\s*:?\s*${NUM}(?!\s*(?:characters|chars|items|per|MB|KB|GB))`, 'gi'))) out.maximum.push(Number(m[1]));
  return out;
}

/** Problems: each stated bound against the backend's, and two different values for one bound. */
export function compareBounds(where, text, shape) {
  const out = [];
  const stated = proseBounds(text);
  for (const bound of ['minimum', 'maximum']) {
    const values = [...new Set(stated[bound])];
    if (values.length > 1) out.push(`${where}: states ${bound}s of ${values.join(' and ')}; keep one`);
    for (const v of values) {
      if (typeof shape?.[bound] === 'number' && v !== shape[bound]) out.push(`${where}: states a ${bound} of ${v}; the backend's is ${shape[bound]}`);
    }
  }
  return out;
}

const valueAt = (value, path) => path.split('.').reduce((cur, part) => (cur && typeof cur === 'object' ? cur[part] : undefined), value);

/**
 * Ranges: the Try it sample of a numeric field must lie in the range its prose states and in the
 * backend's range (the serializer's or a cited validator's); a stated bound must equal the backend's
 * where the backend has one.
 */
export function compareRanges(page, shapeOf) {
  const sample = { ...(page.sample?.value || {}), ...(page.hidden?.value || {}) };
  const out = [];
  for (const field of page.body || []) {
    const shape = shapeOf(field) || {};
    if (!['integer', 'number'].includes(shape.kind)) continue;
    const stated = proseRange(field.description) || {};
    out.push(...compareBounds(`body field ${field.path}`, field.description, shape));
    const v = valueAt(sample, field.path);
    if (typeof v !== 'number') continue;
    const lo = [stated.minimum, shape.minimum].filter((x) => typeof x === 'number');
    const hi = [stated.maximum, shape.maximum].filter((x) => typeof x === 'number');
    if (lo.length && v < Math.max(...lo)) out.push(`Try it's request body.${field.path}: ${v} is below the minimum ${Math.max(...lo)}`);
    if (hi.length && v > Math.min(...hi)) out.push(`Try it's request body.${field.path}: ${v} is above the maximum ${Math.min(...hi)}`);
  }
  return out;
}

/** The Try it sample against code-cited bounds (`claims.body.<path>.minimum/maximum`), at any depth. */
export function compareClaimRanges(page, evidence) {
  const sample = { ...(page.sample?.value || {}), ...(page.hidden?.value || {}) };
  const out = [];
  for (const [path, claim] of Object.entries(evidence?.claims?.body || {})) {
    const v = valueAt(sample, path);
    if (typeof v !== 'number') continue;
    if (typeof claim.minimum === 'number' && v < claim.minimum) out.push(`Try it's request body.${path}: ${v} is below the backend minimum ${claim.minimum}`);
    if (typeof claim.maximum === 'number' && v > claim.maximum) out.push(`Try it's request body.${path}: ${v} is above the backend maximum ${claim.maximum}`);
  }
  return out;
}

function validEvalName(value) {
  if (typeof value !== 'string') return false;
  const cleaned = value.trim();
  return /^[a-z0-9_-]+$/.test(cleaned) && !/^[-_]/.test(cleaned) && !/[-_]$/.test(cleaned) && !/(?:_-|-_)/.test(cleaned);
}

/**
 * Try it samples against code-cited value rules: `rule: eval_name`, or a `pattern` (a regular
 * expression a validator enforces, such as createagentdefinition's contact_number digits). Launch
 * review (r4 docs r3 verify2 fix round 2): createagentdefinition's sample sent contact_number
 * "+1xxxxxxxxxx", which AgentDefinitionCreateRequestSerializer.validate refuses (digits only).
 */
export function compareSampleRules(page, evidence) {
  const sample = { ...(page.sample?.value || {}), ...(page.hidden?.value || {}) };
  const out = [];
  for (const [path, claim] of Object.entries(evidence?.claims?.body || {})) {
    const v = valueAt(sample, path);
    if (claim.rule === 'eval_name' && !validEvalName(v)) {
      out.push(`Try it's request body.${path}: the page sample does not satisfy the backend eval-name validator`);
    }
    if (typeof claim.pattern === 'string' && typeof v === 'string' && !new RegExp(claim.pattern).test(v)) {
      out.push(`Try it's request body.${path}: ${JSON.stringify(v)} does not match ${claim.pattern}, which the backend validator enforces`);
    }
  }
  return out;
}

// A field the view ignores must say so, and must not describe an effect.
export const IGNORED_SAYS = /\b(?:ignored|ignores|has no effect|does not (?:change|affect)|not used)\b/i;
const IGNORED_EFFECT = /\b(?:exclu\w*|except\w*|skip\w*|omit\w*|leav\w* out|left out|filter\w* out|not run|minus|apart from|other than)\b/i;

/** Code-cited semantic rules OpenAPI cannot express (`rule: select_all_ignored`). */
export function compareBodyClaimText(fields, claims = {}) {
  const out = [];
  for (const field of fields || []) {
    if (claims[field.path]?.rule !== 'select_all_ignored') continue;
    const text = field.description || '';
    if (IGNORED_EFFECT.test(text)) out.push(`body field ${field.path}: the page claims exclusion-mode behavior, but the backend ignores select_all`);
    else if (!IGNORED_SAYS.test(text)) out.push(`body field ${field.path}: the backend ignores it; the page must say so (for example "does not change selection")`);
  }
  return out;
}
