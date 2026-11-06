import { parse, postprocess, preprocess } from 'micromark';
import { hasHiddenRoutes, isHiddenRoute } from './hidden-routes.mjs';

/** Remove links in llms-full index-page content without reformatting prose/code. */
export function unlinkHiddenMarkdown(content, base) {
  if (!hasHiddenRoutes) return content;
  const events = postprocess(parse().document().write(preprocess()(content, undefined, true)));
  const units = [];
  let current;
  const text = (token) => content.slice(token.start.offset, token.end.offset);
  const identifier = (value) => value.replace(/\s+/g, ' ').trim().toUpperCase();
  for (const [event, token] of events) {
    if (event !== 'enter') continue;
    if (token.type === 'link' || token.type === 'definition') {
      current = { token };
      units.push(current);
    } else if (current && token.start.offset < current.token.end.offset) {
      if (token.type === 'labelText' && !current.label) current.label = token;
      if (token.type === 'resourceDestinationString' || token.type === 'definitionDestinationString') current.href = text(token);
      if (token.type === 'referenceString' || token.type === 'definitionLabelString') current.reference = text(token);
    }
  }
  const definitions = new Map();
  for (const unit of units) {
    if (unit.token.type !== 'definition') continue;
    const key = identifier(unit.reference || '');
    if (!definitions.has(key)) definitions.set(key, unit.href);
  }
  const edits = [];
  for (const unit of units) {
    const label = unit.label ? text(unit.label) : '';
    const href = unit.href || definitions.get(identifier(unit.reference || label));
    if (!isHiddenRoute(href, base)) continue;
    edits.push({ start: unit.token.start.offset, end: unit.token.end.offset, value: label });
  }
  // Token offsets refer to the original bytes. Applying from the end preserves
  // all other whitespace, nested emphasis, inline code, and fenced examples.
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    content = content.slice(0, edit.start) + edit.value + content.slice(edit.end);
  }
  return content;
}
