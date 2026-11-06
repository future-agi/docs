/** Rewrite module specifiers in examples, never package mentions or install commands. */
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// This naming decision is newer than some pinned docs sources. Keep the source pin
// independent of the naming pin; do not silently use a developer's live checkout.
export const distribution = JSON.parse(readFileSync(new URL('./npm-distribution.json', import.meta.url), 'utf8'));
export const npmNames = new Map([
  [distribution.ship.cli, distribution.names.npm],
  ...distribution.ship.libraries.map((name) => [name, `${distribution.names.npm}-${name.slice('@omega/'.length)}`])
]);

export function newNpmStats() {
  return { rewritten: 0, unmapped: [] };
}

/** Exact package match; retain the complete export subpath. Unknown names stay unchanged. */
export function publishedSpecifier(specifier) {
  const match = /^(@omega\/[^/]+)(\/.*)?$/.exec(specifier);
  if (!match) return specifier;
  const name = npmNames.get(match[1]);
  return name === undefined ? null : name + (match[2] ?? '');
}

const LANGUAGES = new Set(['', 'js', 'javascript', 'jsx', 'ts', 'typescript', 'tsx', 'mjs', 'cjs', 'mts', 'cts']);

/**
 * Parse only JS/TS fences. Editing literal ranges rather than printing the AST keeps
 * every other byte (including quotes, formatting and comments) intact. TypeScript's
 * parser also handles partial examples without requiring a project or resolving imports.
 */
export function rewriteNpmSpecifiers(code, { language = 'ts', stats = newNpmStats(), page = null } = {}) {
  if (!LANGUAGES.has(language) || !code.includes('@omega/')) return code;
  const kind = language === 'tsx' || language === 'jsx' ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile('example.ts', code, ts.ScriptTarget.Latest, true, kind);
  const edits = [];
  const seen = new Set();
  const literal = (node) => {
    if (!node || !ts.isStringLiteralLike(node) || seen.has(node.pos)) return;
    seen.add(node.pos);
    const mapped = publishedSpecifier(node.text);
    if (mapped === node.text) return;
    const start = node.getStart(source);
    if (mapped === null) {
      stats.unmapped.push({ page, line: source.getLineAndCharacterOfPosition(start).line + 1, specifier: node.text });
      return;
    }
    // Only the package prefix changes. Preserve the raw subpath and quote spelling;
    // unusual escaped literals remain visible for the unchanged served-name guard.
    const raw = code.slice(start + 1, node.end - 1);
    if (!raw.startsWith('@omega/')) return;
    const slash = raw.indexOf('/', '@omega/'.length);
    const packageEnd = slash < 0 ? raw.length : slash;
    const published = npmNames.get(raw.slice(0, packageEnd));
    if (!published) return;
    edits.push({ start: start + 1, end: start + 1 + packageEnd, text: published });
    stats.rewritten += 1;
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) literal(node.moduleSpecifier);
    else if (ts.isExternalModuleReference(node)) literal(node.expression);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) literal(node.argument.literal);
    else if (ts.isCallExpression(node) && (
      node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require')
    )) literal(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    code = code.slice(0, edit.start) + edit.text + code.slice(edit.end);
  }
  return code;
}
