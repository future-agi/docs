/**
 * @module omega/lib/provenance
 *
 * Where each code block of an Omega page comes from and what tests it: the caption layer
 * the Omega site draws on its code blocks, and the twin mostly drops.
 *
 * The twin keeps a fence's `title="…"` (an author's title, or `path#Lx-Ly` for a block an
 * `<!-- include: -->` marker fills from a file), but not the `<!-- verified-by: test -->`
 * markers, not which block is the output of a command (`<!-- output-of: -->`), and not the
 * `<!-- annotations -->` that turn `// (1)` comments into numbered notes. Those are read
 * from the page's SOURCE in the Omega checkout: `sourceFences` lists its fences with the
 * markers stacked above each one, the way Omega's emit/_source.mjs attaches them, and the
 * converter pairs fence k of the source with fence k of the twin. The twin writes two fences
 * the source does not have (a `<!-- tree: -->` directive becomes a `text` fence, a
 * `<!-- diff-of: -->` a `diff` fence), so those directives count as fences here too. The
 * pairing is checked (same number of fences, same language each): a page whose fences do not
 * pair up gets titles only, and the sync report names it.
 *
 * `codeFrame` turns one fence's info string and markers into what the page shows: a title
 * for the Code Block component and a caption line under it with links into the configured public repository at a branch/tag, or plain source paths.
 * The source commit remains recorded separately; a moving public ref is not an execution receipt.
 */

