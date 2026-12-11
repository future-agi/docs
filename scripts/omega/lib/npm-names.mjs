/**
 * Recorded npm coordinates for published consumers, manifest-derived paths for checkout examples,
 * and explicit release wording for packages absent from ship. No publication names are invented.
 * The distribution pin is independent of the docs source pin; future ship additions map normally.
 */
import { readFileSync } from 'node:fs';
import { mapCheckoutNames } from './npm-checkout.mjs';
import { descriptionFields, packageNameContext, proseContext } from './npm-context.mjs';
export { readWorkspaceDirs } from './npm-checkout.mjs';

export const distribution = JSON.parse(readFileSync(new URL('./npm-distribution.json', import.meta.url), 'utf8'));
const namesFor = (d) => new Map([
  [d.ship.cli, d.names.npm],
  ...d.ship.libraries.map((name) => [name, `${d.names.npm}-${name.slice('@omega/'.length)}`])
]);
export const npmNames = namesFor(distribution);
const NAME = '[a-z0-9]+(?:-[a-z0-9]+)*';
const BEFORE = String.raw`(?:(?<![A-Za-z0-9_@])|(?<=\\[nrt]))`;
const PACKAGE = new RegExp(`${BEFORE}@omega/(${NAME})(?![A-Za-z0-9_*-])`, 'g');
// Include surrounding noun-phrase words so previews can extend them rather than duplicate them.
const PACKAGE_PHRASE = new RegExp(`((?<![\\w])(?:[Tt]he|[Aa]n?|[Tt]his|[Tt]hat|[Ee]ach|[Ee]very|[Oo]ur|[Yy]our|[Ii]ts|[Mm]y|[Tt]heir)[ \\t]+)?${PACKAGE.source}([ \\t]+package\\b)?`, 'g');
const GUARD_TOKEN = /@omega\/[^\s<>"'`\\]*/gi;
const bare = (name) => name.replace(/-provider$/, ' provider');
const unpublished = (name) => `the ${name} package, which is not published to npm in this release`;
const comment = (name) => `// the ${bare(name)} package is not published to npm in this release and is built from the omega repo`;

export function newNameReport() {
  return { mapped: 0, unmapped: new Map(), scope: new Map(), other: new Map() };
}
const note = (table, key, where) => {
  if (!table.has(key)) table.set(key, new Set());
  table.get(key).add(where);
};

export function classifyRemaining(token) {
  const match = new RegExp(`^@omega/(${NAME})(?![A-Za-z0-9_*-])`).exec(token);
  if (match) return { kind: npmNames.has(`@omega/${match[1]}`) ? 'other' : 'unmapped', key: `@omega/${match[1]}` };
  if (/^@omega\/(?:$|[*.,:;)\]}$])/.test(token)) {
    const interpolated = /^@omega\/\$\{[^}]*\}?/.exec(token);
    const key = interpolated ? interpolated[0] : token.replace(/[,;:)\]}]+$/, '');
    return { kind: 'scope', key: /^@omega\/\.{2,}$/.test(key) ? key : key.replace(/\.$/, '') };
  }
  return { kind: 'other', key: token };
}

/** plainText() removes scoped code references before previews are assembled. Recover only
 * manifest-known unpublished names (or scoped names present on this page), only in previews. */
function scopeDescriptionNames(text, options, names) {
  const candidates = new Set([
    ...[...(options.workspaceDirs?.keys() ?? [])].filter((name) => /^@omega\/[a-z0-9-]+$/.test(name)),
    ...[...text.matchAll(PACKAGE)].map((match) => `@omega/${match[1]}`)
  ].filter((name) => !names.has(name)).map((name) => name.slice('@omega/'.length)));
  if (!candidates.size) return text;
  const bareName = new RegExp(`(?<![\\w/@.-])(${[...candidates].sort((a, b) => b.length - a.length).join('|')})(?![\\w/#-]|\\.[a-zA-Z0-9])`, 'g');
  for (const { start, end } of descriptionFields(text).reverse()) {
    const value = text.slice(start, end);
    text = text.slice(0, start) + value.replace(bareName, (whole, name, offset) => {
      // A CLI subcommand in a plain-text preview is not a package mention.
      if (/\bomega\s+$/.test(value.slice(0, offset))) return whole;
      return `@omega/${name}`;
    }) + text.slice(end);
  }
  return text;
}

