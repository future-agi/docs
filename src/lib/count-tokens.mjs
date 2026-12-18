/**
 * Omega's count tokens: `<!-- n: key -->75<!-- /n -->` marks a number in its prose so a docs
 * gate can check it against the code. A reader must only ever see the number. Omega's own
 * builder strips the two comments from page bodies, but a page's lead (pages.json) keeps
 * them, and Omega cuts a lead at 200 characters, which can split a token in half.
 *
 * Used by the Omega sync (scripts/omega/lib/twin.mjs) and, as a guard, by the layouts that
 * print a description, so a token can reach neither the page nor its meta tags.
 */

/** `text` with every count token replaced by its value, and any half token (a cut lead) removed. */
export function stripCountTokens(text) {
  return String(text ?? '')
    .replace(/<!--\s*n:[^>]*?-->([\s\S]*?)<!--\s*\/n\s*-->/g, '$1')
    .replace(/<!--\s*\/?n(?::[^>]*?)?\s*-->/g, '')
    .replace(/<!--(?![\s\S]*-->)[\s\S]*$/, '')
    .replace(/[ \t]+$/, '');
}

/** Whether `text` still carries a count token or a piece of one. */
export const hasCountToken = (text) => /<!--\s*\/?n[\s:]|&lt;!--\s*\/?n[\s:]/.test(String(text ?? ''));
