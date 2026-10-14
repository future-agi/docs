/**
 * JSON for an inline <script type="application/json">. Registry text is reviewed but still data: a
 * README or tagline holding "</script>" must not end the element, so every character that HTML could
 * read as markup is written as a \u escape, which JSON.parse turns back into the same text.
 */
const ESCAPES = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029' };

export function jsonForScript(value) {
  return JSON.stringify(value ?? null).replace(/[<>&\u2028\u2029]/g, (ch) => ESCAPES[ch]);
}