/** Prose is Markdown-aware; sidebar, bare and shard metadata never get release phrases. */
export function mapPackageNames(text, options = {}) {
  if (typeof text !== 'string') return text;
  const { report = null, where = '', context = 'prose' } = options;
  const names = options.distribution ? namesFor(options.distribution) : npmNames;
  // Accept the previous producer's exact wording when composing already-generated pages too.
  text = text.replace(/[Tt]he ([a-z0-9]+(?:-[a-z0-9]+)*(?: provider)?) package, which is not published to npm in this release/g,
    (_, name) => `@omega/${name.replace(/ provider$/, '-provider')}`);
  if (context === 'prose') text = scopeDescriptionNames(text, options, names);
  if (!/@(?:omega\/|future-agi\/omega)/i.test(text)) return text;
  const recordUnpublished = (name) => { if (report) note(report.unmapped, `@omega/${name}`, where); };
  let out = mapCheckoutNames(text, { ...options, names });
  if (context === 'prose') {
    // Inline import instructions are code too (for example a page's **Import:** bullet).
    out = out.replace(/`([^`\n]+)`/g, (whole, code) => {
      const m = /^(?:import|export)\b.*['"]@omega\/([a-z0-9-]+)(?:\/[^'"]*)?['"];?$/.exec(code);
      if (!m || names.has(`@omega/${m[1]}`)) return whole;
      recordUnpublished(m[1]);
      return '`' + comment(m[1]) + '`';
    });
    // Replace the entire declaration, including multiline imports, never a partial import statement.
    out = out.replace(/^[ \t]*(?:import|export)\s+(?:(?:type\s+)?(?:\{[^}]*\}|\*[^;\n]*?|[A-Za-z_$][\w$]*(?:\s*,\s*\{[^}]*\})?)\s+from\s+)?(["'])([^"'\n]+)\1[ \t]*;?[ \t]*(?=\n|$)/gm,
      (whole, quote, specifier) => {
        const match = /^@omega\/([a-z0-9-]+)(?:\/|$)/.exec(specifier);
        if (!match || names.has(`@omega/${match[1]}`)) return whole;
        recordUnpublished(match[1]);
        return comment(match[1]);
      });
    out = out.replace(/^.*(?:require|import)\(['"`]@omega\/([a-z0-9-]+)(?:\/[^'"`\n]*)?['"`]\).*$/gm,
      (whole, name) => {
        if (names.has(`@omega/${name}`) || /^\s*(?:export\s+)?(?:type|interface)\b/.test(whole)) return whole;
        recordUnpublished(name);
        return comment(name);
      });
  }
  // Preserve the real parent directory; do not manufacture a node_modules path or install command.
  out = out.replace(/node_modules\/@omega\/(?=[`"'\s]|$)/g, 'node_modules/');
  out = out.replace(/(?:npm (?:install|i)|pnpm add|yarn add|bun add) @omega\/(?:\.\.\.|\*)/g, 'install from the Omega workspace scope');
  // A scope wildcard describes a set of checkout packages, not an installable npm name.
  // Keep literal `@omega/` and `@omega/*` scope warnings (e.g., "The `@omega/` names",
  // "unrelated `@omega/*` registry packages", "the `@omega/*` packages") intact so readers
  // do not lose the warning against the third-party @omega npm scope.
  out = out.replace(new RegExp(`${BEFORE}@omega/(?:\\*|\\.{3}|\\$\\{[^}]+\\}|(?=[\\s\x60"'.,;)\\]]|$))`, 'g'), (token, offset) => {
    if ((token === '@omega/' || token === '@omega/*') && out[offset - 1] === '`') {
      const after = out.slice(offset + token.length);
      const before = out.slice(Math.max(0, offset - 20), offset);
      if (/^`\s+(?:names|registry|scope|packages)\b/i.test(after) || /(?:and|unrelated|the|those)\s+`$/i.test(before)) {
        return token;
      }
    }
    if (report) note(report.scope, token, where);
    return 'Omega workspace packages';
  });
  const prose = context === 'prose' ? proseContext(out) : null;
  const seen = new Set();
  const previewSeen = new Set();
  out = out.replace(PACKAGE_PHRASE, (whole, determiner = '', name, noun = '', offset) => {
    const packageOffset = offset + determiner.length;
    const tokenEnd = packageOffset + '@omega/'.length + name.length;
    const surround = (value) => determiner + value + noun;
    const mapped = names.get(`@omega/${name}`);
    if (mapped !== undefined) {
      if (report) report.mapped += 1;
      return surround(mapped);
    }
    // Preserve filesystem paths inside node_modules/@omega/<pkg>/... (e.g. in-image Python launcher paths).
    if (out.slice(Math.max(0, packageOffset - 13), packageOffset) === 'node_modules/') {
      return whole;
    }
    recordUnpublished(name);
    const workspaceDir = options.workspaceDirs?.get(`@omega/${name}`);
    if (workspaceDir) {
      const before = out.slice(Math.max(0, packageOffset - 24), packageOffset);
      if (/^[/#]/.test(out.slice(tokenEnd)) || /\bfrom\s+`?$/.test(before)) {
        return surround(workspaceDir);
      }
    }
    if (!prose || prose.isBare(packageOffset) || /^[/#]/.test(out.slice(tokenEnd))) return surround(name);
    const field = prose.descriptionAt(packageOffset);
    // description is the page's lead; metaDescription is a separately displayed preview.
    const mentions = field?.key === 'metaDescription' ? previewSeen : seen;
    const first = !mentions.has(name);
    mentions.add(name);
    if (!first || prose.disclosed(packageOffset, name)) return surround(name);
    if (!field) return surround(unpublished(name));
    // Preserve an existing determiner and package noun, adding only the missing words.
    let wording = `${determiner || (prose.startsSentence(offset) ? 'The ' : 'the ')}${name}${noun || ' package'}, which is not published to npm in this release`;
    if (/^\s+[\w`*]/.test(out.slice(offset + whole.length))) wording += ',';
    return wording;
  });
  if (report) {
    for (const token of out.match(GUARD_TOKEN) ?? []) {
      const { kind, key } = classifyRemaining(token);
      note(report[kind], key, where);
    }
  }
  return out;
}

/** Map string values, not object keys. Headings' ids and source/provenance paths remain untouched. */
export function mapPackageNamesDeep(value, options = {}) {
  if (typeof value === 'string') return mapPackageNames(value, options);
  if (Array.isArray(value)) return value.map((item) => mapPackageNamesDeep(item, options));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapPackageNamesDeep(item, {
      ...options, context: packageNameContext(key, options.context)
    })]));
  }
  return value;
}

export function describeNameReport(report, limit = 6) {
  const places = (set) => {
    const list = [...set].sort();
    return `${list.slice(0, limit).join(', ')}${list.length > limit ? `, … (${list.length} in all)` : ''}`;
  };
  const lines = [`${report.mapped} package-name occurrence(s) mapped to the recorded publish names`];
  const sections = [
    ['unmapped', 'UNPUBLISHED (absent from ship; release wording or bare name)'],
    ['scope', 'scope mention(s) described as Omega workspace packages'],
    ['other', 'other @omega/ token(s) (left as written)']
  ];
  for (const [kind, label] of sections) {
    for (const [key, set] of [...report[kind]].sort(([a], [b]) => (a < b ? -1 : 1))) {
      lines.push(`${label}: ${key} on ${set.size} place(s): ${places(set)}`);
    }
  }
  return lines;
}
