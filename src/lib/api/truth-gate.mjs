/**
 * The API pages' truth gate: an allowlist. Every sentence a reader sees on an API page
 * (page-sentences.mjs) must be one of
 *   (a) generated: one of the fixed sentences the reference generator renders for that request
 *       field from code facts (templates.mjs over field-facts.mjs), or
 *   (b) listed in the ledger (docs-truth/sentences.json, truth-ledger.mjs) for that page and slot,
 *       with a citation of the code that proves it.
 * Any other sentence fails, however it is worded: a paraphrase is a new sentence, so it is in no
 * ledger. Three structural rules hold on top:
 *   - every generated sentence of a field stands in its description once (deleting or repeating one fails);
 *   - a field the handler never reads carries only its generated sentences (no free text about it);
 *   - a value list comes only from code. In a request slot (body, query, path, Try it) a sentence
 *     may name at most one of its own field's generated values, and a ledger sentence there that names
 *     two or more other values must have each of them in its citations' tokens, quoted ("x" or 'x')
 *     or, for a name, as a word (`label_count=Count(...)`); the gate re-reads the tokens at the pin (a
 *     condition such as "unless `provider` is `livekit` or `livekit_bridge`" cited to
 *     `provider in ("livekit", "livekit_bridge")`). Not values: field names, JSON keys the page
 *     shows, endpoints, JSON, numbers, true/false/null, punctuation, and the generated values of
 *     another field on the page. Outside request slots (a response field's states, a status row) a
 *     ledger sentence's values are proven by its review and citations, not re-read token by token;
 *   - a ParamField's default="x" attribute (its "Defaults to x" badge) must be the code fact's default.
 *
 * Ruling 105 adds: a wrapper Response field carries its generated "Holds: ..." sentence and no gloss
 * (response-holds.mjs); a path parameter the handler looks up carries its generated "The ID of the
 * ..." (path-ids.mjs); and a field sentence that only restates the field's name, type or class is
 * refused (tautology.mjs). Ruling 138 adds: a Response field whose key the code does not provably
 * always send carries the generated "May be absent or null." (the fill rule's "Always included; may
 * be null."), a wrapper's Holds lists every child and flags those, and no hand sentence says when a
 * key is there (presence-claims.mjs, run beside this gate over the ledger).
 *
 * Launch-review history this replaces (r4 docs r3 verify2 to the lane's verify3): ten "The
 * dashboard offers ..." sentences on the persona pages, then "The persona creation flow offers",
 * "When you edit a persona by hand you choose from", possessive page names, ignore-word and
 * not-checked paraphrases and default wordings each passed a vocabulary of UI and claim words.
 * The vocabularies (ui-words.mjs, IGNORED_SAYS, the requirement and default wordings) are gone.
 */
import { pageSentences } from './page-sentences.mjs';
import { isTemplateShaped, renderTemplates } from './templates.mjs';
import { LEDGER_FILE } from './truth-ledger.mjs';
import { namedValues, pageIdentifiers, sentenceHash } from './page-text.mjs';
import { FIELD_SLOT, isTautology, tokenClassNames } from './tautology.mjs';
import { ALWAYS_NULLABLE, MAYBE_ABSENT } from './response-holds.mjs';

export { namedValues, pageIdentifiers };

const API_DIR = 'src/pages/docs/api/';
const pageName = (rel) => (rel.startsWith(API_DIR) ? rel.slice(API_DIR.length) : rel);
const REQUEST_SLOT = /^(?:body|query|path|tryit)\./;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// What a hand sentence beside a generated Holds may add (verify after ruling 105, P3: "The archived
// queue." beside delete-queue's Holds, basis reviewed, passed; the gate refused only a gloss there).
// "Keyed by label ID": a map's Holds says what each value holds, not what its keys are (fix round 2 after
// ruling 138, where label_distribution and scenario_columns moved their entry keys to the generator).
export const WRAPPER_QUALIFIER = /\b(?:when|if|unless|only|null|empty|ordered|sorted|newest|oldest|first|last|page|paginated|none|at most|up to|by default|keyed by)\b/i;

/**
 * What a hand sentence restates of the facts a field already shows: its default (a generated
 * "Defaults to `x`." or a default="x" badge) when the sentence names a default at all, or its
 * generated "Max N characters" when the sentence states N. Null when it restates neither.
 */
