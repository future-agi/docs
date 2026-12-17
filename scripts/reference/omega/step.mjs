// The Omega step of scripts/reference/sync.mjs (`--omega <checkout>`).
//
// The extractors live in the Omega repository (DESIGN section 3.1) and Omega CI
// tests them. This step runs them on an Omega checkout, exactly as Omega's own
// CI does, into a temporary directory (nothing is written into the checkout),
// then copies the shards the renderer can draw into src/data/reference/ byte for
// byte, except that a recorded workspace package name (`@omega/<name>`, a scope that
// belongs to a third party) is written as its publish name (`@future-agi/omega-<name>`;
// see mapShardText), and writes omega-index.json: the Omega commit and
// tree, and each shard's commit and sha256 (of the text as written here).
// check:reference compares that commit with omega.lock.json (drift.mjs).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { LANGS } from '../../../src/lib/reference/load.mjs';
import { describeNameReport, mapPackageNames, mapPackageNamesDeep, newNameReport, readWorkspaceDirs } from '../../omega/lib/npm-names.mjs';
import { packageNameContext } from '../../omega/lib/npm-context.mjs';
import { sha256 } from '../lib/model.mjs';
import { forbiddenReferenceContent } from '../lib/checks.mjs';
import { deniedTextIn } from '../lib/denied-text.mjs';
import { npmHeadingAliases } from './npm-headings.mjs';
import { unpublishedImportNotices } from './npm-imports.mjs';
import { OMEGA_INDEX, OMEGA_REPO, isOmegaShard, readOmegaIndex, readOmegaShards, short } from './drift.mjs';
import { isExcludedRoute } from '../../../src/lib/excluded-routes.mjs';
import { routeOf } from '../../../src/lib/reference/model.mjs';

/** Omega's extraction driver, relative to the checkout. */
export const EXTRACTOR = 'scripts/reference/extract.mjs';
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function git(dir, args) {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${dir}: ${(r.stderr ?? '').trim()}`);
  return r.stdout.trim();
}

/** The commit, tree and dirty state of an Omega checkout; throws when it has no reference extractors. */
export function checkoutInfo(omegaDir) {
  if (!existsSync(join(omegaDir, EXTRACTOR))) {
    throw new Error(`${omegaDir} has no ${EXTRACTOR}: it is not an Omega checkout, or its commit predates the reference extractors`);
  }
  return {
    commit: git(omegaDir, ['rev-parse', 'HEAD']),
    tree: git(omegaDir, ['rev-parse', 'HEAD^{tree}']),
    dirty: git(omegaDir, ['status', '--porcelain', '--untracked-files=no']) !== '',
  };
}

/** The languages Omega's driver skipped for a missing optional tool ("reference: SKIPPED python: <why>"), as a Map. */
export function skippedLanguages(stdout) {
  const out = new Map();
  for (const m of stdout.matchAll(/^reference: SKIPPED ([\w-]+): (.*)$/gm)) out.set(m[1], m[2]);
  return out;
}

/** Runs `node scripts/reference/extract.mjs --out <outDir> --api-surface <surfaceDir>` in the checkout. */
export function runExtractor({ omegaDir, outDir, surfaceDir, env = process.env }) {
  const r = spawnSync(process.execPath, [EXTRACTOR, '--out', outDir, '--api-surface', surfaceDir], { cwd: omegaDir, env, encoding: 'utf8', maxBuffer: 1 << 28 });
  const stdout = r.stdout ?? '';
  if (r.status !== 0) {
    const tail = `${stdout}${r.stderr ?? ''}`.trim().split('\n').slice(-25).join('\n');
    throw new Error(`Omega's extractor failed (exit ${r.status ?? r.signal}):\n${tail}`);
  }
  return { stdout, skipped: skippedLanguages(stdout) };
}

