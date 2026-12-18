/**
 * Reads a registry over HTTP into a snapshot (see snapshot.mjs): the export, then for each listed entry
 * its versions, its latest version, that version's text files and its cast, then uploaded avatars.
 * Public endpoints only (SPEC §9.2); no credentials are sent.
 */
import { AVATAR_LIMIT, CAST_LIMIT, REGISTRY_SCHEMA, TEXT_LIMIT, imageType } from './snapshot.mjs';

const REF = /^([a-z][a-z0-9-]{1,39})\/([a-z][a-z0-9-]{1,39})$/;
const VERSION = /^\d+\.\d+\.\d+$/;

/** The registry base, e.g. http://127.0.0.1:8740/omega-hub/v1, or null when it is not an http(s) URL. */
export function registryBase(value) {
  const text = String(value ?? '').trim();
  return /^https?:\/\/[^\s]+$/i.test(text) ? text.replace(/\/+$/, '') : null;
}

export class RegistryError extends Error {}

/**
 * The registry throttles anonymous reads (SPEC §9.6: 120 a minute per address) and a full fetch makes a few
 * hundred, so a 429 is waited out: `Retry-After` seconds (at most a minute and a bit; 5 s when it is missing
 * or unreadable), at most THROTTLE_RETRIES times per read before the fetch gives up like any other failure.
 */
export const THROTTLE_RETRIES = 8;
export function retryAfterMs(value) {
  const seconds = Number(value);
  return value !== null && value !== '' && Number.isFinite(seconds) && seconds >= 0 ? Math.min(seconds * 1000, 65_000) : 5_000;
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(fetchImpl, url, { timeoutMs, as = 'json', limit = Infinity }) {
  let response;
  for (let attempt = 0; ; attempt += 1) {
    try {
      response = await fetchImpl(url, { headers: { accept: as === 'json' ? 'application/json' : '*/*' }, signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' });
    } catch (error) {
      throw new RegistryError(`${url}: ${error.name === 'TimeoutError' ? `no answer in ${timeoutMs} ms` : error.message}`);
    }
    if (response.status !== 429 || attempt >= THROTTLE_RETRIES) break;
    await response.arrayBuffer().catch(() => {});
    await pause(retryAfterMs(response.headers.get('retry-after')));
  }
  if (!response.ok) throw new RegistryError(`${url}: HTTP ${response.status}`);
  if (response.status === 204 && as === 'text') return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > limit) throw new RegistryError(`${url}: ${bytes.length} bytes, more than ${limit}`);
  if (as === 'bytes') return bytes;
  if (as === 'text') return bytes.toString('utf8');
  try { return JSON.parse(bytes.toString('utf8')); } catch { throw new RegistryError(`${url}: not JSON`); }
}

/** Runs `work` over `items` with at most `limit` in flight; the first failure rejects. */
async function pool(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  const run = async () => { while (next < items.length) { const at = next++; results[at] = await work(items[at], at); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

const segments = (filePath) => String(filePath).split('/').map(encodeURIComponent).join('/');

export async function fetchExport(base, { fetchImpl = fetch, timeoutMs = 15_000 } = {}) {
  const doc = await get(fetchImpl, `${base}/export`, { timeoutMs });
  if (doc?.schema !== REGISTRY_SCHEMA) throw new RegistryError(`${base}/export: schema is ${String(doc?.schema)}, expected ${REGISTRY_SCHEMA}`);
  return doc;
}

/** The whole snapshot. Any failed read aborts it, so a partial registry is never written. */
export async function collect(base, { fetchImpl = fetch, timeoutMs = 15_000, concurrency = 6, log = () => {} } = {}) {
  const exported = await fetchExport(base, { fetchImpl, timeoutMs });
  const entries = (exported.entries ?? []).filter((entry) => REF.test(String(entry?.ref ?? '')) && VERSION.test(String(entry?.latest?.version ?? '')));
  const opts = { timeoutMs };
  const details = {};
  await pool(entries, concurrency, async (entry) => {
    const at = `${base}/entries/${entry.ref}`;
    const versionUrl = `${at}/versions/${entry.latest.version}`;
    const [versions, version] = await Promise.all([get(fetchImpl, `${at}/versions`, opts), get(fetchImpl, versionUrl, opts)]);
    const files = {};
    const textFiles = (Array.isArray(version.files) ? version.files : []).filter((file) => file?.lang !== 'image' && typeof file?.path === 'string');
    await pool(textFiles, concurrency, async (file) => {
      files[file.path] = await get(fetchImpl, `${versionUrl}/files/${segments(file.path)}`, { ...opts, as: 'text', limit: TEXT_LIMIT * 4 });
    });
    let cast = null;
    if (version.hasCast) cast = await get(fetchImpl, `${versionUrl}/cast`, { ...opts, as: 'text', limit: CAST_LIMIT });
    details[entry.ref] = { version, versions, files, cast };
    log(`  ${entry.ref}@${entry.latest.version}: ${textFiles.length} files${cast ? ', cast' : ''}`);
  });
  const avatars = {};
  for (const publisher of exported.publishers ?? []) {
    const url = String(publisher?.avatarUrl ?? '');
    if (!url) continue;
    // Only the registry's own avatar endpoint: a build never fetches an image from anywhere else. A
    // mismatch (say OMEGA_HUB_REGISTRY names another host than the backend's public URL) is logged, so
    // monograms in place of every avatar have a visible cause.
    const own = `${base}/publishers/${publisher.handle}/avatar`;
    if (url !== own) { log(`  skipped the avatar of ${JSON.stringify(String(publisher.handle))}: ${JSON.stringify(url)} is not ${own}`); continue; }
    const bytes = await get(fetchImpl, url, { ...opts, as: 'bytes', limit: AVATAR_LIMIT });
    const type = imageType(bytes);
    if (type) avatars[publisher.handle] = { type, base64: bytes.toString('base64') };
  }
  return { ...exported, details, avatars };
}
