// Shared helpers for the platform extractors: hashing, slugs, text-with-links,
// stable JSON output and schema validation. Pure functions, no I/O except
// loadValidator().
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const here = dirname(fileURLToPath(import.meta.url));
export const SCHEMA_PATH = join(here, '..', 'reference-model.schema.json');

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const hash16 = (data) => sha256(typeof data === 'string' ? data : JSON.stringify(data)).slice(0, 16);

/** Shard file location (relative to the data root) for a package id. */
export const shardFile = (packageId) => packageId.replace(':', '/') + '.json';

/** URL slug for an npm name: @a/b -> a-b. */
export const npmSlug = (name) => name.replace(/^@/, '').replace(/\//g, '-').toLowerCase();
/** PEP 503 normalized distribution name. */
export const pypiSlug = (name) => name.toLowerCase().replace(/[-_.]+/g, '-');

const OPAQUE = new Set(['schema', 'annotations']);

/** Stable JSON: object keys sorted (except opaque schema/annotations), undefined dropped, compact. */
export function stableStringify(value) {
  const norm = (v) => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object') {
      const out = {};
      for (const k of Object.keys(v).sort()) {
        if (v[k] === undefined) continue;
        // Published JSON Schema / annotations keep their source order (property order is display order).
        out[k] = OPAQUE.has(k) ? v[k] : norm(v[k]);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(norm(value)) + '\n';
}

export const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** First sentence of a doc body, plain text, for lists and search excerpts. */
export function firstSentence(text) {
  if (!text) return undefined;
  const flat = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (!flat) return undefined;
  const m = flat.match(/^(.+?[.!?])(\s|$)/);
  const s = (m ? m[1] : flat).trim();
  return s.length > 240 ? s.slice(0, 239).trimEnd() + '…' : s;
}

/** Build a Doc from markdown (extractors never fill html). */
export function makeDoc(markdown) {
  const md = (markdown ?? '').trim();
  if (!md) return undefined;
  return { summary: firstSentence(md), markdown: md };
}

/** Accumulates a TypeText: text plus [start,end) link spans. */
export class TT {
  constructor() { this.text = ''; this.refs = []; }
  add(s) { this.text += s; return this; }
  ref(s, ref) { const start = this.text.length; this.text += s; this.refs.push({ start, end: this.text.length, ...ref }); return this; }
  done() { const o = { text: this.text }; if (this.refs.length) o.refs = this.refs; return o; }
}
export const plainType = (text) => ({ text });

/**
 * Slug assignment for one module. Symbols arrive in any order; the result is
 * deterministic: the first symbol (by kind rank, then name) keeps the bare
 * name, later case-insensitive clashes get name-<kind>, then name-<kind>-<n>.
 */
const KIND_RANK = ['class', 'interface', 'type', 'enum', 'function', 'variable'];
export function assignSlugs(items, reserved = new Set()) {
  const rank = (k) => { const i = KIND_RANK.indexOf(k); return i < 0 ? 99 : i; };
  const sorted = [...items].sort((a, b) => rank(a.kind) - rank(b.kind) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const used = new Set([...reserved].map((s) => s.toLowerCase()));
  for (const it of sorted) {
    let slug = it.name;
    if (used.has(slug.toLowerCase())) {
      slug = `${it.name}-${it.kind}`;
      let n = 2;
      while (used.has(slug.toLowerCase())) slug = `${it.name}-${it.kind}-${n++}`;
    }
    used.add(slug.toLowerCase());
    it.slug = slug;
  }
}

let validator;
export function loadValidator() {
  if (validator) return validator;
  const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
  const ajv = new Ajv2020({ allErrors: false, strict: false });
  addFormats(ajv);
  validator = ajv.compile(schema);
  return validator;
}

export function validateShard(shard) {
  const v = loadValidator();
  if (v(shard)) return [];
  return (v.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message}`);
}

/** Finish a shard: sort arrays by id, fill module symbolCount and symbol hashes. */
export function finalizeShard(shard) {
  shard.symbols.sort(byId);
  shard.modules.sort(byId);
  const counts = new Map();
  for (const s of shard.symbols) counts.set(s.module, (counts.get(s.module) ?? 0) + 1);
  for (const m of shard.modules) m.symbolCount = counts.get(m.id) ?? 0;
  for (const s of shard.symbols) {
    s.hashes = {
      signature: hash16({ k: s.kind, s: s.signatures ?? null, t: s.type ?? null, e: s.extends ?? null, m: (s.members ?? []).map((m) => [m.name, m.kind, m.signatures ?? null, m.type ?? null]), r: s.rest ?? null, c: s.schema ?? null, tool: s.tool ?? null }),
      doc: hash16(s.doc?.markdown ?? ''),
    };
  }
  shard.diagnostics?.sort((a, b) => (a.code + (a.symbol ?? '') + a.message < b.code + (b.symbol ?? '') + b.message ? -1 : 1));
  return shard;
}
