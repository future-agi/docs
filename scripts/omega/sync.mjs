#!/usr/bin/env node
/**
 * Sync the Omega docs into this site.
 *
 *   node scripts/omega/sync.mjs --omega <path to an omega checkout> [--out-dir <docs repo>] [--check]
 *
 * Omega's documentation lives in the Omega repository (future-agi/omega, docs/public-docs/),
 * where CI tests every example it includes. This script pulls it in the way
 * langchain-ai/docs pulls its per-project docs: it runs Omega's own site builder on a
 * checkout, reads the builder's page list (api/pages.json) and Markdown twins, and writes
 *
 *   src/pages/docs/omega/**.mdx     one page per Omega page, served under /docs/omega/
 *   src/lib/omega-navigation.ts     the Omega sidebar, placed on the agent lifecycle
 *   public/omega/**                 images the pages use
 *   omega.lock.json                 the Omega commit the pages came from
 *
 * Every generated file is owned by this script: change the Omega source, then re-run it.
 * Pages listed in lib/excluded.mjs are not published here: no file, no sidebar entry, and the
 * text on other pages that points at them is edited out.
 *
 * Options:
 *   --omega <dir>    the Omega checkout (default: $OMEGA_REPO)
 *   --out-dir <dir>  the docs repository to write into (default: this repository)
 *   --check          write nothing; exit 1 if any generated file differs from a fresh run
 *   --pin <rev>      record <rev> as the commit instead of HEAD; its tree must equal HEAD's
 *   --keep-temp      keep the temporary directory (builder output and staged files)
 */

import { existsSync } from 'node:fs';
import {copyFile, mkdir, mkdtemp, readFile, rm, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertBody, newStats, tidy } from './lib/convert.mjs';
import { isRecipeSlug, recipeTitle, recipesFrom } from './lib/cookbook-names.mjs';
import { anchorMapFor, createPageReader } from './lib/headings.mjs';
import { escapeMdxText, plainText } from './lib/inline.mjs';
import { applyExclusions, excludedLinks, excludedSlugs, isExcluded } from './lib/excluded.mjs';
import { createLinkRewriter, newLinkReport } from './lib/links.mjs';
import { buildNavigation, navigationModule } from './lib/nav.mjs';
import { describeNameReport, mapPackageNames, mapPackageNamesDeep, newNameReport, readWorkspaceDirs } from './lib/npm-names.mjs';
import { buildOmegaSite, omegaCommit, readOmegaSite } from './lib/omega-site.mjs';
import { applyOutput, compareOutput, writeStaged } from './lib/output.mjs';
import { badgeFields, describe, endsWithColon, firstProse, loadBadgeWording, metaDescription } from './lib/page-meta.mjs';
import { pinPublicRepositoryToCommit, publicBlob, publicRepositorySetting, rewriteRepositoryLinks } from './lib/public-repository.mjs';
import { createProvenance, sourceFences } from './lib/provenance.mjs';
import { ASSETS_DIR, PAGES_DIR, planRoutes } from './lib/routes.mjs';
import { retainedSitePages, addRetainedNavigation, siteOwnedSlugs } from './lib/site-policy.mjs';
import { checkSiteDrift } from './lib/site-drift.mjs';
import { applySiteNotes, metaDescriptionNote, normalizeFrontmatterProse, normalizeFrontmatterTitle, structureCheck } from './lib/site-notes.mjs';
import { dropLeadParagraph, redactLocalPaths, twinBody } from './lib/twin.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..', '..');
const REPO = 'future-agi/omega';
const LOCK_FILE = 'omega.lock.json';
const NAV_FILE = 'src/lib/omega-navigation.ts';
const OWNED = [
  { path: PAGES_DIR, directory: true },
  { path: ASSETS_DIR, directory: true },
  { path: NAV_FILE },
  { path: LOCK_FILE }
];

function parseArgs(argv) {
  const args = { check: false, keepTemp: false, allowLockDrift: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = () => {
      const next = argv[index + 1];
      if (next === undefined || next.startsWith('--')) throw new Error(`${flag} needs a value`);
      index += 1;
      return next;
    };
    if (flag === '--omega') args.omega = value();
    else if (flag === '--out-dir') args.outDir = value();
    else if (flag === '--pin') args.pin = value();
    else if (flag === '--check') args.check = true;
    else if (flag === '--allow-lock-drift') args.allowLockDrift = true;
    else if (flag === '--keep-temp') args.keepTemp = true;
    else if (flag === '--help' || flag === '-h') args.help = true;
    else throw new Error(`unknown option ${flag} (see --help)`);
  }
  return args;
}

