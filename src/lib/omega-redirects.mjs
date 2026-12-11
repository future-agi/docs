import policy from '../data/omega-site-policy.json' with { type: 'json' };

/** Retired Python/hosted-client routes land on the site's explicit release notices. */
export const omegaRedirects = Object.fromEntries(
  Object.entries(policy.redirects).map(([slug, target]) => ['/docs/omega/' + slug, target])
);
