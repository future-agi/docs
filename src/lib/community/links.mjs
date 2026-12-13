/**
 * One rule for every community link: a docs page when the menu lists it, else the GitHub file when the
 * repository is public, else nothing. A link that would 404 is never returned.
 */
export function makeLinker({ on, known, repoUrl, branch = 'dev' }) {
  const docs = (hrefs) => (hrefs ?? []).find((href) => known(href.split('#')[0]));
  const blob = (file) => (on ? `${repoUrl}/blob/${branch}/${file}` : undefined);
  const github = (path) => (on ? `${repoUrl}/${path}` : undefined);
  /** { href, external } or null */
  const pick = (hrefs, file) => {
    const doc = docs(hrefs);
    if (doc) return { href: doc, external: false };
    const url = file ? blob(file) : undefined;
    return url ? { href: url, external: true } : null;
  };
  return { docs, blob, github, pick };
}
