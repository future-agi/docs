/**
 * JSON for an inline <script type="application/json">. Registry text is reviewed but still data: a
 * README or tagline holding "</script>" must not end the element, so every character that HTML could
 * read as markup is written as a \u escape, which JSON.parse turns back into the same text.
 */
const ESCAPES = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029' };

export function jsonForScript(value) {
  return JSON.stringify(value ?? null).replace(/[<>&\u2028\u2029]/g, (ch) => ESCAPES[ch]);
}

/**
 * A page title or description for the site layout. BaseLayout writes both, unescaped, into the page's
 * <script type="application/ld+json">, and on Hub pages they carry text nobody reviews (a publisher's
 * display name and bio). So `<` and `>` become the look-alike quotes ‹ and ›: no "</script>" or "<!--"
 * can survive, and the text still reads the same in a tab or a search result. Whitespace runs collapse to
 * one space. `undefined` stays `undefined`, so the layout's default description still applies.
 */
export function metaText(text) {
  if (text === undefined || text === null) return undefined;
  return String(text).replace(/</g, '\u2039').replace(/>/g, '\u203a').replace(/\s+/g, ' ').trim();
}