function usage() {
  return `Usage: node scripts/omega/sync.mjs --omega <omega checkout> [--out-dir <docs repo>] [--check] [--pin <rev>] [--keep-temp]
  --omega defaults to $OMEGA_REPO. --check writes nothing and exits 1 when a generated file is out of date.`;
}

/**
 * Omega's builder falls back to "<title> — Omega Developer Docs" as the lead of a page whose
 * body does not open with a paragraph (it opens with a note, a list or a table), and takes a
 * `## Heading` line as the lead of a page that opens with one.
 */
const TITLE_ONLY_LEAD = / — Omega Developer Docs$|^#{1,6}\s/;

/**
 * The page's lead and the body without it: { body, description, leadInBody, noLead }.
 * `description` is plain text for the frontmatter; `noLead` marks a page with no lead of its
 * own (Omega's title-only fallback), whose description is then the body's first prose
 * sentences (the layout does not print it, since the body starts with them). A description
 * never ends on a sentence that ends in ':'.
 */
function leadOf(page) {
  const title = plainText(page.title);
  const { body } = twinBody(page.twin);
  if (!page.lead || TITLE_ONLY_LEAD.test(page.lead)) {
    const prose = firstProse(body);
    return { body, description: prose ? describe(prose) : `${title}, from the Omega documentation.`, leadInBody: false, noLead: true };
  }
  const lead = dropLeadParagraph(body, page.lead);
  return { ...lead, description: endsWithColon(lead.description) ? describe(lead.description) : lead.description, noLead: false };
}

/**
 * The MDX body of one page, from its twin. `code` holds the provenance reader's `codeFrame`
 * and the page's source fences (null when the source cannot be read); `recipes` names the
 * cookbook recipes the page refers to by number (see lib/cookbook-names.mjs).
 */
function renderBody(page, rewriteLink, stats, code, recipes, workspaceDirs) {
  const { body } = leadOf(page);
  const converted = convertBody(body.split('\n'), { rewriteLink, stats, codeFrame: code.codeFrame, sourceFences: code.fences, page: page.slug, recipes });
  const lines = tidy(converted).join('\n');
  return rewriteRepositoryLinks(applyExclusions(page.slug, applySiteNotes(page.slug, redactLocalPaths(lines, stats), stats, { workspaceDirs }), stats));
}

/** A page with nothing under its title but its lead (a stub, "a heading and one line"). */
const isEmptyBody = (body) => body.trim() === '';

/**
 * For a page with an empty body: a note that only its summary is written yet, pointing at
 * the generated page that does cover it (the CLI's captured help, the SDK export list), so a
 * link into a stub does not end at a blank page. `hrefOf(slug)` is undefined for a missing page.
 */
const STUB_POINTERS = [
  { prefix: 'reference/cli/', slug: 'reference/cli', text: 'The [CLI reference]({href}) has the `--help` output of every command.' },
  { prefix: 'reference/sdk/', slug: 'reference/sdk-api', text: '[SDK and core exports]({href}) lists everything you can import.' },
  {
    prefix: 'reference/packages/',
    slug: 'reference/index',
    text: '[Packages]({href}) describes every package: what it is for, its entry points and the recipes that use it.'
  }
];

function stubNote(page, hrefOf) {
  const pointer = STUB_POINTERS.find((candidate) => page.slug.startsWith(candidate.prefix) && candidate.slug !== page.slug && hrefOf(candidate.slug));
  const more = pointer ? ` ${pointer.text.replace('{href}', hrefOf(pointer.slug))}` : '';
  return `<Note>\nOnly the summary above is written for this page in the Omega docs at this commit.${more}\n</Note>`;
}

const yamlString = (value) => JSON.stringify(String(value));

/**
 * The whole MDX file: frontmatter, body, and the note saying where the page comes from.
 * `unlisted` pages (empty stubs, retired pages) are built so links to them resolve, but are
 * left out of the navigation, search and llms-full.txt, and carry a noindex.
 */