import { publicBlob, publicRepositorySetting, validatePublicRepository } from './public-repository.mjs';

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MARKER = /^\s*<!--\s*(include|verified-by|output-of)\s*:\s*(.*?)\s*-->\s*$/;
const INCLUDE_TARGET = /^([^\s#]+)(?:#L(\d+)-L(\d+))?$/;
const DRAWN = /^\s*<!--\s*(tree|diff-of)\s*:\s*(.*?)\s*-->\s*$/;
const ANNOTATIONS = /^\s*<!--\s*annotations\s*-->\s*$/;
const CODE_SPAN = /(`+)(.+?)\1(?!`)/g;
const QUIET_LANGUAGES = new Set(['text', 'txt', 'plaintext', 'plain', '']);

/** Omega's fence reader (blocks/code.mjs): an opener, or null. */
export function fenceOpener(line) {
  const match = /^(\s*)(`{3,}|~{3,})(.*)$/.exec(line);
  if (!match || (match[2][0] === '`' && match[3].includes('`'))) return null;
  const language = (match[3].trim().split(/[\s{]/)[0] ?? '').toLowerCase();
  return { char: match[2][0], length: match[2].length, language, info: match[3].trim() };
}

function isFenceCloser(line, opener) {
  const match = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
  return Boolean(match) && match[1][0] === opener.char && match[1].length >= opener.length;
}

function readMarker(line) {
  const match = MARKER.exec(line);
  if (!match) return null;
  const marker = { kind: match[1], target: match[2] };
  if (marker.kind === 'include') {
    const include = INCLUDE_TARGET.exec(match[2]);
    if (!include) return null;
    Object.assign(marker, { path: include[1], start: include[2] ? Number(include[2]) : null, end: include[3] ? Number(include[3]) : null });
  }
  return marker;
}

/**
 * The fences of a page's source, in order: [{ language, markers, annotated, drawn }]. Lines
 * inside a comment that spans lines are skipped, as the twin writer skips them.
 */
export function sourceFences(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const fences = [];
  let open = null;
  let pending = [];
  let inComment = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (open) {
      if (isFenceCloser(line, open.opener)) {
        let next = index + 1;
        while (next < lines.length && lines[next].trim() === '') next += 1;
        open.fence.annotated = next < lines.length && ANNOTATIONS.test(lines[next]);
        open = null;
      }
      continue;
    }
    if (inComment) {
      if (line.includes('-->')) inComment = false;
      continue;
    }
    const opener = fenceOpener(line);
    if (opener) {
      const fence = { language: opener.language, markers: pending, annotated: false, drawn: false };
      fences.push(fence);
      open = { opener, fence };
      pending = [];
      continue;
    }
    const marker = readMarker(line);
    if (marker) {
      pending.push(marker);
      continue;
    }
    const drawn = DRAWN.exec(line);
    if (drawn) {
      fences.push({ language: drawn[1] === 'tree' ? 'text' : 'diff', markers: [], annotated: false, drawn: true });
      pending = [];
      continue;
    }
    if (line.trim() === '') continue;
    pending = []; // markers attach across blank lines only (emit/_source.mjs scanSource)
    const masked = line.replace(CODE_SPAN, '').replace(/<!--[\s\S]*?-->/g, '');
    if (masked.includes('<!--')) inComment = true;
  }
  return fences;
}

/** Omega's annotation markers (highlight/_lines.mjs): a trailing `// (n)` or `# (n)`, with or without text after it. */
const ANNOTATION_MARK = /[ \t]*(?:\/\/|#)[ \t]*\((\d{1,2})\)[ \t]*$/;
const ANNOTATION_MARK_WITH_TEXT = /(^|[ \t]+)(\/\/|#)[ \t]*\((\d{1,2})\)[ \t]+(\S.*?)[ \t]*$/;

/** A code line without its annotation marker, as Omega shows it (the numbered notes follow the block). */
export function stripAnnotationMarker(line) {
  const bare = ANNOTATION_MARK.exec(line);
  if (bare) return line.slice(0, bare.index);
  const texted = ANNOTATION_MARK_WITH_TEXT.exec(line);
  return texted ? `${line.slice(0, texted.index)}${texted[1]}${texted[2]} ${texted[4]}` : line;
}

/** `title="…"` (or '…', or a bare word) in a fence's info string. */
export function infoTitle(info) {
  const match = /(?:^|\s)title=(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(info);
  return match ? (match[1] ?? match[2] ?? match[3]) : null;
}


/**
 * The provenance reader for one sync: `forPage(page)` reads a page's source fences (null
 * when the source cannot be read), and `codeFrame(info, entry)` is the frame of one fence.
 */
export async function createProvenance({ omegaDir, publicRepository = publicRepositorySetting() }) {
  publicRepository = validatePublicRepository(publicRepository);
  let runnerFor = null;
  try {
    const frame = path.join(omegaDir, 'docs', 'public-docs', 'site', 'highlight', '_frame.mjs');
    ({ runnerFor } = await import(pathToFileURL(frame).href));
  } catch {
    runnerFor = null; // an older checkout: includes get no "Tested by" link
  }
  const blob = (file, anchor = '') => publicBlob(file, anchor, publicRepository);
  const exists = (file) => existsSync(path.join(omegaDir, ...file.split('/')));
  const link = (file, text = `\`${file}\``) => blob(file) ? `[${text}](${blob(file)})` : `\`${file}\``;

  async function forPage(page) {
    const source = page.source ? path.join(omegaDir, ...page.source.split('/')) : null;
    if (!source || !existsSync(source)) return null;
    return sourceFences(await readFile(source, 'utf8'));
  }

  /**
   * { title, language, caption, annotated } for a fence, or null when it shows nothing more
   * than its code. `entry` is the paired source fence (or null when pairing failed).
   */
  function codeFrame(info, entry) {
    const markers = entry?.markers ?? [];
    let include = markers.find((marker) => marker.kind === 'include') ?? null;
    let title = infoTitle(info);
    if (!include && title) {
      // No source pairing: a title the twin wrote for an include is a path in the repository.
      const guess = INCLUDE_TARGET.exec(title);
      if (guess && /\.[\w]+$/.test(guess[1]) && exists(guess[1])) {
        include = { path: guess[1], start: guess[2] ? Number(guess[2]) : null, end: guess[3] ? Number(guess[3]) : null };
      }
    }
    if (include && (!title || title === include.path || title.startsWith(`${include.path}#`))) title = include.path;
    const parts = [];
    if (include) {
      const range = include.start ? `#L${include.start}-L${include.end}` : '';
      const text = include.start ? `lines ${include.start}–${include.end} on GitHub` : 'view on GitHub';
      parts.push(blob(include.path, range) ? `Source: [${text}](${blob(include.path, range)})` : `Source: \`${include.path}${range}\``);
    }
    const verified = markers.filter((marker) => marker.kind === 'verified-by' && marker.target);
    for (const marker of verified) parts.push(`Source test: ${link(marker.target)}`);
    if (include && verified.length === 0 && runnerFor) {
      const runner = runnerFor(path.posix.normalize(include.path));
      if (runner && exists(runner)) parts.push(`Tested by: ${link(runner)}`);
    }
    if (markers.some((marker) => marker.kind === 'output-of')) parts.push('Output checked in CI');
    const annotated = Boolean(entry?.annotated);
    if (!title && parts.length === 0 && !annotated) return null;
    const language = (info.trim().split(/[\s{]/)[0] ?? '').toLowerCase();
    return { title, language: QUIET_LANGUAGES.has(language) ? null : language, caption: parts.join(' · '), annotated };
  }

  return { forPage, codeFrame, blob };
}
