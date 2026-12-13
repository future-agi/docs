/**
 * Sentences on an API page that name another endpoint: "`GET /simulate/api/personas/field-options/`
 * returns these values in `accent_choices`, each with a display label." The endpoint must be a
 * backend operation, and every other code token in the sentence must be a key the evidence cites
 * for that endpoint (src/data/api/backend-evidence.json `endpointRefs`), a field the page documents,
 * or a literal. A key named in a field's description must come from the same choices class the
 * field's own value list cites (accent_choices for Persona.AccentChoices). Each key's proof is
 * re-read under --git like every other citation.
 *
 * Launch-review finding (r4 docs r3 verify3, P3): `GET /simulate/api/personas/field_options/` (the
 * route is url_path="field-options") and `accent_options` (the key is accent_choices) both passed.
 */
import { opKey } from './backend-contract.mjs';
import { normaliseSentence, visibleLines } from './page-text.mjs';

const METHOD_PATH = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\/\S*)$/;
const LITERAL = /^(?:true|false|null|-?\d+(?:\.\d+)?|"[^"]*"|'[^']*')$/;

/** The endpoint a code span names (`GET /a/b/`), as { method, path, ref }, or null. */
export function endpointRef(token) {
  const m = METHOD_PATH.exec(String(token).trim());
  return m ? { method: m[1], path: m[2], ref: `${m[1]} ${m[2]}` } : null;
}

/** The sentences of a text that name an endpoint: [{ sentence, ref, tokens }] (tokens: the other code spans). */
export function refSentences(text) {
  const spans = [];
  const masked = String(text || '').replace(/`[^`]*`/g, (m) => `\u0000${spans.push(m) - 1}\u0000`);
  return masked.split(/(?<=[.;!?])\s+/).map((s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => spans[Number(i)])).flatMap((sentence) => {
    const tokens = [...sentence.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const refs = tokens.map(endpointRef).filter(Boolean);
    return refs.map((r) => ({ sentence: normaliseSentence(sentence), ref: r, tokens: tokens.filter((t) => !endpointRef(t)) }));
  });
}

/**
 * line -> the request field whose description holds that line, or null: the nearest body or query
 * ParamField opened above it and not closed before it. Two fields can hold the same sentence
 * (accent and language both "returns these values in `language_choices`"), so the line decides.
 */
function fieldLocator(source, fields) {
  const lines = String(source || '').split('\n');
  const byKey = new Map(fields.map((f) => [`${f.kind}:${f.path}`, f]));
  const opens = [];
  const closes = [];
  lines.forEach((l, i) => {
    for (const m of l.matchAll(/<ParamField\s+(body|query)="([^"]+)"|<\/ParamField>/g)) {
      if (m[0] === '</ParamField>') closes.push(i + 1);
      else opens.push({ line: i + 1, key: `${m[1]}:${m[2]}` });
    }
  });
  return (line) => {
    const open = opens.filter((o) => o.line <= line).pop();
    if (!open || closes.some((c) => c >= open.line && c < line)) return null;
    const short = open.key.replace(/^(body|query):/, '');
    return byKey.get(open.key) || fields.find((f) => f.path.endsWith(`.${short}`) && f.kind === open.key.split(':')[0]) || null;
  };
}

/**
 * Problems on one page. `page` is { rel, source, request } (readPageRequest's result as request);
 * `contracts` the backend operations (opKey -> op); `refs` the evidence's endpointRefs;
 * `fieldClaims` the page's evidence claims ({ body: {...}, query: {...} }). Returns { problems, used }.
 */
export function checkEndpointRefs(page, contracts, refs = {}, fieldClaims = {}) {
  const problems = [];
  const used = new Set();
  const documented = new Set(page.request?.identifiers || []);
  const fieldAt = fieldLocator(page.source, [...(page.request?.body || []), ...(page.request?.query || [])]);
  const seen = new Set();
  for (const { line, text } of visibleLines(page.source)) {
    for (const { sentence, ref, tokens } of refSentences(text)) {
      const key = `${line}:${sentence}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const where = `${page.rel}:${line}`;
      if (!contracts.has(opKey(ref.method, ref.path))) { problems.push(`${where}: names \`${ref.ref}\`, which the backend does not route`); continue; }
      const entry = refs[ref.ref];
      if (entry) used.add(ref.ref);
      const keys = entry?.keys || {};
      for (const t of tokens) {
        if (LITERAL.test(t) || documented.has(t) || documented.has(t.split('.')[0])) continue;
        if (!(t in keys)) { problems.push(`${where}: says \`${ref.ref}\` returns \`${t}\`; that is not a key endpointRefs cites for it (${Object.keys(keys).join(', ') || 'none cited'})`); continue; }
        const field = fieldAt(line);
        const claim = field ? fieldClaims[field.kind]?.[field.path] : null;
        const cls = claim?.choices?.symbol;
        if (cls && !String(keys[t].needle || '').includes(cls)) problems.push(`${where}: names \`${t}\` for ${field.path}, whose values come from ${cls}; \`${t}\` returns ${keys[t].needle}`);
      }
    }
  }
  return { problems, used };
}

/** Problems in the evidence's endpointRefs (shape only; checkEvidence re-reads the proofs). */
export function checkRefEntries(refs = {}, file) {
  const out = [];
  for (const [ref, e] of Object.entries(refs)) {
    const where = `${file}: endpointRefs ${ref}`;
    if (!endpointRef(ref)) out.push(`${where}: not a METHOD /path reference`);
    if (!e?.why) out.push(`${where}: no why`);
    if (!e?.keys || typeof e.keys !== 'object') out.push(`${where}: keys must be an object of key -> proof`);
  }
  return out;
}