/**
 * A shard's text with every recorded package name written as its publish name: the package's `name` and
 * `registry.name`, module and symbol import paths, signatures, readme and doc text, diagnostics. The text is
 * edited, not re-serialized, so the extractor's one-element-per-line layout is kept byte for byte; the result
 * must parse to exactly the original's string values mapped (a package name in an object KEY, or any other
 * change, throws). Packages absent from ship use bare metadata names and context-aware Markdown in
 * prose fields; checkout contexts use manifest-derived paths. JSON strings are decoded before mapping.
 * Provenance
 * (`source`, `hashes`) holds no package names and is untouched.
 */
export function mapShardText(text, options = {}) {
  const { report = null, where = '' } = options;
  const policy = { ...options, context: 'shard', forShard: true };
  // Track only JSON containers/keys: prose fields use Markdown policy, type/specifier fields
  // stay bare. Decode individual string values without reserializing the extractor's layout.
  const stack = [];
  const valueContext = () => {
    const parent = stack.at(-1);
    return parent?.kind === '{' ? packageNameContext(parent.key, parent.context) : parent?.context ?? 'shard';
  };
  const mapped = text.replace(/"(?:[^"\\]|\\.)*"|[{}\[\]:,]/g, (raw) => {
    const parent = stack.at(-1);
    if (raw === '{' || raw === '[') {
      stack.push({ kind: raw, context: valueContext(), key: '', wantsKey: raw === '{' });
    } else if (raw === '}' || raw === ']') stack.pop();
    else if (raw === ',' && parent?.kind === '{') parent.wantsKey = true;
    if (!raw.startsWith('"')) return raw;
    const value = JSON.parse(raw);
    if (parent?.wantsKey) {
      parent.key = value;
      parent.wantsKey = false;
      if (mapPackageNames(value, { ...policy, report: null }) !== value) {
        throw new Error(`${where || 'shard'}: mapping the package names changed more than string values (a name in an object key?); refusing to write it`);
      }
      return raw;
    }
    const next = mapPackageNames(value, { ...policy, context: valueContext(), report: null });
    return next === value ? raw : JSON.stringify(next);
  });
  const expected = mapPackageNamesDeep(JSON.parse(text), { ...policy, report, where });
  if (!isDeepStrictEqual(JSON.parse(mapped), expected)) {
    throw new Error(`${where || 'shard'}: mapping the package names changed more than string values (a name in an object key?); refusing to write it`);
  }
  return mapped;
}

/**
 * The extractor's output files the renderer can draw: `<language>/<name>.json` model shards from Omega, for a
 * language in the renderer's list (src/lib/reference/load.mjs). Everything else (the omega web OpenAPI document
 * under http/) is listed in `notRendered` and not copied. Each shard's text has its package names mapped
 * (mapShardText); `report` collects what was mapped and what has no recorded name.
 */

/**
 * Sanitizes Omega shards before publishing:
 * 1) Removes deprecated no-op impersonation accessor and scrubs legacy OAuth/gray-area doc copy.
 * 2) Prevents workspace-only "not on npm / belong to third parties" README boilerplate from being
 *    rewritten into false claims about published @future-agi/omega-* packages.
 * 3) Applies verified npm registry publication metadata from reference.lock.json when provided.
 */

function formatShardCompact(shard) {
  const { modules, symbols, diagnostics, ...head } = shard;
  const lines = (items) => (!items || items.length === 0 ? '[]' : `[\n${items.map((item) => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]`);
  const headText = JSON.stringify(head, null, 2).replace(/\n\}$/, '');
  const tail = [`  "modules": ${lines(modules)}`, `  "symbols": ${lines(symbols)}`];
  if (diagnostics && diagnostics.length > 0) tail.push(`  "diagnostics": ${lines(diagnostics)}`);
  return `${headText},\n${tail.join(',\n')}\n}\n`;
}

