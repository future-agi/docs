import routes from '../data/excluded-routes.json' with { type: 'json' };
import release from '../data/excluded-routes-release.json' with { type: 'json' };
import { resolveExclusions } from './excluded-routes-release.mjs';

// One immutable decision for every consumer. Null receipts retain candidate A's
// exclusions; malformed or stale receipts fail module evaluation (and the build).
// Use cwd like the reference/llms loaders: Astro bundles modules into dist/.
export const exclusionDecision = resolveExclusions(routes, release);
export const { excludedRoutes, hasExcludedRoutes, isExcludedRoute } = exclusionDecision;
export { resolveExclusions } from './excluded-routes-release.mjs';
