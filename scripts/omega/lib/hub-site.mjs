import { sitePolicy } from './site-policy.mjs';
import { npmNames } from './npm-names.mjs';

/** Presentation only: never rewrite the source capture or claim this is verbatim output. */
export function normalizeHubText(text, stats, { workspaceDirs = new Map() } = {}) {
  const words = sitePolicy.texts;
  const inverse = new Map([...npmNames].map(([internal, published]) => [published, internal]));
  let foundCapture = false;
  let out = text.replace(/```(?:text|txt|plaintext)[^\n]*\n[\s\S]*?\n```/g, (block, offset) => {
    if (!block.includes('$ omega hub add ') || !block.includes('It imports ')) return block;
    foundCapture = true;
    const normalized = block.replace(/@omega\/[a-z0-9-]+|@future-agi\/omega(?:-[a-z0-9-]+)?/g, (name) => {
      const internal = inverse.get(name) ?? name;
      const dir = workspaceDirs.get(internal);
      if (!dir) throw new Error(`Hub output has no workspace path for ${internal}`);
      return dir;
    });
    return text.slice(0, offset).trimEnd().endsWith(words['spot3.served-notice'])
      ? normalized : words['spot3.served-notice'] + '\n\n' + normalized;
  });
  const row = words['spot3.row211'];
  if (!out.includes(row)) out = out.replace(/^\| `It imports [^\n]+$/m, row);
  // The approved Markdown is kept byte-exact in the data file. Only its link destination
  // changes to this site's route, like every upstream .md link in the converter.
  const limit = words['spot3.hub-npm-limit'].replace('../../get-started/installation.md', '/docs/omega/get-started/installation');
  if (!out.includes(limit)) out = out.replace(/^- (?:Omega is not on npm|The CLI and shipped libraries are available on npm|\*\*npm packages: Coming soon\.\*\*)[^\n]*$/m, '- ' + limit);
  if (!foundCapture || !out.includes(row) || !out.includes(limit)) stats.siteNotes.missing.push('how-to/tools/use-the-omega-hub');
  else stats.siteNotes.applied.push('how-to/tools/use-the-omega-hub');
  return out;
}