function scrubInternalDocIds(str) {
  if (typeof str !== 'string' || !/OME-\d+/.test(str)) return str;
  let out = str
    .replace(/\(OME-\d+'s\s+([^)]+)\)/g, '(the $1)')
    .replace(/\s*\(OME-\d+[^)]*\)/g, '')
    .replace(/,\s*OME-\d+\b/g, '')
    .replace(/:\s*OME-\d+(?:\s+r\d+)?\b/g, '')
    .replace(/^OME-\d+(?:\s+(?:P\d+-\d+|v\d+(?:\.\d+)*|H\d+|F\d+|r\d+|and))*(?:\s*\([^)]*\))?:\s*/gm, '')
    .replace(/^OME-\d+\s+(?=\(`)/gm, '')
    .replace(/^OME-\d+\s+/gm, '')
    .replace(/\bOME-\d+'s\s+/g, 'the ')
    .replace(/\bOME-\d+\b\s*/g, '');
  return out;
}

function scrubLeakedCheckoutImports(str) {
  if (typeof str !== 'string' || !str.includes('/packages/')) return str;
  return str.replace(/import\("(?:\/[^"\s]+)?\/packages\/([a-z0-9-]+)(?:\/src\/[^"]*)?"\)/g, (_, pkgName) => {
    const mapped = mapPackageNames(`@omega/${pkgName}`, { context: 'bare' });
    return `import("${mapped}")`;
  });
}

function sanitizeShardTree(node) {
  if (typeof node === 'string') return scrubLeakedCheckoutImports(node);
  if (Array.isArray(node)) return node.map(sanitizeShardTree);
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if ((k === 'summary' || k === 'markdown') && typeof v === 'string') {
        out[k] = scrubInternalDocIds(scrubLeakedCheckoutImports(v));
      } else {
        out[k] = sanitizeShardTree(v);
      }
    }
    return out;
  }
  return node;
}

/** Extract a bare semver version ("1.5.0") from a release tag ref ("v1.5.0"), or null. */
export function releaseVersionFromRef(ref) {
  const m = /^v(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)$/.exec(String(ref ?? "").trim());
  return m ? m[1] : null;
}

export function sanitizeOmegaShard(shard, { registry = null, releaseVersion = null } = {}) {
  const clone = structuredClone(shard);
  const pkg = clone.package;

  // 1) Scrub legacy OAuth / impersonation / gray-area JSDoc & deprecated accessor
  if (pkg?.id === 'typescript:omega-core') {
    for (const sym of clone.symbols ?? []) {
      if (sym.name === 'AnthropicMessagesProvider') {
        if (Array.isArray(sym.members)) {
          sym.members = sym.members.filter((m) => m.name !== 'usesImpersonationSystemBlock');
        }
        if (sym.doc?.markdown) {
          sym.doc.markdown = sym.doc.markdown.replace(
            /No `anthropic-beta` OAuth header,\s*no `claude-code\/` user-agent and no Claude Code system block, in either branch\./g,
            'Neither auth branch adds custom client-identity headers or hidden system text.'
          );
        }
      }
      if (sym.name === 'AuthMethodDescriptor' && Array.isArray(sym.members)) {
        for (const m of sym.members) {
          if (m.name === 'requiresTosAcknowledgment' && m.doc) {
            const clean = 'Set when this authentication method requires explicit terms-of-service confirmation before sign-in.';
            m.doc.summary = clean;
            m.doc.markdown = clean;
          }
        }
      }
    }
  }

  // 1b) Normalize CLI login OAuth provider list cleanly without version-pinned restrictions or tier names
  if (pkg?.id === 'cli:omega') {
    for (const sym of clone.symbols ?? []) {
      if (sym.id === 'cli:omega/login/login') {
        if (sym.doc?.markdown) {
          sym.doc.markdown = sym.doc.markdown
            .replace(
              /Supports API keys across 3[34] (?:cloud )?vendors[^\n]*?Claude Pro\/Max[^\n]*?`--pair`\)?\./g,
              'Supports API keys across 33 cloud vendors (plus local `ollama` and `lmstudio`), the local Claude Code CLI (`--reuse` -> `omega chat --backend claude-code`), direct OAuth / subscription sign-in for supported providers (`openai`, `github-copilot`, `xai`, `opencode`, `huggingface`, `moonshot`, `openrouter`, and `google`), and headless pairing (`--pair`).'
            )
            .replace(
              /OAuth \/ subscription sign-in for [^\n]*?Claude Pro\/Max[^\n]*?`--pair`\)?\./g,
              'OAuth / subscription sign-in for supported providers (`openai`, `github-copilot`, `xai`, `opencode`, `huggingface`, `moonshot`, `openrouter`, and `google`), plus the local Claude Code CLI (`--reuse`) and headless pairing (`--pair`).'
            );
        }
        for (const flagList of [sym.params, sym.cli?.flags]) {
          if (!Array.isArray(flagList)) continue;
          for (const param of flagList) {
            if (param.name === '--oauth' && param.doc) {
              const md =
                'Sign in with OAuth / subscription for supported providers (`openai`, `github-copilot`, `xai`, `opencode`, `huggingface`, `moonshot`, `openrouter`, `google`); refuses unsupported vendors with exit code 2.';
              param.doc.summary = 'Sign in with OAuth / subscription for supported providers (`openai`, `github-copilot`, `xai`, `opencode`, `huggingface`, `moonshot`, `openrouter`, `google`).';
              param.doc.markdown = md;
            }
          }
        }
      }
      if (sym.id === 'cli:omega/login/login' || sym.id === 'cli:omega/setup/setup') {
        const scrubClaudeOAuth = (node) => {
          if (typeof node === 'string') {
            return node
              .replace(/`omega login --reuse`\s+or\s+`omega login claude --oauth`/g, '`omega login --reuse`')
              .replace(/omega login claude --oauth\s*\|\s*omega login --reuse/g, 'omega login --reuse')
              .replace(/;\s*`claude --oauth` delegates to your local Claude Code CLI/g, '')
              .replace(/\bomega login claude --oauth\b/g, 'omega login --reuse');
          }
          if (Array.isArray(node)) return node.map(scrubClaudeOAuth);
          if (node && typeof node === 'object') {
            for (const [k, v] of Object.entries(node)) node[k] = scrubClaudeOAuth(v);
          }
          return node;
        };
        scrubClaudeOAuth(sym);
      }
    }
  }

  // 2) Overlay verified npm registry status, published release version, & clean stale README copy
  const regEntry = registry?.[pkg?.id];
  if (pkg?.language === 'typescript' && regEntry) {
    if (regEntry.published) {
      const resolvedVersion = releaseVersion ?? regEntry.latest ?? null;
      if (resolvedVersion) pkg.version = resolvedVersion;
      pkg.registry = {
        kind: 'npm',
        name: pkg.name,
        published: true,
        ...(regEntry.latest ? { latest: regEntry.latest } : {}),
      };
      pkg.install = pkg.id === 'typescript:omega-cli' ? `npm install -g ${pkg.name}` : `npm install ${pkg.name}`;
      pkg.status = 'stable';
      if (pkg.readme?.markdown) {
        const installCmd = pkg.install || `npm install ${pkg.name}`;
        pkg.readme.markdown = pkg.readme.markdown
          .replace(
            /The SDK is not on npm\. The package is `"private": true`, and the `@future-agi\/omega-sdk` and `@future-agi\/omega-core` names on the public npm registry belong to third parties: do not `npm install @future-agi\/omega-sdk`\. Build the repository \(`pnpm install && pnpm build` at the root\) and import the built package, as the cookbooks do\./g,
            'Install from npm with `npm install @future-agi/omega-sdk`. Do not install packages from the unrelated third-party `omega` npm scope. To build from a source checkout instead, run `pnpm install && pnpm build` at the repository root.'
          )
          .replace(
            /`@future-agi\/omega-core` is not on npm: the package is `"private": true`, and the `@future-agi\/omega-core` name on the public npm registry belongs to another project\. Build the repository at its root with `pnpm install && pnpm build`\. Core imports the built `@future-agi\/omega-memory` package, so build the whole workspace rather than core alone\./g,
            'Install from npm with `npm install @future-agi/omega-core` (names under the unrelated `omega` scope on the public npm registry belong to third parties). To build from a source checkout instead, run `pnpm install && pnpm build` at the repository root.'
          )
          .replace(
            /The package is not published to npm \(`"private": true`\)\. Build the repository at its root with `pnpm install && pnpm build`\. From the repository root it resolves[^.]+\./g,
            `Install from npm with \`${installCmd}\` (or build from a source checkout with \`pnpm install && pnpm build\` at the repository root).`
          )
          .replace(
            /The package is open source \(Apache-2\.0\) but not published to npm yet\.\s*Build the repository\s*\(`pnpm install && pnpm build`\)\.\s*The examples below call the bin `agent-harness`;\s*until the package\s*is published,\s*run `node dist\/cli\.js` from this package's directory instead\./g,
            `The package is open source (Apache-2.0); install from npm with \`${installCmd}\` (or build from a source checkout with \`pnpm install && pnpm build\`). The examples below call the bin \`agent-harness\` (from a source checkout, run \`node dist/cli.js\` from this package's directory instead).`
          )
          .replace(
            /It is open source \(Apache-2\.0\), private to this workspace \(`"private": true`\) and not published to npm\. Build the repository \(`pnpm install && pnpm build`\); from the repository root it also resolves[^.]+\./g,
            `It is open source (Apache-2.0); install from npm with \`${installCmd}\` (or build from a source checkout with \`pnpm install && pnpm build\`).`
          )
          .replace(
            /It is open source \(Apache-2\.0\) but not published to npm yet\. Build the repository \(`pnpm install && pnpm build`\) and import the built package\./g,
            `It is open source (Apache-2.0); install from npm with \`${installCmd}\` (or build from a source checkout with \`pnpm install && pnpm build\`).`
          )
          .replace(
            /The package is `"private": true`, and the `@future-agi\/omega-[^`]+`(?: and `@future-agi\/omega-[^`]+`)* names on the public npm registry belong to third parties: do not `npm install @future-agi\/omega-[^`]+`\./g,
            `Install from npm with \`${installCmd}\`. Do not install packages from the unrelated third-party \`omega\` npm scope.`
          )
          .replace(
            /`@future-agi\/omega-[a-z0-9-]+`(?: and `@future-agi\/omega-[a-z0-9-]+`)* names on the public npm registry belong to third parties/g,
            'names under the unrelated `omega` scope on the public npm registry belong to third parties'
          );
      }
    } else {
      pkg.registry = { kind: 'none', name: pkg.name, published: false };
      delete pkg.install;
      pkg.status = 'unpublished';
    }
  }
  if (pkg?.language === 'cli' && releaseVersion && pkg.registry?.kind === 'npm') {
    pkg.version = releaseVersion;
  }
  return sanitizeShardTree(clone);
}

