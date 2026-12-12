/** SGR colours for the cast player: text -> [{ text, fg, bg, bold, dim, italic, underline }]. */
const BASIC = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];

export function parseAnsi(text) {
  const spans = [];
  let state = {};
  const re = /\x1b\[([0-9;]*)m/g;
  let last = 0;
  const push = (chunk) => { if (chunk) spans.push({ text: chunk, ...state }); };
  let match;
  while ((match = re.exec(text)) !== null) {
    push(text.slice(last, match.index));
    last = re.lastIndex;
    const codes = match[1] === '' ? [0] : match[1].split(';').map(Number);
    for (let i = 0; i < codes.length; i += 1) {
      const c = codes[i];
      if (c === 0) state = {};
      else if (c === 1) state = { ...state, bold: true };
      else if (c === 2) state = { ...state, dim: true };
      else if (c === 3) state = { ...state, italic: true };
      else if (c === 4) state = { ...state, underline: true };
      else if (c === 22) { const { bold, dim, ...rest } = state; state = rest; }
      else if (c >= 30 && c <= 37) state = { ...state, fg: BASIC[c - 30] };
      else if (c >= 90 && c <= 97) state = { ...state, fg: `bright-${BASIC[c - 90]}` };
      else if (c >= 40 && c <= 47) state = { ...state, bg: BASIC[c - 40] };
      else if (c === 39) { const { fg, ...rest } = state; state = rest; }
      else if (c === 49) { const { bg, ...rest } = state; state = rest; }
      else if ((c === 38 || c === 48) && codes[i + 1] === 5) { i += 2; }
      else if ((c === 38 || c === 48) && codes[i + 1] === 2) { i += 4; }
    }
  }
  push(text.slice(last));
  return spans;
}

/** Remove every escape sequence (for "Copy text" and the last-lines preview). */
export const stripAnsi = (text) => text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
