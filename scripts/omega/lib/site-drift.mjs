import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const SOURCE_CITATION_RE = /`((?:packages|sdks|examples|scripts)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|mjs|py|json)):(\d+)(?:[-–](\d+))?`/g;

export const MAX_SITE_OWNED_PAGES = 110;

function walkMdx(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMdx(full));
    else if (entry.name.endsWith('.mdx')) out.push(full);
  }
  return out;
}

/**
 * Verify Omega site-owned policy bounds, per-page reason uniqueness, and source
 * path:line citation integrity against the locked Omega checkout.
 *
 * Returns an array of human-readable violation strings (empty when clean).
 */
export function checkSiteDrift({ omegaDir, stagedOmegaDir, policyJson, maxSiteOwned = MAX_SITE_OWNED_PAGES }) {
  const errors = [];
  const siteOwned = Array.isArray(policyJson?.siteOwnedPages) ? policyJson.siteOwnedPages : [];
  const reasons = policyJson?.siteOwnedReasons ?? {};

  if (siteOwned.length > maxSiteOwned) {
    errors.push(
      `siteOwnedPages has ${siteOwned.length} entries, exceeding ceiling ${maxSiteOwned}; move upstream-synced pages out of siteOwnedPages and use site-notes.mjs instead`
    );
  }

  const seenReasons = new Map();
  for (const slug of siteOwned) {
    const reason = typeof reasons[slug] === 'string' ? reasons[slug].trim() : '';
    if (!reason) {
      errors.push(`siteOwnedPages entry "${slug}" is missing a non-empty siteOwnedReasons explanation`);
      continue;
    }
    if (seenReasons.has(reason)) {
      errors.push(
        `siteOwnedReasons duplicates identical generic reason across "${seenReasons.get(reason)}" and "${slug}": ${reason}`
      );
    } else {
      seenReasons.set(reason, slug);
    }

    // If a site-owned page claims upstream-stub:, verify the upstream file actually exists and is still a short stub
    if (reason.startsWith('upstream-stub:')) {
      const pagePath = path.join(stagedOmegaDir, `${slug}.mdx`);
      if (existsSync(pagePath)) {
        const text = readFileSync(pagePath, 'utf8');
        const sp = /^sourcePath:\s*["']?([^"'\n]+)["']?/m.exec(text)?.[1];
        if (sp) {
          const upstreamPath = path.join(omegaDir, ...sp.split('/'));
          if (existsSync(upstreamPath)) {
            const upstreamSize = readFileSync(upstreamPath, 'utf8').length;
            if (upstreamSize >= 2000) {
              errors.push(
                `siteOwnedPages "${slug}" is marked upstream-stub but upstream "${sp}" grew to ${upstreamSize} bytes; unfreeze it`
              );
            }
          }
        }
      }
    }
  }

  // Verify every `packages/.../*.ts:line` citation across all staged Omega pages points to an existing file and valid line range
  const lineCountCache = new Map();
  const getLineCount = (relPath) => {
    if (!lineCountCache.has(relPath)) {
      const abs = path.join(omegaDir, ...relPath.split('/'));
      if (!existsSync(abs)) {
        lineCountCache.set(relPath, null);
      } else {
        lineCountCache.set(relPath, readFileSync(abs, 'utf8').split('\n').length);
      }
    }
    return lineCountCache.get(relPath);
  };

  for (const file of walkMdx(stagedOmegaDir)) {
    const rel = path.relative(stagedOmegaDir, file);
    const text = readFileSync(file, 'utf8');
    let match;
    SOURCE_CITATION_RE.lastIndex = 0;
    while ((match = SOURCE_CITATION_RE.exec(text)) !== null) {
      const citedFile = match[1];
      const startLine = Number(match[2]);
      const endLine = match[3] ? Number(match[3]) : startLine;
      const totalLines = getLineCount(citedFile);
      if (totalLines === null) {
        errors.push(`${rel}: cites missing upstream file "${citedFile}:${startLine}"`);
      } else if (startLine < 1 || endLine > totalLines || endLine < startLine) {
        errors.push(
          `${rel}: cites out-of-bounds line range "${citedFile}:${startLine}${match[3] ? `-${endLine}` : ''}" (file has ${totalLines} lines)`
        );
      }
    }
  }

  return errors;
}