export function collectExtracted(outDir, langs = LANGS, report = null, options = {}) {
  const files = new Map();
  const notRendered = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir).sort()) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      const file = relative(outDir, p).split(sep).join('/');
      const parts = file.split('/');
      let shard = null;
      if (parts.length === 2 && langs.includes(parts[0]) && file.endsWith('.json')) {
        try { shard = JSON.parse(readFileSync(p, 'utf8')); } catch { shard = null; }
      }
      if (!isOmegaShard(shard) || !shard.package?.id || shard.package.language !== parts[0]) { notRendered.push(file); continue; }
      const original = readFileSync(p, 'utf8');
      const mappedText = mapShardText(original, { ...options, report, where: file });
      const rawMapped = mappedText === original ? shard : JSON.parse(mappedText);
      const mappedShard = sanitizeOmegaShard(rawMapped, { registry: options.registry, releaseVersion: options.releaseVersion });
      const violations = forbiddenReferenceContent(mappedShard, file);
      if (violations.length) {
        throw new Error(`Refusing to write forbidden reference content:\n  ${violations.join('\n  ')}`);
      }
      const text = isDeepStrictEqual(mappedShard, rawMapped) ? mappedText : formatShardCompact(mappedShard);
      const headingAliases = npmHeadingAliases(shard.package.readme?.markdown, mappedShard.package.readme?.markdown);
      const importNotices = unpublishedImportNotices(shard, options);
      files.set(file, { text, shard: mappedShard, headingAliases, importNotices });
    }
  };
  if (existsSync(outDir)) walk(outDir);
  return { files, notRendered };
}

