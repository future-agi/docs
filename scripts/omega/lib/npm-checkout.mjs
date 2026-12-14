/** Checkout identifiers are not npm coordinates. Resolve selectors from the synced manifests. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function readWorkspaceDirs(omegaDir) {
  const dirs = new Map();
  const packages = join(omegaDir, 'packages');
  if (!existsSync(packages)) return dirs;
  for (const entry of readdirSync(packages, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifest = join(packages, entry.name, 'package.json');
    if (!existsSync(manifest)) continue;
    const { name } = JSON.parse(readFileSync(manifest, 'utf8'));
    if (typeof name !== 'string' || !name.startsWith('@omega/')) continue;
    if (dirs.has(name)) throw new Error(`duplicate workspace name ${name}`);
    dirs.set(name, `packages/${entry.name}`);
  }
  return dirs;
}

const NAME = String.raw`(?:@omega/[a-z0-9]+(?:-[a-z0-9]+)*|@future-agi/omega(?:-[a-z0-9]+)*)`;
const token = () => new RegExp(`${NAME}(?![A-Za-z0-9_*-])`, 'g');

/**
 * Titled source blocks that mirror repository container/compose/env files verbatim
 * (e.g. Dockerfile, docker-compose.yml, .dockerignore, .env.example) must not be
 * rewritten by checkout-path or npm-name substitution so they stay byte-for-byte
 * faithful to upstream.
 */
export function isVerbatimSourceFence(fenceLine) {
  const match = /^\s*(?:```|~~~)[^\n]*\btitle=(["'])([^"']+)\1/.exec(fenceLine);
  if (!match) return false;
  const title = match[2].replace(/#.*$/, '');
  if (/^examples\/cookbook\//i.test(title)) return true;
  const base = title.split('/').pop() ?? '';
  return /^(?:Dockerfile(?:\.[^/]+)?|.*\.Dockerfile|(?:docker-)?compose(?:\.[^/]+)?\.ya?ml|\.dockerignore|\.env(?:\.[^/]+)?)$/i.test(base);
}

/**
 * Apply `transform` only to segments outside verbatim titled source fences,
 * preserving those fenced blocks byte-for-byte.
 */
export function preserveVerbatimSourceBlocks(text, transform) {
  if (typeof text !== 'string' || !/(?:```|~~~)[^\n]*\btitle=/.test(text)) {
    return transform(text);
  }
  const lines = text.split('\n');
  const segments = [];
  let buffer = [];
  let inFence = null; // { marker: '```' | '~~~', verbatim: boolean }

  const flush = (verbatim) => {
    if (buffer.length > 0) {
      segments.push({ verbatim, text: buffer.join('\n') });
      buffer = [];
    }
  };

  for (const line of lines) {
    const opener = /^\s*(```+|~~~+)/.exec(line);
    if (!inFence) {
      if (opener) {
        const verbatim = isVerbatimSourceFence(line);
        if (verbatim) {
          flush(false);
          inFence = { marker: opener[1][0], length: opener[1].length, verbatim: true };
          buffer.push(line);
        } else {
          inFence = { marker: opener[1][0], length: opener[1].length, verbatim: false };
          buffer.push(line);
        }
      } else {
        buffer.push(line);
      }
    } else {
      buffer.push(line);
      const closer = /^\s*(```+|~~~+)\s*$/.exec(line);
      if (closer && closer[1][0] === inFence.marker && closer[1].length >= inFence.length) {
        if (inFence.verbatim) {
          flush(true);
        }
        inFence = null;
      }
    }
  }
  flush(Boolean(inFence?.verbatim));

  return segments.map((seg) => (seg.verbatim ? seg.text : transform(seg.text))).join('\n');
}

/** Earlier mapped pages/shards are accepted too, so composing divergent pages is idempotent. */
export function mapCheckoutNames(text, { workspaceDirs = new Map(), names }) {
  return preserveVerbatimSourceBlocks(text, (segment) => mapCheckoutNamesSegment(segment, { workspaceDirs, names }));
}

function mapCheckoutNamesSegment(text, { workspaceDirs = new Map(), names }) {
  const inverse = new Map([...names].map(([from, to]) => [to, from]));
  const directory = (name) => {
    const internal = inverse.get(name) ?? name;
    const dir = workspaceDirs.get(internal);
    if (!dir) throw new Error(`no workspace manifest for ${internal}; refusing to guess a package directory`);
    return dir;
  };
  const asPaths = (line) => {
    // An application install/import can share a sentence with checkout advice. Never
    // turn its published coordinate into a source directory just because of that advice.
    const publicRanges = [...line.matchAll(/\b(?:npm|pnpm|yarn|bun)\s+(?:add|install|i)\b[^`\n;&]*|\b[Ii]nstall\s+`[^`]+`\s+from\s+npm\b|\b[Ii]nstall\s+@future-agi\/omega(?:-[a-z0-9]+)*\s+from\s+npm\b|\bimport\s+from\s+`[^`]+`|`(?:import|export)\b[^`]+`/g)]
      .map((match) => [match.index, match.index + match[0].length]);
    return line.replace(token(), (name, offset) =>
      publicRanges.some(([start, end]) => offset >= start && offset < end) ? name : directory(name));
  };
  // A Markdown soft wrap can separate --filter from its argument. Map the complete text
  // before line-specific rules, retaining whitespace, quoting, ellipses and negation.
  const selectors = text.replace(new RegExp(`(--filter(?:=|\\s+)["']?(?:!?\\.\\.\\.)?!?)(${NAME})(?![A-Za-z0-9_*-])`, 'g'),
    (_, prefix, name) => `${prefix}./${directory(name)}`);
  let fence = '';
  return selectors.split('\n').map((original) => {
    let line = original;
    if (/^\s*```/.test(line)) fence = fence ? '' : line;
    line = line.replace(new RegExp(`packages/(${NAME})`, 'g'), (_, name) => directory(name));
    if (/package\.json|pnpm-workspace/.test(fence) || /workspace:[*~^]|["'](?:name|dependencies|devDependencies|peerDependencies)["']\s*:/.test(line)) {
      line = asPaths(line);
    }
    if (new RegExp(`^[\\s"']*${NAME}["']?\\s*:\\s*(minor|major|patch)\\s*$`).test(line)) {
      line = `${asPaths(line)} # directory shown instead of the workspace package name`;
    }
    // Do not fabricate verbatim output or git tag names: explicitly mark the omitted workspace name.
    line = line.replace(new RegExp(`Cannot find package ['"](${NAME})['"]`, 'g'),
      (_, name) => `Cannot find package [workspace name omitted; see ${directory(name)}]`);
    if (/git tag|tag named|tag name/.test(line)) {
      line = line.replace(token(), (name) => `[workspace name omitted; see ${directory(name)}]`);
    }
    if (/inside the checkout|root `package.json`|resolve[s]? by name|from a script at the checkout/i.test(line)) {
      line = line.replace(new RegExp(`imports? \x60(${NAME})\x60 by name`, 'g'),
        (_, name) => `imports the workspace package in \x60${directory(name)}\x60 by its workspace name`);
      line = asPaths(line).replace(/resolve(s)? by name/g, 'resolve$1 under their workspace names');
    }
    return line;
  }).join('\n');
}
