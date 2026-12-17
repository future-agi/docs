// "Quick" checks over the committed shards: they need no source checkouts, so
// they are cheap enough to run on every pull request.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { sha256, validateShard } from './model.mjs';
import { OMEGA_INDEX, omegaDrift } from '../omega/drift.mjs';
import { deniedTextIn } from './denied-text.mjs';

/**
 * Data budget (Reference v2 spec, decision D5). Git stores objects
 * zlib-compressed, so the repository cost of the committed data is its
 * compressed size: all reference JSON together at most 8 MiB gzip, and no
 * single shard over 24 MiB raw (one file the renderer parses in one go).
 */
export const SIZE_BUDGET = { gzipTotal: 12 * 1024 * 1024, shardRaw: 24 * 1024 * 1024 };
const gz = (text) => gzipSync(text, { level: 6 }).length;

// A local absolute path in a structural field means an extractor leaked the
// machine it ran on (a source path, URL or id built from a checkout path).
// Documentation text and code (markdown, summaries, signatures, defaults,
// samples) may legitimately mention such paths: omega-core's docs explain that
// `/tmp/ws` is `/private/tmp/ws` on macOS. The root must start the value or
// follow a separator (`file:///Users/…`, `python:/home/…`), so an id or URL
// with a segment named `home` (`…/home/Page`) is not a local path.
const LOCAL_PATH = /(^|[\s:/="'(])\/(Users|home|private\/tmp|var\/folders)\//;
const STRUCTURAL_KEYS = new Set([
  'path', 'file', 'url', 'href', 'docsUrl', 'id', 'module', 'slug', 'target', 'inheritedFrom', 'replacement',
  'operation', 'calledBy', 'symbol', 'importPath', 'importPaths', 'exportPath', 'package', 'repo', 'generator', '$ref',
]);

/** The first structural field holding a local absolute path, as "key: value", or null. */

export const FORBIDDEN_REFERENCE_SYMBOL_PATTERNS = [
  /^ANTHROPIC_OAUTH_/i,
  /OAUTH_IMPERSONATION/i,
  /^usesImpersonationSystemBlock$/i,
];

export const FORBIDDEN_REFERENCE_TEXT_PATTERNS = [
  { id: 'anthropic-oauth-impersonation', re: /\bANTHROPIC_OAUTH_(?:IMPERSONATION_SYSTEM_BLOCK|BETA_HEADER)\b/i },
  { id: 'oauth-impersonation', re: /\bOAUTH_IMPERSONATION\b/i },
  { id: 'tos-gray-area', re: /\b(?:ToS|documented)\s+gray\s+area\b/i },
  { id: 'claude-code-system-identity', re: /You are Claude Code,\s*Anthropic|Claude Code\s+system\s+block/i },
  { id: 'impersonation-wording', re: /\bimpersonat(?:e|es|ed|ing|ion)\b/i },
];

/** Returns an array of deny-list violation messages for a parsed reference shard ([] when clean). */
export function forbiddenReferenceContent(shard, label = shard?.package?.id ?? 'shard') {
  const hits = [];
  const scanText = (text, where) => {
    if (typeof text !== 'string' || !text) return;
    for (const { id, re } of FORBIDDEN_REFERENCE_TEXT_PATTERNS) {
      if (re.test(text)) hits.push(`${label}: ${where} matched forbidden reference pattern "${id}"`);
    }
  };
  scanText(shard?.package?.summary, 'package.summary');
  scanText(shard?.package?.readme?.summary, 'package.readme.summary');
  scanText(shard?.package?.readme?.markdown, 'package.readme.markdown');
  for (const mod of shard?.modules ?? []) {
    scanText(mod.summary, `module:${mod.slug}.summary`);
    scanText(mod.doc?.summary, `module:${mod.slug}.doc.summary`);
    scanText(mod.doc?.markdown, `module:${mod.slug}.doc.markdown`);
  }
  for (const sym of shard?.symbols ?? []) {
    for (const re of FORBIDDEN_REFERENCE_SYMBOL_PATTERNS) {
      if (re.test(sym.name ?? '') || re.test(sym.slug ?? '')) {
        hits.push(`${label}: forbidden symbol "${sym.name ?? sym.slug}"`);
      }
    }
    scanText(sym.doc?.summary, `${sym.id}.doc.summary`);
    scanText(sym.doc?.markdown, `${sym.id}.doc.markdown`);
    scanText(sym.type?.text, `${sym.id}.type`);
    for (const m of sym.members ?? []) {
      for (const re of FORBIDDEN_REFERENCE_SYMBOL_PATTERNS) {
        if (re.test(m.name ?? '')) hits.push(`${label}: forbidden member "${sym.name}.${m.name}"`);
      }
      scanText(m.doc?.summary, `${sym.id}#${m.name}.doc.summary`);
      scanText(m.doc?.markdown, `${sym.id}#${m.name}.doc.markdown`);
      scanText(m.type?.text, `${sym.id}#${m.name}.type`);
    }
  }
  return hits;
}

export function localPathIn(value, key = '') {
  if (Array.isArray(value)) {
    for (const v of value) { const hit = localPathIn(v, key); if (hit) return hit; }
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) { const hit = localPathIn(v, k); if (hit) return hit; }
  } else if (typeof value === 'string' && STRUCTURAL_KEYS.has(key)) {
    if (LOCAL_PATH.test(value) || (key === 'path' && value.includes('//'))) return `${key}: ${value}`;
  }
  return null;
}

function* shardFiles(dir) {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) yield* shardFiles(p);
    else if (e.endsWith('.json') && e !== 'platform-index.json' && e !== OMEGA_INDEX && e !== 'index.json' && e !== 'usages.json') yield p;
  }
}

