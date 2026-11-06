/** Public source links are opt-in build inputs, independent of the recorded source pin. */
export function validatePublicRepository(value) {
  if (value == null) return null;
  const { repo, ref } = value;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo ?? '') || /(?:^|\/)\.{1,2}(?:\/|$)/.test(repo)) {
    throw new Error('OMEGA_DOCS_PUBLIC_REPO must be an owner/repository name');
  }
  if (!ref || /^[0-9a-f]{7,40}$/i.test(ref) || /[\s~^:?*\[\\\x00-\x1f]/.test(ref) || /\.\.|@\{|\/\/|(?:^|\/)\.|\.lock(?:\/|$)|[/.]$/.test(ref) || ref.startsWith('-') || ref.startsWith('/')) {
    throw new Error('OMEGA_DOCS_PUBLIC_REF must be a branch or release tag, never a commit SHA');
  }
  return { repo, ref };
}

export function publicRepositorySetting(env = process.env) {
  const repo = env.OMEGA_DOCS_PUBLIC_REPO;
  const ref = env.OMEGA_DOCS_PUBLIC_REF;
  if (!repo && !ref) return null;
  return validatePublicRepository({ repo, ref });
}

const encodePath = (file) => file.split('/').map(encodeURIComponent).join('/');
export function publicBlob(file, anchor = '', setting = publicRepositorySetting()) {
  const value = validatePublicRepository(setting);
  return value ? `https://github.com/${value.repo}/blob/${encodeURIComponent(value.ref)}/${encodePath(file)}${anchor}` : null;
}

/** The upstream builder requires a ref even when its repository links will be removed. */
export function builderPublicRef(setting = publicRepositorySetting()) {
  return validatePublicRepository(setting)?.ref ?? 'main';
}

// Normalize upstream/authored links too: changing only provenance leaves thousands of
// builder links and old copied page links behind. Other repositories are never touched.
const INTERNAL = String.raw`https?:\/\/github\.com\/future-agi\/omega(?:\.git)?(?=[/#?\s)<>\x60"']|$)(?:\/[^\s)<>\x60"']*)?`;
function repositoryTarget(url, setting) {
  const parsed = new URL(url);
  const parts = parsed.pathname.replace(/^\/future-agi\/omega(?:\.git)?\/?/, '');
  const match = /^(blob|tree)\/([^/]+\/.+)$/.exec(parts);
  if (match) {
    // Match the builder's literal ref and its URL-normalized form before splitting
    // copied links with a single ref segment. URL.pathname keeps +, @ and % literal,
    // unlike encodePath; retain the encoded spelling for existing copied links too.
    const builderRef = builderPublicRef(setting);
    const literalPrefix = `${builderRef}/`;
    const builderPrefix = [
      literalPrefix,
      new URL(literalPrefix, parsed.origin).pathname.slice(1),
      `${encodePath(builderRef)}/`
    ].find((prefix) => match[2].startsWith(prefix));
    const filePath = builderPrefix
      ? match[2].slice(builderPrefix.length)
      : match[2].slice(match[2].indexOf('/') + 1);
    let file = filePath;
    try { file = decodeURIComponent(file); } catch {}
    return { text: file + parsed.hash, href: publicBlob(file, parsed.hash, setting) };
  }
  return { text: parts || 'Omega repository', href: setting ? `https://github.com/${setting.repo}${parts ? '/' + parts : ''}` : null };
}

export function rewriteRepositoryLinks(text, setting = publicRepositorySetting()) {
  setting = validatePublicRepository(setting);
  const internal = new RegExp(`^${INTERNAL}$`);
  let out = text.replace(/<Card\b([^\n]*?) href=\{("(?:[^"\\]|\\.)*")\}([^\n]*?)>/g, (whole, before, quoted, after) => {
    const href = JSON.parse(quoted);
    const target = internal.test(href) ? repositoryTarget(href, setting)
      : /^(?:examples|packages|docs)\//.test(href) ? { text: href, href: publicBlob(href, '', setting) } : null;
    if (!target) return whole;
    return target.href ? `<Card${before} href={${JSON.stringify(target.href)}}${after}>`
      : `<Card${before}${after}>\n\n\`${target.text}\`\n`;
  });
  out = out.replace(new RegExp(`\\[((?:[^\\[\\]\\n]|\\[[^\\]\\n]*\\])*)\\]\\((${INTERNAL})\\)`, 'g'), (whole, label, url) => {
    const target = repositoryTarget(url, setting);
    return target.href ? `[${label}](${target.href})` : `\`${target.text}\``;
  });
  out = out.replace(new RegExp(`git clone (${INTERNAL})`, 'g'), (_, url) =>
    setting ? `git clone https://github.com/${setting.repo}.git` : '# Clone the Omega repository using the URL provided with your repository access.');
  return out.replace(new RegExp(INTERNAL, 'g'), (url) => {
    const target = repositoryTarget(url, setting);
    return target.href ?? target.text;
  });
}