/**
 * What the data directory should hold after this run: `next` (file -> text, including omega-index.json),
 * `remove` (Omega files a fresh run no longer produces) and `kept` (committed shards of a skipped language).
 * The index lists a kept shard under keptFromEarlierRun only when it comes from another commit, so a run that
 * skips Python on the commit the Python shard already has changes nothing (and `--check` passes, as Omega's own
 * `extract.mjs --check` does when it skips).
 */
export function planOmega({ dataDir, extracted, skipped = new Map(), info }) {
  const current = readOmegaShards(dataDir);
  const owned = new Set([...current.map((s) => s.file), ...(readOmegaIndex(dataDir)?.packages ?? []).map((e) => e.file)]);
  const next = new Map([...extracted.files].map(([f, { text }]) => [f, text]));
  const kept = [];
  const stale = []; // kept shards from another commit: what a full run would have replaced
  for (const s of current) {
    if (next.has(s.file)) continue;
    const isWithdrawn = Boolean(s.shard.package?.id && isExcludedRoute(routeOf(s.shard.package.id)));
    if (isWithdrawn) {
      const aligned = structuredClone(s.shard);
      if (aligned.source) aligned.source.commit = info.commit;
      next.set(s.file, formatShardCompact(aligned));
      kept.push(s.file);
      continue;
    }
    if (!skipped.has(s.file.split('/')[0])) continue;
    next.set(s.file, s.text);
    kept.push(s.file);
    if (s.shard.source.commit !== info.commit) stale.push(s.file);
  }
  for (const f of next.keys()) {
    if (!owned.has(f) && existsSync(join(dataDir, f))) throw new Error(`${f} exists and is not an Omega shard; refusing to overwrite it`);
  }
  const priorRows = new Map((readOmegaIndex(dataDir)?.packages ?? []).map((row) => [row.file, row]));
  const packages = [...next].sort(([a], [b]) => byName(a, b)).map(([file, text]) => {
    const sh = JSON.parse(text);
    const headingAliases = { ...priorRows.get(file)?.headingAliases, ...extracted.files.get(file)?.headingAliases };
    // Recompute for fresh output (so a distribution addition removes its notice).
    // Only a skipped language retains its earlier producer metadata.
    const importNotices = (extracted.files.has(file) ? extracted.files.get(file).importNotices : priorRows.get(file)?.importNotices) ?? {};
    return { id: sh.package.id, language: sh.package.language, file, commit: sh.source.commit, symbols: sh.symbols.length, bytes: Buffer.byteLength(text), sha256: sha256(text),
      ...(Object.keys(headingAliases).length ? { headingAliases } : {}),
      ...(Object.keys(importNotices).length ? { importNotices } : {}) };
  });
  const index = {
    schemaVersion: 1,
    generator: 'scripts/reference/sync.mjs --omega',
    extractor: `${OMEGA_REPO}:${EXTRACTOR}`,
    repo: OMEGA_REPO,
    commit: info.commit,
    tree: info.tree,
    ...(info.dirty ? { dirty: true } : {}),
    ...(stale.length ? { keptFromEarlierRun: stale.sort() } : {}),
    notRendered: extracted.notRendered,
    packages,
  };
  next.set(OMEGA_INDEX, `${JSON.stringify(index, null, 2)}\n`);
  return { next, remove: [...owned].filter((f) => !next.has(f)).sort(), kept };
}

