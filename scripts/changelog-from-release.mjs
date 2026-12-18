#!/usr/bin/env node
// Transforms a GitHub Release body (release-please format) into a section for
// src/pages/docs/release-notes.mdx — matching that page's existing convention
// (## heading + styled wrapper div + "Features" / "Bugs/Improvements"
// subsections) — and inserts it below the marker, on top of existing entries.
// Usage:
//   node scripts/changelog-from-release.mjs <version> <bodyFile> <releaseNotesFile>
import { readFileSync, writeFileSync } from "node:fs";

const MARKER = "{/* release-notes:insert-below — automation inserts new releases here; do not remove */}";

// Must stay in lockstep with the visible changelog-sections in
// future-agi/future-agi release-please-config.json — a visible section missing
// here is silently dropped from the release-notes page.
// Maps release-please section -> release-notes subsection (several merge into
// the page's existing "Bugs/Improvements" bucket).
const SECTION_MAP = new Map([
  ["Features", "Features"],
  ["Bug Fixes", "Bugs/Improvements"],
  ["Performance Improvements", "Bugs/Improvements"],
  ["Reverts", "Bugs/Improvements"],
]);
const SUBSECTION_ORDER = ["Features", "Bugs/Improvements", "Breaking Changes"];

const WRAPPER_OPEN = '<div class="mb-12 pb-8 border-b border-[var(--color-border-subtle)] last:border-b-0">';
const subsectionHeading = (title) => `<div class="mt-6 mb-3 text-lg font-semibold">${title}</div>`;

// Escape characters that are syntactically significant in MDX ({/} for JSX
// expressions, < for JSX tags) so release-body content can't break the build.
// Applied to release-body content lines only — never to the markup this
// script generates itself.
// Technical standards that can legitimately appear in parentheses or brackets
// (e.g. "(UTF-8)", "(SHA-256)", "(RFC-9110)") and must not be stripped as
// internal tracker IDs.
const TECHNICAL_ID_PREFIXES = new Set([
  "AES", "ANSI", "ARM", "ASCII", "CVE", "CWE", "EC", "ED", "FIPS", "GPT",
  "HMAC", "HTTP", "HTTPS", "IEEE", "ISO", "JSON", "JWT", "LLVM", "MD",
  "NIST", "OAUTH", "OIDC", "PKCS", "RFC", "RSA", "SAML", "SHA", "SIMD",
  "SQL", "SSH", "SSL", "TLS", "UTF", "UUID", "WCAG", "XML", "YAML",
]);

function isInternalTrackerToken(prefix) {
  return !TECHNICAL_ID_PREFIXES.has(prefix.toUpperCase());
}

// Strip internal automation markers (such as "[agent]") and bracketed or
// parenthesized internal issue-tracker IDs from release-note bullets before
// publishing, while keeping markdown PR/commit links and technical standards
// (UTF-8, SHA-256, RFC-9110, etc.) intact.
export function sanitizeReleaseBullet(line) {
  let out = line;
  // Remove standalone "[agent]" markers (case-insensitive).
  out = out.replace(/\s*\[agent\](?!\()/gi, "");
  // Remove conventional-commit bold scope when the scope itself is an internal
  // tracker ID (e.g. "- **PROJ-123:** description" -> "- description").
  out = out.replace(
    /^(\s*-\s+)\*\*([A-Z]{2,5})-\d+:\*\*\s*/u,
    (match, lead, prefix) => (isInternalTrackerToken(prefix) ? lead : match)
  );
  // Remove nested "([ID])", bracketed "[ID]", or parenthesized "(ID)" internal
  // tracker IDs (single or list), never touching markdown links like "[...](url)".
  out = out.replace(
    /\s*\(\s*\[\s*([A-Z]{2,5})-\d+(?:\s*[,/&]\s*[A-Z]{2,5}-\d+)*\s*\]\s*\)/gu,
    (match, firstPrefix) => (isInternalTrackerToken(firstPrefix) ? "" : match)
  );
  out = out.replace(
    /\s*(?:\[\s*([A-Z]{2,5})-\d+(?:\s*[,/&]\s*[A-Z]{2,5}-\d+)*\s*\](?!\()|\(\s*([A-Z]{2,5})-\d+(?:\s*[,/&]\s*[A-Z]{2,5}-\d+)*\s*\))/gu,
    (match, p1, p2) => (isInternalTrackerToken(p1 || p2) ? "" : match)
  );
  // Collapse excess whitespace left behind without touching leading indent.
  out = out.replace(/^(\s*-\s+)(.*)$/u, (_, lead, rest) => {
    const cleaned = rest
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\s+([,.;:!?])/g, "$1")
      .trim();
    return `${lead}${cleaned}`;
  });
  return out;
}

export function escapeMdx(text) {
  return text
    .replace(/</g, "&lt;")
    .replace(/\{/g, "&#123;")
    .replace(/\}/g, "&#125;");
}

export function transform(version, body, now = new Date()) {
  const date = now.toISOString().slice(0, 10);
  const buckets = new Map(SUBSECTION_ORDER.map((k) => [k, []]));
  let current = null;
  for (const line of body.split("\n")) {
    const h = line.match(/^#{2,3}\s+(.*)$/);
    if (h) {
      const title = h[1].trim();
      current = /BREAKING CHANGES/i.test(title) ? "Breaking Changes" : SECTION_MAP.get(title) ?? null;
      continue;
    }
    if (current && line.trim().startsWith("*")) {
      buckets.get(current).push(escapeMdx(sanitizeReleaseBullet(line.replace(/^\s*\*/, "-"))));
    }
  }
  const out = [`## ${version} (${date})`, "", WRAPPER_OPEN, ""];
  for (const title of SUBSECTION_ORDER) {
    const bullets = buckets.get(title);
    if (!bullets.length) continue;
    out.push(subsectionHeading(title), "", ...bullets.flatMap((b) => [b, ""]));
  }
  out.push("</div>", "");
  return out.join("\n");
}

export function insert(releaseNotes, section) {
  const idx = releaseNotes.indexOf(MARKER);
  if (idx === -1) throw new Error("release-notes marker not found");
  const insertAt = idx + MARKER.length;
  return releaseNotes.slice(0, insertAt) + "\n\n" + section.trimEnd() + "\n" + releaseNotes.slice(insertAt);
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isMain && process.argv.length >= 5) {
  const [, , version, bodyFile, notesFile] = process.argv;
  const body = readFileSync(bodyFile, "utf8");
  const notes = readFileSync(notesFile, "utf8");
  writeFileSync(notesFile, insert(notes, transform(version, body)));
  console.log(`Inserted ${version} into ${notesFile}`);
}