/** `omegaLock`: the parsed omega.lock.json, or null when it does not exist (drift.mjs). */
export function quickCheck({ lock, dataDir, omegaLock = null }) {
  const problems = [];
  for (const [id, s] of Object.entries(lock.sources ?? {})) if (!/^[0-9a-f]{40}$/.test(s.commit ?? '')) problems.push(`lock: source ${id} has no 40-hex commit`);
  for (const [k, v] of Object.entries(lock.inputs ?? {})) if (!/^[0-9a-f]{64}$/.test(v.sha256 ?? '')) problems.push(`lock: input ${k} has no sha256`);
  if (!lock.inputs?.swagger || !lock.inputs?.mcp) problems.push('lock: inputs.swagger / inputs.mcp missing (run sync:reference)');

  const shards = [];
  let gzBytes = 0;
  for (const p of shardFiles(dataDir)) {
    const text = readFileSync(p, 'utf8');
    gzBytes += gz(text);
    const raw = Buffer.byteLength(text);
    if (raw > SIZE_BUDGET.shardRaw) problems.push(`size: ${p.slice(dataDir.length + 1)} is ${(raw / 1048576).toFixed(1)} MiB raw, over the ${SIZE_BUDGET.shardRaw / 1048576} MiB per-shard budget`);
    let sh;
    try { sh = JSON.parse(text); } catch (e) { problems.push(`${p}: invalid JSON`); continue; }
    const local = localPathIn(sh);
    if (local) problems.push(`${p.slice(dataDir.length + 1)}: contains a local absolute path (${local.split(':')[0]})`);
    problems.push(...forbiddenReferenceContent(sh, p.slice(dataDir.length + 1)));
    for (const hit of deniedTextIn(sh)) problems.push(`${p.slice(dataDir.length + 1)}: denied text at ${hit} (scripts/reference/lib/denied-text.mjs)`);
    shards.push({ p, sh, text });
  }
  const indexPath = join(dataDir, 'platform-index.json');
  if (existsSync(indexPath)) {
    const idx = JSON.parse(readFileSync(indexPath, 'utf8'));
    gzBytes += gz(readFileSync(indexPath));
    const byFile = new Map(shards.map((s) => [s.p.slice(dataDir.length + 1), s]));
    for (const e of idx.packages) {
      const s = byFile.get(e.file);
      if (!s) problems.push(`index lists ${e.file}, which does not exist`);
      else if (sha256(s.text) !== e.sha256) problems.push(`${e.file}: sha256 differs from platform-index.json`);
    }
    const listed = new Set(idx.packages.map((e) => e.file));
    for (const s of shards) if (s.sh.source?.id && s.sh.source.id !== 'omega' && lock.sources?.[s.sh.source.id] && !listed.has(s.p.slice(dataDir.length + 1))) problems.push(`${s.p.slice(dataDir.length + 1)} is not listed in platform-index.json`);
    for (const id of Object.keys(lock.sources ?? {})) if (id !== 'omega' && !idx.packages.some((e) => e.source === id)) problems.push(`lock: source ${id} has no shard`);
    for (const s of shards) if (lock.sources?.[s.sh.source?.id] && s.sh.source.commit !== lock.sources[s.sh.source.id].commit) problems.push(`${s.p.slice(dataDir.length + 1)}: commit differs from the lock`);
  } else problems.push('platform-index.json is missing (run sync:reference)');
  const omegaIndexPath = join(dataDir, OMEGA_INDEX);
  if (existsSync(omegaIndexPath)) gzBytes += gz(readFileSync(omegaIndexPath));
  const usagesPath = join(dataDir, 'usages.json');
  if (existsSync(usagesPath)) gzBytes += gz(readFileSync(usagesPath));
  problems.push(...omegaDrift({ dataDir, omegaLock }));

  const ids = new Set();
  const routes = new Map();
  for (const { sh } of shards) {
    ids.add(sh.package.id);
    for (const m of sh.modules) ids.add(m.id);
    for (const s of sh.symbols) {
      ids.add(s.id);
      const key = s.id.toLowerCase();
      if (routes.has(key)) problems.push(`route collision: ${s.id} and ${routes.get(key)}`);
      routes.set(key, s.id);
    }
  }
  for (const { p, sh } of shards) {
    const rel = p.slice(dataDir.length + 1);
    const errs = validateShard(sh);
    if (errs.length) { problems.push(`${rel}: schema: ${errs[0]}`); continue; }
    for (const m of sh.modules) if (!m.id.startsWith(sh.package.id + '/')) problems.push(`${rel}: module ${m.id} is outside ${sh.package.id}`);
    const mods = new Set(sh.modules.map((m) => m.id));
    for (const s of sh.symbols) {
      if (!mods.has(s.module)) problems.push(`${rel}: ${s.id} refers to unknown module ${s.module}`);
      if (!s.id.startsWith(s.module + '/')) problems.push(`${rel}: ${s.id} is not under ${s.module}`);
      if (sh.package.language === 'rest' && s.module.endsWith('/schemas') && s.kind === 'operation') problems.push(`${rel}: operation ${s.id} sits in the reserved schemas module`);
    }
    let bad = 0;
    const checkTT = (tt, where) => {
      for (const r of tt?.refs ?? []) if (r.target && !ids.has(r.target.split('#')[0]) && bad++ < 5) problems.push(`${rel}: ${where} links to ${r.target}, which does not exist`);
    };
    const sigs = (list, where) => { for (const g of list ?? []) { checkTT(g.text, where); for (const q of g.parameters ?? []) checkTT(q.type, where); checkTT(g.returns?.type, where); } };
    for (const s of sh.symbols) {
      checkTT(s.type, s.id);
      for (const e of s.extends ?? []) checkTT(e, s.id);
      for (const e of s.implements ?? []) checkTT(e, s.id);
      sigs(s.signatures, s.id);
      for (const m of s.members ?? []) { checkTT(m.type, s.id); sigs(m.signatures, s.id); }
      for (const q of s.rest?.parameters ?? []) checkTT(q.type, s.id);
      checkTT(s.rest?.requestBody?.schema, s.id);
      for (const r of s.rest?.responses ?? []) checkTT(r.schema, s.id);
      for (const c of s.usages?.calledBy ?? []) if (!ids.has(c.split('#')[0])) problems.push(`${rel}: ${s.id} calledBy ${c}, which does not exist`);
      if (s.tool?.operation && !ids.has(s.tool.operation)) problems.push(`${rel}: ${s.id} maps to missing operation ${s.tool.operation}`);
    }
  }
  if (gzBytes > SIZE_BUDGET.gzipTotal) problems.push(`size: ${(gzBytes / 1048576).toFixed(1)} MiB of reference data (gzip) exceeds the ${SIZE_BUDGET.gzipTotal / 1048576} MiB budget`);
  return problems;
}
