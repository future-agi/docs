/** Markdown presentation contexts for unpublished package names; no package allowlist lives here. */
export function packageNameContext(key, parent = 'prose') {
  if (parent === 'sidebar' || parent === 'bare') return parent;
  if (/^(?:title|headings|name|importPath|importPaths|specifier|type|types|signature|signatures)$/.test(key)) return 'bare';
  if (/^(?:markdown|twin|lead|summary|description|message|remarks|details)$/.test(key)) return 'prose';
  return parent;
}

/** Generated YAML descriptions are plain text, even when derived from Markdown code or links. */
export function descriptionFields(text) {
  const frontmatter = /^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)(?:\r?\n|$)/.exec(text)?.[0];
  if (!frontmatter) return [];
  return [...frontmatter.matchAll(/^(description|metaDescription)[ \t]*:[ \t]*([^\n]*(?:\n[ \t]+[^\n]*)*)/gm)]
    .map((match) => ({ key: match[1], start: match.index + match[0].length - match[2].length, end: match.index + match[0].length }));
}

/** Offsets are computed on the complete Markdown string, before replacements change its length. */
export function proseContext(text) {
  const descriptions = descriptionFields(text);
  const descriptionAt = (index) => descriptions.find(({ start, end }) => start <= index && index < end);
  const ranges = [];
  const add = (start, end) => ranges.push([start, end]);
  const lines = text.split('\n');
  const starts = [];
  let offset = 0;
  for (const line of lines) { starts.push(offset); offset += line.length + 1; }
  let fence = null;
  let frontmatter = lines[0]?.trim() === '---';
  const tableDivider = (line) => /^\s*\|?\s*:?-{3,}:?\s*\|(?:\s*:?-{3,}:?\s*\|?)+\s*$/.test(line ?? '');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const start = starts[i];
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      add(start, start + line.length);
      if (mark?.[0] === fence[0] && mark.length >= fence.length && /^\s*(?:`+|~+)\s*$/.test(line)) fence = null;
      continue;
    }
    if (mark) { fence = mark; add(start, start + line.length); continue; }
    if (frontmatter) {
      if (i > 0 && /^(?:---|\.\.\.)\s*$/.test(line)) frontmatter = false;
      // Only description fields are prose; provenance, titles and other metadata stay bare.
      add(start, start + line.length);
      continue;
    }
    if (/^\s{0,3}#{1,6}(?:\s|$)/.test(line) || (/^\s*(?:=+|-+)\s*$/.test(lines[i + 1] ?? '') && line.trim())) {
      add(start, start + line.length);
    }
    if (/^\s*\|/.test(line)) add(start, start + line.length);
    if (tableDivider(line)) {
      if (i > 0) add(starts[i - 1], start);
      let j = i;
      while (j < lines.length && lines[j].includes('|') && lines[j].trim()) {
        add(starts[j], starts[j] + lines[j].length);
        j++;
      }
    }
    // Type expressions are references, not executable dynamic import instructions.
    if (/^\s*(?:export\s+)?(?:type|interface)\b/.test(line)) add(start, start + line.length);
  }
  // Backtick runs must have equally sized closing runs. Newlines inside code spans are legal.
  for (const match of text.matchAll(/(`+)([\s\S]*?)\1(?!`)/g)) add(match.index, match.index + match[0].length);
  // Inline and reference links (including nested code/bracket labels), destinations and autolinks.
  for (const match of text.matchAll(/!?\[(?:[^\[\]\n]|\[[^\]\n]*\])*\](?:\([^\n]*?\)|\[[^\]\n]*\])/g)) add(match.index, match.index + match[0].length);
  for (const match of text.matchAll(/<[^>\n]+>|^\s*\[[^\]\n]+\]:[^\n]*$/gm)) add(match.index, match.index + match[0].length);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const range of ranges) {
    const previous = merged.at(-1);
    if (previous && range[0] <= previous[1]) previous[1] = Math.max(previous[1], range[1]);
    else merged.push([...range]);
  }
  const isBare = (index) => {
    if (descriptionAt(index)) return false;
    let lo = 0, hi = merged.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (merged[mid][0] <= index) lo = mid + 1;
      else hi = mid;
    }
    return lo > 0 && index < merged[lo - 1][1];
  };
  // Blank lines and sentence punctuation delimit disclosures, not a soft-wrapped line break.
  const boundaries = [0];
  for (const match of text.matchAll(/[.!?](?=\s|$)|\n[ \t]*\n/g)) boundaries.push(match.index + match[0].length);
  // A preview's disclosure belongs to that field, never its neighboring YAML value.
  for (const { start, end } of descriptions) boundaries.push(start, end);
  boundaries.push(text.length);
  boundaries.sort((a, b) => a - b);
  const sentenceBounds = (index) => {
    let lo = 0, hi = boundaries.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (boundaries[mid] <= index) lo = mid + 1;
      else hi = mid;
    }
    return [boundaries[lo - 1], boundaries[lo]];
  };
  const startsSentence = (index) => /^[\s"'|>+-]*$/.test(text.slice(sentenceBounds(index)[0], index));
  const disclosed = (index, name) => {
    const sentence = text.slice(...sentenceBounds(index));
    // The disclosure must have this package as its subject, not a catalog/draft
    // elsewhere in the sentence. Package names contain only letters, digits and hyphens.
    const subject = `(?<![\\w/-])(?:@omega/)?${name}(?![\\w/-])(?:\\s+package)?[\x60*_]*`;
    return new RegExp(`${subject}(?:\\s*,\\s*which)?\\s+is\\s+[\x60*_]*(?:private\\b|not\\s+published\\b)`, 'i').test(sentence);
  };
  return { isBare, disclosed, descriptionAt, startsSentence };
}