function pageFile(page, body, commit, { unlisted, wording, publicRepository }) {
  const source = page.source ?? page.markdown;
  const { description: rawDescription, leadInBody, noLead } = leadOf(page);
  const description = normalizeFrontmatterProse(rawDescription, page.slug);
  const short = metaDescriptionNote(page.slug) ?? metaDescription(description);
  const blobUrl = publicRepository ? publicBlob(source, '', publicRepository) : null;
  const footer = blobUrl
    ? (publicRepository.allowCommitSha
        ? `*Generated from [\`${source}\`](${blobUrl}) in the Omega repository (${publicRepository.repo}) at commit \`${commit.slice(0, 12)}\`.*`
        : `*Generated from [\`${source}\`](${blobUrl}) in the Omega repository (${publicRepository.repo}) at release \`${publicRepository.ref}\` (\`${commit.slice(0, 12)}\`).*`)
    : `*Generated from \`${source}\` in the Omega repository (${REPO}) at commit \`${commit.slice(0, 12)}\`.*`;
  return [
    '---',
    `# Generated by scripts/omega/sync.mjs from ${REPO} ${source}. Do not edit this file.`,
    `title: ${yamlString(normalizeFrontmatterTitle(plainText(page.title), page.slug))}`,
    `description: ${yamlString(description)}`,
    ...(short ? [`metaDescription: ${yamlString(short)}`] : []),
    ...(leadInBody ? ['descriptionInBody: true'] : []),
    ...(noLead ? ['hideDescription: true'] : []),
    ...(page.status === 'stub' || page.status === 'retired' ? [`omegaStatus: ${yamlString(page.status)}`] : []),
    ...(unlisted ? ['unlisted: true'] : []),
    ...badgeFields(page, wording, yamlString),
    `sourceRepo: ${yamlString(REPO)}`,
    `sourcePath: ${yamlString(source)}`,
    '---',
    '',
    body,
    '',
    '---',
    '',
    footer,
    ''
  ].join('\n');
}

