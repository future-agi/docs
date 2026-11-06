/**
 * @module omega/lib/npm-names
 *
 * Omega's workspace packages are called `@omega/<name>` inside the Omega repository, but the npm
 * scope `@omega` belongs to a third party. What Omega publishes under is recorded in its
 * `release/distribution.json` (snapshot: ./npm-distribution.json): the CLI is `@future-agi/omega`
 * and every shipped library is `@future-agi/omega-<name>`. The docs must show the published names.
 *
 * `mapPackageNames` rewrites every occurrence of a RECORDED package name in a piece of generated
 * text: module specifiers (imports, re-exports, `require`, dynamic and type imports), install
 * commands, inline code, headings, tables, link text, frontmatter and reference metadata. Only the
 * `@omega/<name>` prefix changes; an export subpath, a version tag or a `#symbol` suffix is kept.
 *
 * Nothing is invented. A package with no recorded publish name (it is not in `ship`) stays as it is
 * and is reported as UNMAPPED, and so do scope mentions that are not a package name (`@omega/*`,
 * `@omega/...`), which are reported separately. The served npm-name guard is not relaxed: those
 * tokens remain visible to it, so their source owner has to reword or hold them.
 */
import { readFileSync } from 'node:fs';

// This naming decision is newer than some pinned docs sources. Keep the source pin
// independent of the naming pin; do not silently use a developer's live checkout.
export const distribution = JSON.parse(readFileSync(new URL('./npm-distribution.json', import.meta.url), 'utf8'));

/** `@omega/<name>` -> published name, for the CLI and each shipped library. */
export const npmNames = new Map([
  [distribution.ship.cli, distribution.names.npm],
  ...distribution.ship.libraries.map((name) => [name, `${distribution.names.npm}-${name.slice('@omega/'.length)}`])
]);

const NAME = '[a-z0-9]+(?:-[a-z0-9]+)*';
// A token starts where no identifier character precedes it. The escape clause lets `\n@omega/core`
// match inside JSON or JS string source, where the character before the `@` is the `n` of `\n`.
const BEFORE = String.raw`(?:(?<![A-Za-z0-9_@])|(?<=\\[nrt]))`;
// The name must end the package name: `@omega/core-*`, `@omega/core_x` and `@omega/core-` are not `@omega/core`.
const PACKAGE = new RegExp(`${BEFORE}@omega/(${NAME})(?![A-Za-z0-9_*-])`, 'g');
// What the served npm-name guard looks for (scripts/tools/served-npm-names-check.mjs).
const GUARD_TOKEN = /@omega\/[^\s<>"'`\\]*/gi;

/** A fresh report: how many names were mapped, and which tokens are left, with the places they occur. */
export function newNameReport() {
  return { mapped: 0, unmapped: new Map(), scope: new Map(), other: new Map() };
}

const note = (table, key, where) => {
  if (!table.has(key)) table.set(key, new Set());
  table.get(key).add(where);
};

/** Classify a token the guard would flag that `mapPackageNames` left alone. */
export function classifyRemaining(token) {
  const match = new RegExp(`^@omega/(${NAME})(?![A-Za-z0-9_*-])`).exec(token);
  // A recorded name that is still here is glued to a word (`x@omega/core`): not a package of its own.
  if (match) return { kind: npmNames.has(`@omega/${match[1]}`) ? 'other' : 'unmapped', key: `@omega/${match[1]}` };
  if (/^@omega\/(?:$|[*.,:;)\]}$])/.test(token)) {
    const interpolated = /^@omega\/\$\{[^}]*\}?/.exec(token);
    const key = interpolated ? interpolated[0] : token.replace(/[,;:)\]}]+$/, '');
    return { kind: 'scope', key: /^@omega\/\.{2,}$/.test(key) ? key : key.replace(/\.$/, '') };
  }
  return { kind: 'other', key: token };
}

/**
 * Map the recorded package names in `text`. With a `report`, count what was mapped and list what
 * remains (`where` names the page or file for that list). Idempotent: published names contain no `@omega/`.
 */
export function mapPackageNames(text, { report = null, where = '' } = {}) {
  if (typeof text !== 'string' || !/@omega\//i.test(text)) return text;
  const out = text.replace(PACKAGE, (whole, name) => {
    const mapped = npmNames.get(`@omega/${name}`);
    if (mapped === undefined) return whole;
    if (report) report.mapped += 1;
    return mapped;
  });
  if (report) {
    for (const token of out.match(GUARD_TOKEN) ?? []) {
      const { kind, key } = classifyRemaining(token);
      note(report[kind], key, where);
    }
  }
  return out;
}

/** A copy of a JSON-like value with every string value mapped (object keys are not touched). */
export function mapPackageNamesDeep(value, options = {}) {
  if (typeof value === 'string') return mapPackageNames(value, options);
  if (Array.isArray(value)) return value.map((item) => mapPackageNamesDeep(item, options));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapPackageNamesDeep(item, options)]));
  }
  return value;
}

/** Report lines for a sync: counts, then each remaining token with up to `limit` places. */
export function describeNameReport(report, limit = 6) {
  const places = (set) => {
    const list = [...set].sort();
    return `${list.slice(0, limit).join(', ')}${list.length > limit ? `, … (${list.length} in all)` : ''}`;
  };
  const lines = [`${report.mapped} package-name occurrence(s) mapped to the recorded publish names`];
  const sections = [
    ['unmapped', 'UNMAPPED (no recorded publish name; left as written)'],
    ['scope', 'scope mention(s) that are not a package name (left as written)'],
    ['other', 'other @omega/ token(s) (left as written)']
  ];
  for (const [kind, label] of sections) {
    for (const [key, set] of [...report[kind]].sort(([a], [b]) => (a < b ? -1 : 1))) {
      lines.push(`${label}: ${key} on ${set.size} place(s): ${places(set)}`);
    }
  }
  return lines;
}
