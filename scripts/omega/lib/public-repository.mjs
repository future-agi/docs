import { spawnSync } from 'node:child_process';

// Configuration is rechecked for each link, but each allowed ref needs only one Git check.
const checkedRefs = new Set();
const REF_ERROR = 'OMEGA_DOCS_PUBLIC_REF must be a branch or release tag, never a commit SHA; ' +
  'SHA-like refs (7-40 hexadecimal characters, including purely numeric refs of that length) are refused even when valid Git names; use a non-SHA-like name such as v20261106; ' +
  'allowed characters: [A-Za-z0-9._/-], no "..", no leading/trailing "/", no "@{"; ' +
  'must pass git check-ref-format --allow-onelevel';

/** Public source links are opt-in build inputs, independent of the recorded source pin. */
export function validatePublicRepository(value) {
  if (value == null) return null;
  const { repo, ref, allowCommitSha = false } = value;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo ?? '') || /(?:^|\/)\.{1,2}(?:\/|$)/.test(repo)) {
    throw new Error('OMEGA_DOCS_PUBLIC_REPO must be an owner/repository name');
  }
  if (allowCommitSha && typeof ref === 'string' && /^[0-9a-f]{40}$/i.test(ref)) {
    return { repo, ref, allowCommitSha: true };
  }
  if (typeof ref !== 'string' || !ref || /[^A-Za-z0-9._/-]/.test(ref) || /^[0-9a-f]{7,40}$/i.test(ref) ||
      ref.includes('..') || ref.startsWith('/') || ref.endsWith('/') || ref.startsWith('-')) {
    throw new Error(REF_ERROR);
  }
  if (!checkedRefs.has(ref)) {
    const result = spawnSync('git', ['check-ref-format', '--allow-onelevel', ref], { stdio: 'ignore' });
    if (result.status !== 0) throw new Error(REF_ERROR);
    checkedRefs.add(ref);
  }
  return { repo, ref };
}

/**
 * When the configured public ref is a moving branch (e.g. `main`), pin blob URLs and
 * `omegaSource` to the immutable locked commit SHA so generated line links never drift.
 */
export function pinPublicRepositoryToCommit(setting, commit) {
  const validated = validatePublicRepository(setting);
  if (!validated) return null;
  if (validated.ref === 'main' && typeof commit === 'string' && /^[0-9a-f]{40}$/i.test(commit)) {
    return { repo: validated.repo, ref: commit, allowCommitSha: true };
  }
  return validated;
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
    // Allowed refs serialize identically in the builder and URL.pathname. Preserve
    // their full slash-bearing boundary; copied whole-ref-encoded links have one segment.
    const builderPrefix = `${builderPublicRef(setting)}/`;
    const filePath = match[2].startsWith(builderPrefix)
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
    if (target.href) return `[${label}](${target.href})`;
    const trimmed = label.trim();
    if (!trimmed || trimmed === target.text || trimmed === `\`${target.text}\``) return `\`${target.text}\``;
    return `${label} (\`${target.text}\`)`;
  });
  out = out.replace(new RegExp(`git clone (${INTERNAL})`, 'g'), (_, url) =>
    setting ? `git clone https://github.com/${setting.repo}.git` : '# Clone the Omega repository using the URL provided with your repository access.');
  return out.replace(new RegExp(INTERNAL, 'g'), (url) => {
    const target = repositoryTarget(url, setting);
    return target.href ?? target.text;
  });
}
