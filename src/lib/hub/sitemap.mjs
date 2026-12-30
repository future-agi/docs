/**
 * Hub routes that carry a noindex and only forward or say an entry is gone: the old
 * /hub/<id> URLs, /hub/makers, and the registry's redirect and tombstone pages.
 * The sitemap leaves them out.
 */
import { LEGACY_IDS } from './legacy.mjs';
import { entryPagePlan } from './registry.mjs';

export function hubNoindexRoutes(registry) {
  const out = new Set(['/hub/makers', ...LEGACY_IDS.map((id) => `/hub/${id}`)]);
  for (const page of entryPagePlan(registry)) {
    if (page.kind === 'redirect' || page.kind === 'tombstone') out.add(`/hub/${page.ref}`);
  }
  return out;
}
