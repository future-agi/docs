// Records the reviewed pair for site-owned Omega pages in src/data/omega-site-policy.json
// (`siteOwnedUpstream`): for each site-owned page whose upstream source exists in the Omega
// checkout, the upstream path and the sha256 of that file and of the page. check:omega
// (lib/site-drift.mjs) fails when either side changes after the pin.
//
// Re-pin a page only after carrying the change across: an upstream change into the site page,
// or a site change into the Omega source (or after confirming the difference is site-only).
//
// Usage: node scripts/omega/pin-site-owned.mjs --omega <omega checkout> [slug ...]
//   With slugs, re-pins only those pages; without, re-pins every site-owned page and drops
//   pins for pages that no longer have an upstream source. Run it against the checkout
//   check:omega uses: the omega.lock.json commit, with the staging patch applied while
//   scripts/omega/check-mode.mjs answers `staging`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteOwnedPin } from './lib/site-drift.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POLICY_FILE = path.join(ROOT, 'src', 'data', 'omega-site-policy.json');
const PAGES_DIR = path.join(ROOT, 'src', 'pages', 'docs', 'omega');

const args = process.argv.slice(2);
const omegaIndex = args.indexOf('--omega');
const omegaArg = omegaIndex === -1 ? process.env.OMEGA_REPO : args[omegaIndex + 1];
if (!omegaArg) {
  console.error('Usage: node scripts/omega/pin-site-owned.mjs --omega <omega checkout> [slug ...]');
  process.exit(2);
}
const omegaDir = path.resolve(omegaArg);
const slugs = args.filter((arg, index) => omegaIndex === -1 || (index !== omegaIndex && index !== omegaIndex + 1));

const policy = JSON.parse(readFileSync(POLICY_FILE, 'utf8'));
const siteOwned = policy.siteOwnedPages ?? [];
const unknown = slugs.filter((slug) => !siteOwned.includes(slug));
if (unknown.length > 0) {
  console.error(`not in siteOwnedPages: ${unknown.join(', ')}`);
  process.exit(2);
}

const previous = policy.siteOwnedUpstream ?? {};
const next = {};
let changed = 0;
for (const slug of siteOwned) {
  const pagePath = path.join(PAGES_DIR, `${slug}.mdx`);
  const repin = slugs.length === 0 || slugs.includes(slug);
  if (!repin) {
    if (previous[slug]) next[slug] = previous[slug];
    continue;
  }
  if (!existsSync(pagePath)) continue;
  const pin = siteOwnedPin({ omegaDir, slug, pageBytes: readFileSync(pagePath) });
  if (!pin) {
    if (previous[slug]) console.log(`unpinned ${slug} (no upstream source in ${omegaDir})`);
    continue;
  }
  const before = previous[slug];
  if (!before || before.source !== pin.source || before.upstreamSha256 !== pin.upstreamSha256 || before.siteSha256 !== pin.siteSha256) {
    changed += 1;
    console.log(`pinned ${slug} -> ${pin.source}`);
  }
  next[slug] = pin;
}

policy.siteOwnedUpstream = next;
writeFileSync(POLICY_FILE, `${JSON.stringify(policy, null, 2)}\n`);
console.log(`${Object.keys(next).length} site-owned page(s) pinned to an upstream source (${changed} updated)`);
