/**
 * Reads the Hub data a build renders from: the registry export (`omega-hub-registry/v1`, SPEC §9.5) and
 * the per-entry reads `scripts/hub/fetch-registry.mjs` wrote beside it. Nothing here touches the network.
 *
 *   <dir>/registry.json                 the export, with `avatar` ("png" | "jpg" | null) added per publisher
 *   <dir>/entries/<publisher>/<name>.json   README, files with their text, versions, manifest, cast
 *   <dir>/avatars/<handle>.<png|jpg>    uploaded avatars, copied from the registry
 *
 * The directory is OMEGA_HUB_DATA_DIR, default src/data/omega-hub. With no data the Hub pages render a
 * "not connected" state; a build never fails for want of it.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const REGISTRY_SCHEMA = 'omega-hub-registry/v1';
export const ENTRY_SCHEMA = 'omega-hub-docs-entry/v1';
export const DEFAULT_DATA_DIR = 'src/data/omega-hub';
/** Publisher handles and entry names share this shape (SPEC §2.3); anything else is never a path. */
export const SLUG = /^[a-z][a-z0-9-]{1,39}$/;

export const dataDirOf = (env = process.env, cwd = process.cwd()) => path.resolve(cwd, env.OMEGA_HUB_DATA_DIR || DEFAULT_DATA_DIR);

/** "publisher/name@1.2.0" -> { publisher, name, version, ref }, or null when it is not a reference. */
export function parseRef(text) {
  const match = /^([a-z][a-z0-9-]{1,39})\/([a-z][a-z0-9-]{1,39})(?:@(\d+\.\d+\.\d+))?$/.exec(String(text ?? ''));
  if (!match) return null;
  return { publisher: match[1], name: match[2], version: match[3] ?? null, ref: `${match[1]}/${match[2]}` };
}

export const entryHref = (ref) => `/hub/${ref}`;
export const publisherHref = (handle) => `/hub/publishers/${handle}`;

const httpUrl = (value) => (typeof value === 'string' && /^https?:\/\/[^\s]+$/i.test(value) ? value.replace(/\/+$/, '') : null);

/** The same entry in the Future AGI app, where people sign in to like, report or open it. */
export function appEntryUrl(registry, ref) {
  const app = httpUrl(registry?.app);
  return app ? `${app}/${ref}` : null;
}

/** An uploaded avatar copied into the build, or null for the monogram. Never a third-party image. */
export const avatarHref = (publisher) => (publisher?.avatar === 'png' || publisher?.avatar === 'jpg' ? `/hub/publishers/${publisher.handle}/avatar.${publisher.avatar}` : null);

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

const byRef = (a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0);

/** Keeps only rows a page can be built for; reports what it dropped instead of failing the build. */
function normalize(raw, warn) {
  const entries = [];
  for (const entry of Array.isArray(raw.entries) ? raw.entries : []) {
    const ref = parseRef(entry?.ref);
    if (!ref || ref.publisher !== entry.publisher || ref.name !== entry.name || !entry.latest) { warn(`hub: skipped an entry with an unusable reference: ${String(entry?.ref)}`); continue; }
    entries.push(entry);
  }
  const publishers = (Array.isArray(raw.publishers) ? raw.publishers : []).filter((p) => SLUG.test(String(p?.handle ?? '')));
  const tombstones = (Array.isArray(raw.tombstones) ? raw.tombstones : []).filter((t) => parseRef(t?.ref));
  const redirects = (Array.isArray(raw.redirects) ? raw.redirects : []).filter((r) => parseRef(r?.from) && parseRef(r?.to));
  return { ...raw, entries: entries.sort(byRef), publishers, tombstones, redirects, picks: Array.isArray(raw.picks) ? raw.picks : [] };
}

/**
 * Loads a data directory. Returns { connected, reason, registry, detail(ref), avatarFile(handle, ext) }.
 * `connected` is false (with a reason) when there is no export or it is not `omega-hub-registry/v1`.
 */
export function loadRegistry(dir, { warn = (message) => console.warn(message) } = {}) {
  const file = path.join(dir, 'registry.json');
  const offline = (reason) => ({ connected: false, reason, registry: null, detail: () => null, avatarFile: () => null });
  if (!existsSync(file)) return offline(`no registry.json in ${dir}`);
  let raw;
  try { raw = readJson(file); } catch (error) { warn(`hub: ${file} is not JSON: ${error.message}`); return offline(`${file} is not JSON`); }
  if (raw?.schema !== REGISTRY_SCHEMA) { warn(`hub: ${file} is ${String(raw?.schema)}, not ${REGISTRY_SCHEMA}`); return offline(`unknown schema ${String(raw?.schema)}`); }
  const registry = normalize(raw, warn);
  const cache = new Map();
  const detail = (ref) => {
    const parts = parseRef(ref);
    if (!parts) return null;
    if (!cache.has(parts.ref)) {
      const at = path.join(dir, 'entries', parts.publisher, `${parts.name}.json`);
      let value = null;
      if (existsSync(at)) {
        try { value = readJson(at); } catch (error) { warn(`hub: ${at} is not JSON: ${error.message}`); }
        if (value && value.schema !== ENTRY_SCHEMA) { warn(`hub: ${at} is not ${ENTRY_SCHEMA}`); value = null; }
      }
      cache.set(parts.ref, value);
    }
    return cache.get(parts.ref);
  };
  const avatarFile = (handle, ext) => {
    if (!SLUG.test(handle) || !['png', 'jpg'].includes(ext)) return null;
    const at = path.join(dir, 'avatars', `${handle}.${ext}`);
    return existsSync(at) ? readFileSync(at) : null;
  };
  return { connected: true, reason: null, registry, detail, avatarFile };
}

/**
 * Every page under /hub/<publisher>/<name>: entry pages, then tombstones, then moved references. A
 * reference is built once, in that order of precedence, so a redirect can never shadow a live entry.
 */
export function entryPagePlan(registry) {
  if (!registry) return [];
  const taken = new Set();
  const pages = [];
  for (const entry of registry.entries ?? []) {
    if (!parseRef(entry?.ref) || taken.has(entry.ref)) continue;
    taken.add(entry.ref); pages.push({ kind: 'entry', ref: entry.ref, entry });
  }
  for (const tombstone of registry.tombstones ?? []) {
    const ref = parseRef(tombstone?.ref)?.ref;
    if (!ref || taken.has(ref)) continue;
    taken.add(ref); pages.push({ kind: 'tombstone', ref, tombstone });
  }
  for (const redirect of registry.redirects ?? []) {
    const from = parseRef(redirect?.from)?.ref;
    const to = parseRef(redirect?.to)?.ref;
    if (!from || !to || taken.has(from)) continue;
    taken.add(from); pages.push({ kind: 'redirect', ref: from, to: entryHref(to) });
  }
  return pages;
}

/** Each publisher with the listed entries that belong to it. */
export function publisherIndex(registry) {
  const map = new Map((registry?.publishers ?? []).map((publisher) => [publisher.handle, { publisher, entries: [] }]));
  for (const entry of registry?.entries ?? []) map.get(entry.publisher)?.entries.push(entry);
  return map;
}
