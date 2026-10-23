/**
 * What an API page's prose says about request numbers, compared with the backend: the ranges the
 * prose states, the Try it sample against those ranges, and code-cited sample rules
 * (src/data/api/backend-evidence.json `claims`) that OpenAPI cannot express. Value lists, defaults
 * and every other sentence are the truth gate's (truth-gate.mjs, an allowlist). Pure:
 * request-compare.mjs calls these with the page (page-request.mjs) and the backend request shape
 * after the evidence claims are applied.
 *
 * Launch-review finding (r2 verify3, P3): an add-empty-rows sample of num_rows 500 passed although
 * the page and validate_num_rows cap it at 100.
 */

/** The sentences of a description, split outside `code spans` (so `1.0` stays whole). */
export function sentences(text) {
  const spans = [];
  const masked = String(text || '').replace(/`[^`]*`/g, (m) => `\u0000${spans.push(m) - 1}\u0000`);
  return masked.split(/[.;!?](?:\s|$)/).map((s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => spans[Number(i)]));
}

/** The backend enum of a request shape: the field's own, or its array items'. */
export const enumOf = (shape) => (Array.isArray(shape?.enum) ? shape.enum : Array.isArray(shape?.items?.enum) ? shape.items.enum : null);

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
