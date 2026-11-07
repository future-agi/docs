// Preserve README fragment links when the npm presentation mapping changes a heading.
// Keep only rendered IDs (never the old workspace-name text) in the ingest index.
import { docHtml, withHeadingIds } from '../../../src/lib/reference/docs.mjs';

const ids = (markdown) => [...withHeadingIds(docHtml(markdown || '', {}, 2)).matchAll(/<h[1-6] id="([^"]+)"/g)].map((m) => m[1]);

export function npmHeadingAliases(before, after) {
  if (!before || before === after) return {};
  const oldIds = ids(before);
  const newIds = ids(after);
  if (oldIds.length !== newIds.length) throw new Error('npm name mapping changed the README heading count');
  const canonical = new Set(newIds);
  const aliases = {};
  oldIds.forEach((id, i) => {
    if (id === newIds[i]) return;
    if (canonical.has(id)) throw new Error('npm name mapping would reassign an existing README fragment');
    aliases[id] = newIds[i];
  });
  return aliases;
}
