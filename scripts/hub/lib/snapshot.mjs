/**
 * A registry snapshot and the data directory the docs build reads.
 *
 * A snapshot is the export (`omega-hub-registry/v1`, SPEC §9.5) plus what the entry pages need beyond it:
 *   details: { "<publisher>/<name>": { version, versions, files: { <path>: <text> }, cast } }
 *       version  = GET …/entries/{p}/{n}/versions/{latest}   versions = GET …/entries/{p}/{n}/versions
 *       files    = GET …/versions/{latest}/files/{path} for each text file   cast = GET …/versions/{latest}/cast
 *   avatars: { "<handle>": { type: "png" | "jpg", base64 } }   (GET …/publishers/{h}/avatar)
 *
 * `writeData` turns a snapshot into the data directory (layout in src/lib/hub/registry.mjs), replacing the
 * old one in a single rename so a failed write never leaves half a directory.
 */
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const REGISTRY_SCHEMA = 'omega-hub-registry/v1';
export const ENTRY_SCHEMA = 'omega-hub-docs-entry/v1';
/** Text shown per file, as the registry serves it (LIMITS.textBytes). */
export const TEXT_LIMIT = 64 * 1024;
export const CAST_LIMIT = 256 * 1024;
export const AVATAR_LIMIT = 256 * 1024;
const SLUG = /^[a-z][a-z0-9-]{1,39}$/;
const REF = /^([a-z][a-z0-9-]{1,39})\/([a-z][a-z0-9-]{1,39})$/;

/** "png" or "jpg" from the magic bytes, else null: only those two are ever written. */
export function imageType(bytes) {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  return null;
}

/** Cuts text to `limit` UTF-8 bytes without splitting a character. */
export function cutText(text, limit = TEXT_LIMIT) {
  const bytes = Buffer.from(String(text), 'utf8');
  if (bytes.length <= limit) return { text: String(text), truncated: false };
  let end = limit;
  while (end > 0 && (bytes[end] & 0xc0) === 0x80) end -= 1;
  return { text: bytes.subarray(0, end).toString('utf8'), truncated: true };
}

export function assertSnapshot(snapshot) {
  if (snapshot?.schema !== REGISTRY_SCHEMA) throw new Error(`not a registry export: schema is ${String(snapshot?.schema)}, expected ${REGISTRY_SCHEMA}`);
  if (!Array.isArray(snapshot.entries)) throw new Error('the export has no entries array');
}

/** The export as registry.json holds it: no details, no avatar bytes, `avatar` instead of `avatarUrl`. */
export function registryDoc(snapshot) {
  const { details, avatars, $comment, ...exported } = snapshot;
  return {
    ...exported,
    publishers: (exported.publishers ?? []).map(({ avatarUrl, ...publisher }) => {
      const type = avatars?.[publisher.handle]?.type;
      return { ...publisher, avatar: type === 'png' || type === 'jpg' ? type : null };
    })
  };
}

/** One entry page's data. Without fetched details it still renders, from the export alone. */
export function entryDoc(entry, detail) {
  const version = detail?.version ?? {};
  const texts = detail?.files ?? {};
  const files = (Array.isArray(version.files) ? version.files : []).map((file) => {
    const raw = typeof texts[file.path] === 'string' ? texts[file.path] : null;
    const cut = raw === null ? null : cutText(raw);
    return {
      path: String(file.path), bytes: Number(file.bytes) || 0, sha256: file.sha256 ?? null, lang: String(file.lang ?? 'text'),
      content: cut ? cut.text : null, truncated: Boolean(cut?.truncated || (Number(file.bytes) || 0) > TEXT_LIMIT)
    };
  });
  const versions = Array.isArray(detail?.versions) ? detail.versions : (entry.versions ?? []).map((row) => ({
    version: row.version, status: row.yanked ? 'yanked' : 'approved', publishedAt: row.publishedAt, notes: null, yankedReason: row.yanked ?? null, digest: null, rulesVersion: null
  }));
  const cast = typeof detail?.cast === 'string' && Buffer.byteLength(detail.cast) <= CAST_LIMIT ? detail.cast : null;
  return {
    schema: ENTRY_SCHEMA, ref: entry.ref, version: entry.latest?.version ?? null,
    manifest: version.manifest && typeof version.manifest === 'object' ? version.manifest : {},
    readme: typeof version.readme === 'string' ? version.readme : '', files, versions, cast
  };
}

/** Writes the data directory for `snapshot` into `outDir`. Returns what it wrote. */
export async function writeData(snapshot, outDir) {
  assertSnapshot(snapshot);
  const target = path.resolve(outDir);
  const stage = `${target}.tmp-${process.pid}-${Date.now()}`;
  await mkdir(stage, { recursive: true });
  try {
    const registry = registryDoc(snapshot);
    const entries = registry.entries.filter((entry) => {
      const match = REF.exec(String(entry?.ref ?? ''));
      return match && match[1] === entry.publisher && match[2] === entry.name;
    });
    registry.entries = entries;
    await writeFile(path.join(stage, 'registry.json'), `${JSON.stringify(registry, null, 2)}\n`);
    for (const entry of entries) {
      const dir = path.join(stage, 'entries', entry.publisher);
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, `${entry.name}.json`), `${JSON.stringify(entryDoc(entry, snapshot.details?.[entry.ref]), null, 2)}\n`);
    }
    let avatars = 0;
    for (const [handle, avatar] of Object.entries(snapshot.avatars ?? {})) {
      if (!SLUG.test(handle) || typeof avatar?.base64 !== 'string') continue;
      const bytes = Buffer.from(avatar.base64, 'base64');
      const type = imageType(bytes);
      if (!type || type !== avatar.type || bytes.length > AVATAR_LIMIT) continue;
      await mkdir(path.join(stage, 'avatars'), { recursive: true });
      await writeFile(path.join(stage, 'avatars', `${handle}.${type}`), bytes);
      avatars += 1;
    }
    const old = `${target}.old-${process.pid}-${Date.now()}`;
    if (existsSync(target)) await rename(target, old);
    await rename(stage, target);
    await rm(old, { recursive: true, force: true });
    return { entries: entries.length, publishers: registry.publishers.length, avatars, generatedAt: registry.generatedAt };
  } catch (error) {
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
}

const stable = (value) => (Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])])) : value);

/** The export's content without its timestamp or the per-build extras, for --check. */
export function contentKey(doc) {
  const { generatedAt, details, avatars, $comment, ...rest } = doc ?? {};
  rest.publishers = (rest.publishers ?? []).map(({ avatarUrl, avatar, ...publisher }) => publisher);
  return JSON.stringify(stable(rest));
}
