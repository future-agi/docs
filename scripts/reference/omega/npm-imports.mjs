import { mapPackageNames } from '../../omega/lib/npm-names.mjs';

/**
 * Bare unpublished names are presentation metadata, not executable specifiers.
 * Record the existing source-only comment policy beside each shard in the index,
 * for the package header and every symbol import (including other-package exports).
 * Fresh extractor output has workspace names; a retained-pin regeneration may
 * resolve bare labels only through its manifest-bound workspace directory map.
 */
export function unpublishedImportNotices(shard, options = {}) {
  if (shard.package?.language !== 'typescript') return {};
  const paths = new Set([shard.package.name, ...(shard.symbols || []).flatMap((s) => s.importPaths || [])]);
  const notices = {};
  for (const path of paths) {
    if (typeof path !== 'string') continue;
    let workspace = path;
    if (!path.startsWith('@omega/')) {
      const name = path.split('/')[0];
      if (!options.workspaceDirs?.has(`@omega/${name}`)) continue;
      workspace = `@omega/${path}`;
    }
    // Do not duplicate the distribution allowlist or invent an import coordinate.
    const policy = { ...options, report: null, forShard: true };
    const line = mapPackageNames(`import { … } from "${workspace}";`, { ...policy, context: 'prose' });
    if (!line.startsWith('// ')) continue;
    const label = mapPackageNames(workspace, { ...policy, context: 'bare' });
    notices[label] = line;
  }
  return notices;
}