export function restatedFacts(text, generated, field = {}) {
  const hasDefault = generated.some((g) => /^Defaults to /.test(g)) || (field?.default !== null && field?.default !== undefined);
  if (hasDefault && /\bdefault/i.test(text)) return 'a default';
  for (const g of generated) {
    const n = /^Max (\d+) characters$/.exec(g)?.[1];
    if (n && new RegExp(`(?<![\\d.,])${Number(n).toLocaleString('en-US').replace(/,/g, ',?')}(?!\\d)(?![.,]\\d)`).test(text)) return `the maximum length ${n}`;
  }
  return null;
}
const attrValue = (v) => {
  if (/^(?:true|false)$/i.test(v)) return v.toLowerCase() === 'true';
  if (/^null$/i.test(v)) return null;
  if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v);
  return v;
};

/**
 * Problems on every page. `pages`: [{ rel, source, fields: Map(slot -> ParamField attrs) }];
 * `factsOf(rel)`: Map(slot -> facts) for the page's request fields; `ledger`: the parsed ledger.
 * Returns { problems, stats: { sentences, generated, ledger } }.
 */
export function checkTruth(pages, factsOf, ledger) {
  const problems = [];
  const stats = { sentences: 0, generated: 0, ledger: 0, unverifiedHolds: 0 };
  const entries = ledger?.sentences || {};
  const used = new Map();
  for (const pg of pages) {
    const name = pageName(pg.rel);
    const parsed = pageSentences(pg.source);
    for (const p of parsed.problems) problems.push(`${pg.rel}: ${p}`);
    const facts = factsOf(pg.rel) || new Map();
    const identifiers = pageIdentifiers(pg.source);
    const factValues = (f) => {
      const h = f?.handled && !Array.isArray(f.handled) ? Object.values(f.handled).flat() : f?.handled || [];
      return [...(f?.values || []), ...(f?.suggested || []), ...h].map(String);
    };
    const othersValues = (slot) => new Set([...facts].filter(([k]) => k !== slot).flatMap(([, f]) => factValues(f)));
    for (const [slot, field] of pg.fields || []) {
      if (field?.default === null || field?.default === undefined) continue;
      const f = facts.get(slot);
      if (!f || !('default' in f)) problems.push(`${pg.rel}: ${slot}: default="${field.default}" renders "Defaults to ${field.default}", and no code fact gives this field a default (cite it in src/data/api/backend-evidence.json claims, or remove the attribute)`);
      else if (!same(attrValue(field.default), f.default)) problems.push(`${pg.rel}: ${slot}: default="${field.default}", but the code default is ${JSON.stringify(f.default)}`);
    }
    const bySlot = new Map();
    for (const s of parsed.sentences) {
      if (!bySlot.has(s.slot)) bySlot.set(s.slot, []);
      bySlot.get(s.slot).push(s);
    }
    for (const [slot, f] of facts) {
      const here = (bySlot.get(slot) || []).map((s) => s.text);
      for (const g of renderTemplates(f, pg.fields?.get(slot) || {})) {
        const n = here.filter((t) => t === g).length;
        if (!n) problems.push(`${pg.rel}: ${slot}: the generator renders "${g}." from the code facts, and the description does not have it (docs-truth.mjs --write puts it in)`);
        else if (n > 1) problems.push(`${pg.rel}: ${slot}: "${g}." stands ${n} times; the generator renders it once`);
      }
    }
    for (const s of parsed.sentences) {
      stats.sentences++;
      const at = `${pg.rel}:${s.line}: ${s.slot}`;
      const f = facts.get(s.slot);
      const generated = f ? renderTemplates(f, pg.fields?.get(s.slot) || {}) : [];
      if (generated.includes(s.text)) { stats.generated++; continue; }
      if (f?.freeform && /^(?:Each (?:item|value) )?Holds:/.test(s.text)) { stats.unverifiedHolds++; continue; }
      if (f?.presenceUnknown && (s.text === MAYBE_ABSENT || s.text === ALWAYS_NULLABLE)) { stats.unverifiedHolds++; continue; }
      if (isTemplateShaped(s.text, s.slot)) {
        problems.push(f
          ? `${at}: "${s.text.slice(0, 100)}" is a generator template, but from the code facts the generator renders ${generated.length ? generated.map((g) => `"${g}."`).join(' ') : 'nothing'} here`
          : `${at}: "${s.text.slice(0, 100)}" is a generator template, and no code fact stands behind it here (cite one in src/data/api/backend-evidence.json claims)`);
        continue;
      }
      if (f?.ignored) { problems.push(`${at}: "${s.text.slice(0, 100)}": the handler never reads this field, so it carries only the generated "Accepted but ignored." (remove the field, or this sentence)`); continue; }
      const restated = restatedFacts(s.text, generated, pg.fields?.get(s.slot));
      if (restated) { problems.push(`${at}: "${s.text.slice(0, 100)}" states ${restated}, which the field already shows (the generated sentence or its badge); say it once`); continue; }
      const named = REQUEST_SLOT.test(s.slot) ? namedValues(s.text, identifiers) : [];
      const own = new Set(factValues(f));
      const ownNamed = named.filter((v) => own.has(v));
      if (ownNamed.length >= 2) { problems.push(`${at}: "${s.text.slice(0, 100)}" names ${ownNamed.map((v) => `\`${v}\``).join(', ')}: this field's value list comes only from the generator; say what one value does per sentence`); continue; }
      const key = sentenceHash(s.text);
      const entry = entries[key];
      const loc = `${name}#${s.slot}`;
      if (!entry) { problems.push(`${at}: "${s.text.slice(0, 120)}" is not generated and not in ${LEDGER_FILE} (check it against the code, then add it with a citation, or remove it)`); continue; }
      if (!entry.at.includes(loc)) { problems.push(`${at}: "${s.text.slice(0, 100)}" is in ${LEDGER_FILE} for ${entry.at.slice(0, 3).join(', ')}${entry.at.length > 3 ? ', ...' : ''}, not for ${loc}`); continue; }
      if (f?.pathId && entry.basis === 'gloss') { problems.push(`${at}: "${s.text.slice(0, 100)}" is a gloss on a path parameter the handler looks up; its generated "${generated.find((g) => /^The ID of/.test(g))}." names it, and a gloss may not name it again (remove it)`); continue; }
      if (f?.holds && entry.basis === 'gloss') { problems.push(`${at}: "${s.text.slice(0, 100)}" is a gloss on a wrapper field; its generated "${generated.find((g) => /holds:/i.test(g))}." lists what it holds, and a gloss may not say it again (remove it)`); continue; }
      // A wrapper field is generated, never glossed (ruling 105): a reviewed sentence beside its Holds
      // may only say what the list cannot (a condition, an order, a page, null), not name the object again.
      if (f?.holds && !WRAPPER_QUALIFIER.test(s.text.replace(/`[^`]*`/g, ' '))) { problems.push(`${at}: "${s.text.slice(0, 100)}" names a wrapper field's object again; its generated "${generated.find((g) => /holds:/i.test(g))}." says what it holds, and a sentence beside it may only add a condition, an order, a page or null (remove it, or say that)`); continue; }
      if (FIELD_SLOT.test(s.slot)) {
        const tokens = (entry.cite || []).filter((c) => !c?.at || c.at.includes(loc)).map((c) => c.token);
        if (isTautology(s.text, s.slot, s.type, [...tokenClassNames(tokens), ...(pg.handlerClass ? [pg.handlerClass] : [])])) { problems.push(`${at}: "${s.text.slice(0, 100)}" only restates the field's name, type or class; say what it adds (cited), or remove it`); continue; }
      }
      const others = othersValues(s.slot);
      const loose = named.filter((v) => !own.has(v) && !others.has(v));
      if (loose.length >= 2) {
        const tokens = (entry.cite || []).map((c) => String(c.token)).join('\n');
        const inCode = (v) => tokens.includes(`"${v}"`) || tokens.includes(`'${v}'`) || (/^[A-Za-z_]\w*$/.test(v) && new RegExp(`\\b${v}\\b`).test(tokens));
        const unquoted = loose.filter((v) => !inCode(v));
        if (unquoted.length) { problems.push(`${at}: "${s.text.slice(0, 100)}" names ${loose.map((v) => `\`${v}\``).join(', ')}, and no citation quotes ${unquoted.map((v) => `\`${v}\``).join(', ')}: a value list comes only from code (a generated list, or cited lines that quote every value)`); continue; }
      }
      stats.ledger++;
      if (!used.has(key)) used.set(key, new Set());
      used.get(key).add(loc);
    }
  }
  if (pages.length > 1) {
    for (const [key, e] of Object.entries(entries)) {
      for (const loc of e.at || []) if (!used.get(key)?.has(loc)) problems.push(`${LEDGER_FILE}: "${String(e.text).slice(0, 70)}" is listed for ${loc}, which does not carry it`);
    }
  }
  return { problems, stats };
}