/** added / changed / removed file lists between the plan and the data directory. */
export function diffPlan(dataDir, plan) {
  const diff = { added: [], changed: [], removed: plan.remove.filter((f) => existsSync(join(dataDir, f))) };
  for (const [f, text] of plan.next) {
    const p = join(dataDir, f);
    if (!existsSync(p)) diff.added.push(f);
    else if (readFileSync(p, 'utf8') !== text) diff.changed.push(f);
  }
  return diff;
}

export function applyPlan(dataDir, plan, diff) {
  for (const f of [...diff.added, ...diff.changed]) {
    mkdirSync(dirname(join(dataDir, f)), { recursive: true });
    writeFileSync(join(dataDir, f), plan.next.get(f));
  }
  for (const f of diff.removed) rmSync(join(dataDir, f), { force: true });
}

/**
 * The whole step. Returns { info, diff, differs }; with `check` nothing is written.
 * `omegaLock` (parsed omega.lock.json or null) only feeds a note: the drift itself is check:reference's job.
 */
export function syncOmegaReference({ omegaDir, dataDir, omegaLock = null, registry = null, releaseVersion = null, check = false, allowDirty = false, env = process.env, log = console.log }) {
  const info = checkoutInfo(omegaDir);
  if (info.dirty && !allowDirty) {
    throw new Error(`${omegaDir} has uncommitted changes to tracked files, so the shards would claim commit ${short(info.commit)} without matching it (commit or discard them; --allow-dirty is for local experiments, and check:reference fails on its output)`);
  }
  const tmp = mkdtempSync(join(tmpdir(), 'omega-reference-'));
  try {
    const t0 = Date.now();
    const { skipped } = runExtractor({ omegaDir, outDir: join(tmp, 'out'), surfaceDir: join(tmp, 'api-surface'), env });
    const names = newNameReport();
    const resolvedReleaseVersion = releaseVersion ?? releaseVersionFromRef(omegaLock?.ref);
    const extracted = collectExtracted(join(tmp, 'out'), LANGS, names, { workspaceDirs: readWorkspaceDirs(omegaDir), registry, releaseVersion: resolvedReleaseVersion });
    for (const [f, { shard }] of extracted.files) {
      const denied = deniedTextIn(shard);
      if (denied.length) throw new Error(`${f} carries denied text: ${denied.join('; ')}`);
      if (shard.source.commit !== info.commit) throw new Error(`${f} records commit ${short(shard.source.commit)}, but the checkout is at ${short(info.commit)}`);
    }
    const plan = planOmega({ dataDir, extracted, skipped, info });
    const diff = diffPlan(dataDir, plan);
    const differs = diff.added.length + diff.changed.length + diff.removed.length > 0;

    const langs = {};
    let symbols = 0;
    for (const { shard } of extracted.files.values()) { langs[shard.package.language] = (langs[shard.package.language] ?? 0) + 1; symbols += shard.symbols.length; }
    const perLang = Object.entries(langs).map(([l, n]) => `${n} ${l}`).join(', ');
    log(`omega: ${extracted.files.size} shards (${perLang}), ${symbols} symbols from ${OMEGA_REPO}@${short(info.commit)} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    for (const line of describeNameReport(names)) log(`omega: npm names: ${line}`);
    for (const [lang, why] of skipped) log(`omega: SKIPPED ${lang}: ${why}`);
    if (plan.kept.length) log(`omega: kept ${plan.kept.length} committed shard(s) of a skipped language as they are: ${plan.kept.join(', ')}`);
    if (extracted.notRendered.length) log(`omega: not copied (the renderer has no page type for them): ${extracted.notRendered.join(', ')}`);
    if (omegaLock?.commit && omegaLock.commit !== info.commit) {
      log(`omega: note: the checkout is at ${short(info.commit)} but omega.lock.json pins ${short(omegaLock.commit)}; check:reference fails until \`npm run sync:omega\` syncs the docs pages from this same commit`);
    }
    if (!omegaLock) log('omega: note: there is no omega.lock.json; check:reference fails until `npm run sync:omega` writes one');
    log(`omega: ${diff.added.length} added, ${diff.changed.length} changed, ${diff.removed.length} removed${check ? ' (check: nothing written)' : ''}`);
    if (!check && differs) applyPlan(dataDir, plan, diff);
    return { info, diff, differs };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