function summarizeAnchors(unresolved) {
  const byTarget = new Map();
  for (const item of unresolved) {
    const key = `${item.to}#${item.anchor}`;
    if (!byTarget.has(key)) byTarget.set(key, new Set());
    byTarget.get(key).add(item.from);
  }
  return [...byTarget.entries()].map(([target, from]) => `${target} (from ${[...from].slice(0, 3).join(', ')}${from.size > 3 ? ', …' : ''})`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return 0;
  }
  const omegaArg = args.omega ?? process.env.OMEGA_REPO;
  if (!omegaArg) throw new Error('no Omega checkout: pass --omega <dir> or set OMEGA_REPO');
  const omegaDir = path.resolve(omegaArg);
  const root = path.resolve(args.outDir ?? DEFAULT_ROOT);
  if (!existsSync(path.join(root, 'package.json'))) throw new Error(`${root} is not the docs repository (no package.json)`);

  const rawPublicRepository = publicRepositorySetting();
  const info = omegaCommit(omegaDir, args.pin);
  const publicRepository = pinPublicRepositoryToCommit(rawPublicRepository, info.commit);
  if (info.dirty) console.warn(`warning: ${omegaDir} has uncommitted changes; the pages will not match commit ${info.commit}`);
  const temp = await mkdtemp(path.join(os.tmpdir(), 'omega-sync-'));
  try {
    const siteDir = path.join(temp, 'site');
    const stage = path.join(temp, 'stage');
    console.log(`omega: building the Omega site at ${info.commit.slice(0, 12)} …`);
    buildOmegaSite(omegaDir, siteDir, publicRepository);
    const { pages: omegaPages } = await readOmegaSite(siteDir);
    // Omega's workspace names (@omega/<name>) are not what it publishes under: every recorded
    // package name in a page's title, lead, headings and twin becomes its publish name before
    // anything is derived from them, so the lead still matches the body, a heading's id follows
    // its text and the sidebar, the frontmatter and every anchor agree. See lib/npm-names.mjs.
    const nameReport = newNameReport();
    const workspaceDirs = readWorkspaceDirs(omegaDir);
    const pages = omegaPages.map((page) => mapPackageNamesDeep(page, { workspaceDirs, report: nameReport, where: page.slug }));
    const retained = await retainedSitePages(root, new Set(pages.map((page) => page.slug)));
    const retainedOnly = retained.filter((page) => !page.overridesGenerated);
    const routes = planRoutes([...pages, ...retainedOnly]);
    // Cookbook recipes are titled and referred to by name on this site, not by list number.
    for (const page of pages) if (isRecipeSlug(page.slug)) page.title = recipeTitle(page.title);
    const recipes = recipesFrom(pages, { title: (page) => plainText(page.title), hrefOf: (slug) => routes.get(slug).href, escape: escapeMdxText });
    const bySitePath = new Map();
    for (const page of [...pages, ...retainedOnly]) {
      bySitePath.set(page.markdown, page);
      if (page.url) bySitePath.set(page.url, page);
    }
    const assetExists = (sitePath) => existsSync(path.join(siteDir, ...sitePath.split('/')));
    const readPage = await createPageReader();
    const provenance = await createProvenance({ omegaDir, publicRepository });
    const wording = await loadBadgeWording(omegaDir);
    // Each page's source, for its code provenance and the structure check.
    const sources = new Map();
    for (const page of pages) {
      const file = page.source ? path.join(omegaDir, ...page.source.split('/')) : null;
      sources.set(page.slug, file && existsSync(file) ? await readFile(file, 'utf8') : null);
    }
    const codeOf = (page) => {
      const text = sources.get(page.slug);
      return { codeFrame: provenance.codeFrame, fences: text === null ? null : sourceFences(text) };
    };

    // Pass 1: convert with anchors as Omega wrote them, compile each page with Astro's MDX
    // pipeline, and map Omega's heading ids to the ids the compiled page has.
    console.log(`omega: converting and compiling ${pages.length} pages …`);
    const anchorMaps = new Map();
    const failures = [];
    const firstPass = createLinkRewriter({ bySitePath, routes, mapAnchor: (slug, anchor) => anchor, assetExists });
    const siteHeadings = new Map();
    for (const page of pages) {
      if (siteOwnedSlugs.has(page.slug)) continue;
      const body = renderBody(page, firstPass(page, newLinkReport()), newStats(), codeOf(page), recipes, workspaceDirs);
      try {
        const { headings, ids } = await readPage(body, page.slug);
        siteHeadings.set(page.slug, headings);
        anchorMaps.set(page.slug, anchorMapFor(page.headings, headings, ids));
      } catch (error) {
        const where = error.line ? `:${error.line}:${error.column}` : '';
        failures.push(`${PAGES_DIR}/${routes.get(page.slug).file}${where} (body) ${error.reason ?? error.message}`);
      }
    }
    if (failures.length > 0) {
      throw new Error(`${failures.length} page(s) are not valid MDX after conversion:\n  ${failures.slice(0, 40).join('\n  ')}`);
    }

    for (const page of retained) {
      const { ids } = await readPage(page.content.replace(/^---\n[\s\S]*?\n---\n/, ''), page.slug);
      anchorMaps.set(page.slug, { map: new Map(), siteIds: ids });
      await writeStaged(stage, `${PAGES_DIR}/${page.slug}.mdx`, page.content);
    }

    // Pass 2: the real conversion, with anchors translated. Each page is compiled again, and
    // its headings must be the ones pass 1 saw (links never change a heading's id).
    const mapAnchor = (slug, anchor, { samePage = false } = {}) => {
      const entry = anchorMaps.get(slug);
      if (!entry) return null;
      if (entry.map.has(anchor)) {
        const mapped = entry.map.get(anchor);
        if (samePage && mapped === '' && entry.siteIds.has(anchor)) return anchor;
        return mapped;
      }
      if (entry.siteIds.has(anchor)) return anchor;
      return null;
    };
    const rewriter = createLinkRewriter({ bySitePath, routes, mapAnchor, assetExists });
    const report = newLinkReport();
    const stats = newStats();
    const emptySlugs = new Set();
    const structureFailures = [];
    const leftLinks = [];
    for (const page of pages) {
      if (siteOwnedSlugs.has(page.slug)) continue;
      const body = renderBody(page, rewriter(page, report), stats, codeOf(page), recipes, workspaceDirs);
      const missing = structureCheck(sources.get(page.slug), body);
      if (missing) structureFailures.push(`${page.slug}: ${missing}`);
      const { headings } = await readPage(body, page.slug).catch((error) => {
        throw new Error(`page ${page.slug} does not compile after link rewriting: ${error.reason ?? error.message}`);
      });
      const before = siteHeadings.get(page.slug).map((heading) => heading.slug).join('\n');
      if (headings.map((heading) => heading.slug).join('\n') !== before) {
        throw new Error(`page ${page.slug}: heading ids changed between passes`);
      }
      if (siteOwnedSlugs.has(page.slug)) continue;
      if (isExcluded(page.slug)) continue;
      for (const href of excludedLinks(body)) leftLinks.push(`${page.slug} -> ${href}`);
      if (isEmptyBody(body)) emptySlugs.add(page.slug);
      const unlisted = emptySlugs.has(page.slug) || page.status === 'retired';
      const shown = emptySlugs.has(page.slug) ? stubNote(page, (slug) => routes.get(slug)?.href) : body;
      // Descriptions are now plain text: code/link labels that were bare in the twin
      // become first prose mentions here. Reclassify the assembled page as refresh does.
      if (page.slug === 'deploy/tracing-relay' && typeof page.description === 'string') {
        page.description = page.description.replace('FI_BASE_URL selects the collector base', 'FI_TRACES_URL (or FI_BASE_URL) selects the collector base');
      }
      const content = mapPackageNames(pageFile(page, shown, info.commit, { unlisted, wording, publicRepository }), { workspaceDirs });
      await writeStaged(stage, `${PAGES_DIR}/${routes.get(page.slug).file}`, rewriteRepositoryLinks(content, publicRepository));
    }
    if (structureFailures.length > 0) {
      throw new Error(
        `${structureFailures.length} page(s) lost Omega structure in conversion (is lib/twin-markers.mjs still loaded by the builder?):\n  ` +
          structureFailures.slice(0, 20).join('\n  ')
      );
    }
    if (stats.exclusions?.missing.length > 0) {
      throw new Error(`excluded-page edits found no text (the Omega page changed; update lib/excluded.mjs): ${stats.exclusions.missing.join(', ')}`);
    }
    if (leftLinks.length > 0) {
      throw new Error(`pages still link to a page this site does not publish (add an edit to lib/excluded.mjs): ${leftLinks.join(', ')}`);
    }
    if (stats.siteNotes.missing.length > 0) {
      throw new Error(`site notes found no anchor text (the Omega page changed; update lib/site-notes.mjs): ${stats.siteNotes.missing.join(', ')}`);
    }

    for (const asset of [...report.assets].sort()) {
      const target = path.join(stage, ASSETS_DIR, ...asset.replace(/^assets\//, '').split('/'));
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(path.join(siteDir, ...asset.split('/')), target);
    }

    const navPages = omegaPages.map((page) => ({ ...page, title: mapPackageNamesDeep(page.title, { workspaceDirs, context: 'sidebar' }) }));
    for (const page of navPages) if (isRecipeSlug(page.slug)) page.title = recipeTitle(page.title);
    const navigation = await buildNavigation({ omegaDir, pages: navPages, hrefOf: (slug) => routes.get(slug).href, emptySlugs, excludedSlugs: excludedSlugs() });
    addRetainedNavigation(navigation, retained);
    // The sidebar labels come from Omega's own NAV as well as from page titles.
    const sections = mapPackageNamesDeep(navigation.sections, { workspaceDirs, context: 'sidebar', report: nameReport, where: 'sidebar' });
    await writeStaged(stage, NAV_FILE, navigationModule({ sections, repo: REPO, commit: publicRepository?.ref ?? info.commit }));

    const excluded = pages.filter((page) => isExcluded(page.slug)).map((page) => page.slug);
    const lockRef = rawPublicRepository?.ref;
    const lock = { repo: REPO, commit: info.commit, ...(lockRef ? { ref: lockRef } : {}), tree: info.tree, pages: pages.length - excluded.length + retainedOnly.length, ...(excluded.length ? { excluded } : {}), generatedAt: new Date().toISOString() };
    if (info.dirty) lock.dirty = true;
    await writeStaged(stage, LOCK_FILE, `${JSON.stringify(lock, null, 2)}\n`);

    // Verify titled Dockerfile / .dockerignore / docker-compose.yml blocks in deploy/docker.mdx match the locked checkout byte for byte.
    const dockerPagePath = path.join(root, PAGES_DIR, 'deploy', 'docker.mdx');
    if (existsSync(dockerPagePath)) {
      const dockerMdx = await readFile(dockerPagePath, 'utf8');
      for (const relFile of ['.dockerignore', 'Dockerfile', 'docker-compose.yml']) {
        const upstreamPath = path.join(omegaDir, relFile);
        if (!existsSync(upstreamPath)) continue;
        const expectedBlock = (await readFile(upstreamPath, 'utf8')).replace(/\r\n/g, '\n').trimEnd();
        const escaped = relFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp('^```[^\\n]*title="' + escaped + '"[^\\n]*\\n([\\s\\S]*?)\\n```$', 'm');
        const m = re.exec(dockerMdx);
        if (!m) throw new Error(`deploy/docker.mdx is missing titled block for ${relFile}`);
        const actualBlock = m[1].replace(/\r\n/g, '\n').trimEnd();
        if (actualBlock !== expectedBlock) {
          throw new Error(`deploy/docker.mdx titled block "${relFile}" differs from ${relFile} at locked Omega commit ${info.commit.slice(0, 12)}`);
        }
      }
    }

    // Verify site-owned policy hygiene: every siteOwnedPages entry has a recorded reason,
    // every sourcePath in staged Omega pages exists in omegaDir, and zero pages claim "at release `v1.0.0`".
    const policyJson = JSON.parse(await readFile(path.join(root, 'src/data/omega-site-policy.json'), 'utf8'));
    const reasons = policyJson.siteOwnedReasons ?? {};
    const missingReasons = (policyJson.siteOwnedPages ?? []).filter((slug) => typeof reasons[slug] !== 'string' || !reasons[slug].trim());
    if (missingReasons.length > 0) {
      throw new Error(`omega-site-policy.json siteOwnedPages missing siteOwnedReasons: ${missingReasons.slice(0, 10).join(', ')}`);
    }
    const stagedOmegaDir = path.join(stage, PAGES_DIR);
    const badSourcePaths = [];
    const staleV1Footers = [];
    const walkStaged = async (dir) => {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { await walkStaged(full); continue; }
        if (!entry.name.endsWith('.mdx')) continue;
        const text = await readFile(full, 'utf8');
        const rel = path.relative(stagedOmegaDir, full);
        const fm = /^---\n([\s\S]*?)\n---/.exec(text);
        if (fm) {
          const sp = /^sourcePath:\s*["']?([^"'\n]+)["']?/m.exec(fm[1]);
          if (sp && !existsSync(path.join(omegaDir, ...sp[1].split('/')))) {
            badSourcePaths.push(`${rel} -> ${sp[1]}`);
          }
        }
        if (text.includes('at release `v1.0.0`')) staleV1Footers.push(rel);
      }
    };
    await walkStaged(stagedOmegaDir);
    if (badSourcePaths.length > 0) {
      throw new Error(`Omega pages reference missing upstream sourcePath(s): ${badSourcePaths.slice(0, 10).join(', ')}`);
    }
    if (staleV1Footers.length > 0) {
      throw new Error(`Omega pages still carry stale "at release v1.0.0" footer: ${staleV1Footers.slice(0, 10).join(', ')}`);
    }
    const driftErrors = checkSiteDrift({ omegaDir, stagedOmegaDir, policyJson });
    if (driftErrors.length > 0) {
      throw new Error(`Omega site-policy / citation drift check failed (${driftErrors.length}):\n  ${driftErrors.slice(0, 20).join('\n  ')}`);
    }

    const diff = await compareOutput(stage, root, OWNED, LOCK_FILE);
    if (args.allowLockDrift) {
      diff.changed = diff.changed.filter((file) => file !== LOCK_FILE);
      diff.added = diff.added.filter((file) => file !== LOCK_FILE);
    }
    const differs = diff.added.length + diff.changed.length + diff.removed.length > 0;
    if (differs && !args.allowLockDrift && !diff.added.includes(LOCK_FILE) && !diff.changed.includes(LOCK_FILE)) diff.changed.push(LOCK_FILE);

    // Report.
    const stubs = pages.filter((page) => page.status === 'stub').length;
    const retired = pages.filter((page) => page.status === 'retired').length;
    const callouts = Object.entries(stats.callouts).map(([kind, count]) => `${count} ${kind}`).join(', ');
    console.log(`omega: ${pages.length} pages from ${REPO}@${info.commit.slice(0, 12)} (tree ${info.tree.slice(0, 12)})`);
    const emptyStubs = pages.filter((page) => page.status === 'stub' && emptySlugs.has(page.slug)).length;
    console.log(
      `omega: navigation from ${navigation.source}: ${navigation.sections.length} sections, ${navigation.listed.size} pages listed, ` +
        `${navigation.hidden.size} left out as unlisted (${emptySlugs.size} with an empty body, of them ${emptyStubs} of the ${stubs} stubs; ${retired} retired; still generated)`
    );
    console.log(`omega: ${stats.codeBlocks} code blocks, ${stats.mermaid} mermaid diagrams, ${stats.details} details blocks, callouts: ${callouts || 'none'}`);
    for (const line of describeNameReport(nameReport)) console.log(`omega: npm names: ${line}`);
    const structure = stats.structure;
    console.log(
      `omega: structure: ${structure.tabGroups} tab groups (${structure.tabs} tabs; ${structure.codeGroups} as code groups), ` +
        `${structure.cardGroups} card grids (${structure.cards} cards), ${structure.stepGroups} step lists (${structure.steps} steps), ` +
        `${structure.heroActions} hero buttons` +
        (structure.strayMarkers > 0 ? `, ${structure.strayMarkers} stray marker(s)` : '') +
        (structure.strayCardLines > 0 ? `, ${structure.strayCardLines} card line(s) that are not cards` : '') +
        (structure.unknownIcons.size > 0 ? `, card icons with no match here: ${[...structure.unknownIcons].join(', ')}` : '')
    );
    const code = stats.code;
    console.log(
      `omega: code frames: ${code.titled} titled fences, ${code.framed} drawn with a title bar, ${code.captions} provenance captions ` +
        `(${code.verifiedBy} "Source test" links), ${code.annotated} annotated blocks, ${code.classDefs} diagram class definitions added`
    );
    if (stats.unpaired?.length > 0) {
      console.log(`omega: ${stats.unpaired.length} page(s) whose fences do not pair with their source (titles kept, captions dropped):`);
      for (const line of stats.unpaired.slice(0, 10)) console.log(`  ${line}`);
    }
    if (stats.brokenTableRows.length > 0) {
      console.log(`omega: ${stats.brokenTableRows.length} table row line(s) that do not end in '|' (a row split over lines in the Omega source?):`);
      for (const line of stats.brokenTableRows.slice(0, 10)) console.log(`  ${line}`);
    }
    if (stats.siteNotes.applied.length > 0) console.log(`omega: site notes applied on ${stats.siteNotes.applied.join(', ')}`);
    if (excluded.length > 0) console.log(`omega: not published here (lib/excluded.mjs): ${excluded.join(', ')}; ${stats.exclusions?.applied.length ?? 0} edit(s) on ${[...new Set(stats.exclusions?.applied ?? [])].join(', ')}`);
    if (stats.redactions > 0) console.log(`omega: ${stats.redactions} local path(s) in the Omega source rewritten to neutral ones (fix them there)`);
    console.log(`omega: links: ${report.internal} internal (${report.translatedAnchors} anchors translated to this site's heading ids), ${report.external} external, ${report.assets.size} images`);
    if (report.dropped.length > 0) {
      console.log(`omega: ${report.dropped.length} link(s) kept as text (no page here):`);
      for (const item of report.dropped.slice(0, 20)) console.log(`  ${item.from}: ${item.href} (${item.why})`);
    }
    const anchors = summarizeAnchors(report.unresolvedAnchors);
    if (anchors.length > 0) {
      console.log(`omega: ${report.unresolvedAnchors.length} link(s) to ${anchors.length} anchor(s) with no matching heading (kept as written):`);
      for (const line of anchors.slice(0, 30)) console.log(`  ${line}`);
      if (anchors.length > 30) console.log(`  … and ${anchors.length - 30} more`);
    }

    const counts = `${diff.added.length} added, ${diff.changed.length} changed, ${diff.removed.length} removed`;
    if (args.check) {
      if (!differs) {
        console.log('omega: check passed: the generated files match a fresh sync');
        return 0;
      }
      console.error(`omega: check failed: ${counts}. Run \`npm run sync:omega -- --omega <checkout>\`.`);
      for (const file of [...diff.added, ...diff.changed, ...diff.removed].slice(0, 20)) console.error(`  ${file}`);
      return 1;
    }
    if (!differs) {
      console.log('omega: up to date, nothing written');
      return 0;
    }
    await applyOutput(stage, root, diff, OWNED);
    console.log(`omega: wrote ${counts}`);
    return 0;
  } finally {
    if (args.keepTemp) console.log(`omega: temporary files kept in ${temp}`);
    else await rm(temp, { recursive: true, force: true });
  }
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`omega sync failed: ${error.message}`);
    process.exit(2);
  });
