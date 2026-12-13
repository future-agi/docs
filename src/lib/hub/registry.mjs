/**
 * Reads the Hub data a build renders from: the registry export (`omega-hub-registry/v1`, SPEC §9.5) and
 * the per-entry reads `scripts/hub/fetch-registry.mjs` wrote beside it. Nothing here touches the network.
 *
 *   <dir>/registry.json                 the export, with `avatar` ("png" | "jpg" | null) added per publisher
 *                                       and `source` (where it came from: { kind: "registry", url } for a
 *                                       live read, { kind: "file" } or { kind: "fixture" })
 *   <dir>/entries/<publisher>/<name>.json   README, files with their text, versions, manifest, cast
 *   <dir>/avatars/<handle>.<png|jpg>    uploaded avatars, copied from the registry
 *
 * The directory is OMEGA_HUB_DATA_DIR, default src/data/omega-hub (gitignored: it is written at build
 * time, never committed). With no data /hub lists the omega repository's hub/ entries (catalogue.mjs) and the
 * registry-only pages say the registry is Coming soon; a local build never fails for want of it. Data written from the test fixture carries `fixture: true`, and every Hub page
 * built from it says so (it is never presented as the registry). A production build (OMEGA_HUB_PRODUCTION)
 * accepts only a live registry read; see production.mjs.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const REGISTRY_SCHEMA = 'omega-hub-registry/v1';
export const ENTRY_SCHEMA = 'omega-hub-docs-entry/v1';
export const DEFAULT_DATA_DIR = 'src/data/omega-hub';
/** Publisher handles and entry names share this shape (SPEC §2.3); anything else is never a path. */
export const SLUG = /^[a-z][a-z0-9-]{1,39}$/;
/** A published version number; it goes into copyable commands, so nothing else is accepted. */
export const VERSION = /^\d+\.\d+\.\d+$/;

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

/**
 * Keeps only rows a page can be built for; reports what it dropped instead of failing the build. When
 * the data is inconsistent, removal wins: an entry that also has a tombstone is shown as removed only.
 * A publisher's `avatar` stays only when its file is in the data directory.
 */
function normalize(raw, warn, hasAvatar) {
  const tombstones = (Array.isArray(raw.tombstones) ? raw.tombstones : []).filter((t) => parseRef(t?.ref));
  const removed = new Set(tombstones.map((t) => parseRef(t.ref).ref));
  const entries = [];
  for (const entry of Array.isArray(raw.entries) ? raw.entries : []) {
    const ref = parseRef(entry?.ref);
    if (!ref || ref.publisher !== entry.publisher || ref.name !== entry.name || !entry.latest) { warn(`hub: skipped an entry with an unusable reference: ${String(entry?.ref)}`); continue; }
    if (!VERSION.test(String(entry.latest.version ?? ''))) { warn(`hub: skipped ${ref.ref}: its latest version is not x.y.z`); continue; }
    if (removed.has(ref.ref)) { warn(`hub: ${ref.ref} is both listed and removed; it is shown as removed`); continue; }
    entries.push(entry);
  }
  const publishers = (Array.isArray(raw.publishers) ? raw.publishers : []).filter((p) => SLUG.test(String(p?.handle ?? '')))
    .map((p) => ((p.avatar === 'png' || p.avatar === 'jpg') && hasAvatar(p.handle, p.avatar) ? p : { ...p, avatar: null }));
  const redirects = (Array.isArray(raw.redirects) ? raw.redirects : []).filter((r) => parseRef(r?.from) && parseRef(r?.to));
  return { ...raw, entries: entries.sort(byRef), publishers, tombstones, redirects, picks: Array.isArray(raw.picks) ? raw.picks : [] };
}

/**
 * Loads a data directory. Returns { connected, reason, fixture, source, registry, detail(ref), avatarFile(handle, ext) }.
 * `connected` is false (with a reason) when there is no export or it is not `omega-hub-registry/v1`.
 * `fixture` is true when the data came from the test fixture. `source` is registry.json's `source`, or null.
 */
export function loadRegistry(dir, { warn = (message) => console.warn(message) } = {}) {
  const file = path.join(dir, 'registry.json');
  const offline = (reason) => ({ connected: false, reason, fixture: false, source: null, registry: null, detail: () => null, avatarFile: () => null });
  if (!existsSync(file)) return offline(`no registry.json in ${dir}`);
  let raw;
  try { raw = readJson(file); } catch (error) { warn(`hub: ${file} is not JSON: ${error.message}`); return offline(`${file} is not JSON`); }
  if (raw?.schema !== REGISTRY_SCHEMA) { warn(`hub: ${file} is ${String(raw?.schema)}, not ${REGISTRY_SCHEMA}`); return offline(`unknown schema ${String(raw?.schema)}`); }
  const avatarPath = (handle, ext) => (SLUG.test(handle) && ['png', 'jpg'].includes(ext) ? path.join(dir, 'avatars', `${handle}.${ext}`) : null);
  const registry = normalize(raw, warn, (handle, ext) => {
    const at = avatarPath(handle, ext);
    if (at && existsSync(at)) return true;
    warn(`hub: ${handle} claims a ${ext} avatar that is not in ${dir}; showing the monogram`);
    return false;
  });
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
    const at = avatarPath(handle, ext);
    return at && existsSync(at) ? readFileSync(at) : null;
  };
  const source = raw.source && typeof raw.source === 'object' && !Array.isArray(raw.source) ? raw.source : null;
  return { connected: true, reason: null, fixture: raw.fixture === true, source, registry, detail, avatarFile };
}

/**
 * Every page under /hub/<publisher>/<name>: tombstones, then entry pages, then moved references. A
 * reference is built once, in that order of precedence: removal wins over a listing the data still
 * holds, and a redirect can never shadow a live entry.
 */
export function entryPagePlan(registry) {
  if (!registry) return [];
  const taken = new Set();
  const pages = [];
  for (const tombstone of registry.tombstones ?? []) {
    const ref = parseRef(tombstone?.ref)?.ref;
    if (!ref || taken.has(ref)) continue;
    taken.add(ref); pages.push({ kind: 'tombstone', ref, tombstone });
  }
  for (const entry of registry.entries ?? []) {
    if (!parseRef(entry?.ref) || taken.has(entry.ref)) continue;
    taken.add(entry.ref); pages.push({ kind: 'entry', ref: entry.ref, entry });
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
