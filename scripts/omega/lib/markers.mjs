/**
 * @module omega/lib/markers
 *
 * The structure markers lib/twin-markers.mjs makes Omega's builder write into the Markdown
 * twins, one per line:
 *
 *   <!-- omega-sync {"open":"tabs","sync":"reader"} -->
 *   <!-- omega-sync {"open":"tab","label":"By hand"} -->
 *   <!-- omega-sync {"close":"tabs"} -->
 *
 * and the same for `cards` (with `cols` and `icons`), `steps` and `hero`. `tab` has no
 * closer: a panel runs to the next `tab` or to the group's `close`.
 */

export const MARKER_PREFIX = 'omega-sync';
const MARKER = new RegExp(`^\\s*<!--\\s*${MARKER_PREFIX}\\s+(\\{.*\\})\\s*-->\\s*$`);
const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;

/** The marker line for one directive. */
export function markerLine(data) {
  return `<!-- ${MARKER_PREFIX} ${JSON.stringify(data)} -->`;
}

/** The marker on a line: { open|close, ... }, or null. */
export function readMarkerLine(line) {
  if (!line.includes(MARKER_PREFIX)) return null;
  const match = MARKER.exec(line);
  if (!match) return null;
  try {
    const data = JSON.parse(match[1]);
    return typeof data.open === 'string' || typeof data.close === 'string' ? data : null;
  } catch {
    return null;
  }
}

function fenceOf(line) {
  const match = FENCE.exec(line);
  if (!match || (match[1][0] === '`' && match[2].includes('`'))) return null;
  return match[1];
}

const closesFence = (line, marker) => {
  const match = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
  return Boolean(match && match[1][0] === marker[0] && match[1].length >= marker.length);
};

/**
 * Visit the lines in [from, to) that are outside fenced code (fence lines are skipped).
 * `visit(index, line)` may return true to stop.
 */
export function scanOutsideFences(lines, from, to, visit) {
  for (let index = from; index < to; index += 1) {
    const fence = fenceOf(lines[index]);
    if (fence) {
      index += 1;
      while (index < to && !closesFence(lines[index], fence)) index += 1;
      continue;
    }
    if (visit(index, lines[index])) return;
  }
}

/** The index of the marker that closes the `name` container opened at `from`, or -1. */
export function findMarkerClose(lines, from, name) {
  let depth = 0;
  let found = -1;
  scanOutsideFences(lines, from + 1, lines.length, (index, line) => {
    const marker = readMarkerLine(line);
    if (!marker) return false;
    if (marker.open === name) depth += 1;
    else if (marker.close === name) {
      if (depth === 0) {
        found = index;
        return true;
      }
      depth -= 1;
    }
    return false;
  });
  return found;
}

/**
 * The panels of a tab group whose lines are `inner` (the lines between its opener and its
 * closer): [{ label, lines }]. Tabs of a nested group belong to that group.
 */
export function tabPanels(inner) {
  const panels = [];
  let depth = 0;
  scanOutsideFences(inner, 0, inner.length, (index, line) => {
    const marker = readMarkerLine(line);
    if (!marker) return false;
    if (marker.open === 'tabs') depth += 1;
    else if (marker.close === 'tabs') depth -= 1;
    else if (marker.open === 'tab' && depth === 0) {
      if (panels.length > 0) panels[panels.length - 1].to = index;
      panels.push({ label: String(marker.label ?? ''), from: index + 1, to: inner.length });
    }
    return false;
  });
  return panels.map((panel) => ({ label: panel.label, lines: inner.slice(panel.from, panel.to) }));
}

/** Whether `lines` hold a structure marker outside fences. */
export function hasMarkers(lines) {
  let found = false;
  scanOutsideFences(lines, 0, lines.length, (index, line) => {
    found = readMarkerLine(line) !== null;
    return found;
  });
  return found;
}
