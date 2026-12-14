import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const SOURCE_CITATION_RE = /`((?:packages|sdks|examples|scripts)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|mjs|py|json)):(\d+)(?:[-–](\d+))?`/g;

export const MAX_SITE_OWNED_PAGES = 110;

/** A siteOwnedReasons entry that says the page has no upstream source file. */
const NO_UPSTREAM_CLAIM_RE = /\bno upstream\b|sourcePath=none/i;

const REPIN_HINT =
  're-pin with `node scripts/omega/pin-site-owned.mjs --omega <omega checkout> <slug>` against the checkout check:omega uses';

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function frontmatterSourcePath(text) {
  const fm = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!fm) return undefined;
  return /^sourcePath:\s*["']?([^"'\n]+)["']?/m.exec(fm[1])?.[1]?.trim();
}

/**
 * The Omega file a site-owned page stands in for: the page's frontmatter `sourcePath`, else
 * `docs/public-docs/<slug>.md`. Returns null when neither exists in the Omega checkout.
 */
export function siteOwnedUpstream({ omegaDir, slug, pageText }) {
  const candidates = [];
  const sourcePath = frontmatterSourcePath(pageText);
  if (sourcePath) candidates.push(sourcePath);
  candidates.push(`docs/public-docs/${slug}.md`);
  for (const rel of candidates) {
    const abs = path.join(omegaDir, ...rel.split('/'));
    if (existsSync(abs) && statSync(abs).isFile()) return { path: rel, abs };
  }
  return null;
}

/**
 * The reviewed pair for a site-owned page that has an upstream source: the upstream path and the
 * sha256 of the upstream file and of the page. Returns null when the page has no upstream source.
 */
export function siteOwnedPin({ omegaDir, slug, pageBytes }) {
  const upstream = siteOwnedUpstream({ omegaDir, slug, pageText: pageBytes.toString('utf8') });
  if (!upstream) return null;
  return { source: upstream.path, upstreamSha256: sha256(readFileSync(upstream.abs)), siteSha256: sha256(pageBytes) };
}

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
 * Verify Omega site-owned policy bounds, per-page reason uniqueness, content drift between each
 * site-owned page and its upstream source, and source path:line citation integrity against the
 * locked Omega checkout.
 *
 * Content drift: a site-owned page whose upstream source exists in the checkout must have a
 * `siteOwnedUpstream` pin recording the sha256 of that source and of the page as they were when
 * the difference between them was last reviewed. A change on either side fails the check until
 * it is carried to the other side (or the site-only difference is re-reviewed) and the page is
 * re-pinned, so a fix can no longer strand in the Omega repository or on this site. A reason that
 * says the page has no upstream source fails when that source exists.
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

  const pins = policyJson?.siteOwnedUpstream ?? {};
  const siteOwnedSet = new Set(siteOwned);
  for (const slug of Object.keys(pins)) {
    if (!siteOwnedSet.has(slug)) {
      errors.push(`siteOwnedUpstream pins "${slug}", which is not in siteOwnedPages; remove the pin`);
    }
  }
  for (const slug of siteOwned) {
    const pagePath = path.join(stagedOmegaDir, `${slug}.mdx`);
    if (!existsSync(pagePath)) continue;
    const pageBytes = readFileSync(pagePath);
    const actual = siteOwnedPin({ omegaDir, slug, pageBytes });
    const pin = pins[slug];
    if (!actual) {
      if (pin) {
        errors.push(
          `siteOwnedUpstream pins "${slug}" to "${pin.source}", which does not exist in the locked Omega checkout; remove the pin`
        );
      }
      continue;
    }
    const reason = typeof reasons[slug] === 'string' ? reasons[slug] : '';
    if (NO_UPSTREAM_CLAIM_RE.test(reason)) {
      errors.push(
        `siteOwnedReasons "${slug}" says the page has no upstream source, but "${actual.source}" exists in the locked Omega checkout; correct the reason`
      );
    }
    if (!pin) {
      errors.push(
        `site-owned "${slug}" differs from its upstream source "${actual.source}" with no reviewed siteOwnedUpstream pin; unfreeze the page (sync it from upstream) or review the difference and ${REPIN_HINT}`
      );
      continue;
    }
    if (pin.source !== actual.source) {
      errors.push(
        `siteOwnedUpstream "${slug}" is pinned to "${pin.source}", but the page's upstream source is "${actual.source}"; review it and ${REPIN_HINT}`
      );
      continue;
    }
    if (pin.upstreamSha256 !== actual.upstreamSha256) {
      errors.push(
        `upstream "${actual.source}" changed after site-owned "${slug}" was last reviewed against it; carry the upstream change into the site page (or unfreeze it), then ${REPIN_HINT}`
      );
    }
    if (pin.siteSha256 !== actual.siteSha256) {
      errors.push(
        `site-owned "${slug}" changed after it was last reviewed against upstream "${actual.source}"; carry the change into the Omega source (or confirm it is site-only), then ${REPIN_HINT}`
      );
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
