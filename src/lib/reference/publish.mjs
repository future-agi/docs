/**
 * What the reference publishes from the shards (spec D8, section 6.2 `publish`):
 * site-side summary and README overrides, and a lint for internal wording
 * (ticket ids, private file:line references, internal vocabulary).
 *
 * The lint returns hits; check:reference compares them with
 * scripts/reference/publish-lint.baseline.json, so only NEW hits fail. Fixes
 * to existing hits belong upstream, in the Omega or kit docstrings.
 */
import { textOf } from './docs.mjs';

/**
 * A package README as the reference publishes it: HTML comments removed (README include markers such as
 * `<!-- include: examples/... -->` name repository paths), the first heading dropped when it only repeats the
 * package name (the page has its own H1), and the configured sections dropped
 * (`publish.readme.<id>.dropSections`: heading substrings).
 */
export function readmeOf(model, e) {
  let md = (e.pkg.readme?.markdown || '').replace(/<!--[\s\S]*?-->\n?/g, '');
  const first = md.match(/^\s*#{1,6}\s+(.+?)\s*#*\s*\n/);
  if (first && first[1].replace(/`/g, '').trim().toLowerCase() === e.pkg.name.toLowerCase()) md = md.slice(first[0].length).replace(/^\s+/, '');
  const drop = model.config.publish?.readme?.[e.pkg.id]?.dropSections || [];
  if (!md || !drop.length) return md;
  const out = [];
  let skip = 0;
  for (const line of md.split('\n')) {
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      if (skip && h[1].length <= skip) skip = 0;
      if (!skip && drop.some((d) => h[2].toLowerCase().includes(d.toLowerCase()))) { skip = h[1].length; continue; }
    }
    if (skip) continue;
    // A paragraph that names a dropped topic without its own heading.
    if (drop.some((d) => line.toLowerCase().includes(d.toLowerCase()))) continue;
    out.push(line);
  }
  return out.join('\n');
}

function patterns(model) {
  const lint = model.config.publish?.lint || {};
  return { deny: (lint.deny || []).map((p) => [p, new RegExp(p, 'g')]), allow: (lint.allow || []).map((p) => new RegExp(`^(?:${p})$`)) };
}

/** Lint one text: [{ pattern, match }]. */
export function lintText(text, model) {
  const { deny, allow } = patterns(model);
  const out = [];
  for (const [p, re] of deny) {
    re.lastIndex = 0;
    for (const m of String(text || '').matchAll(re)) if (!allow.some((a) => a.test(m[0]))) out.push({ pattern: p, match: m[0] });
  }
  return out;
}

/**
 * Every lint hit in what the reference publishes: package summaries and
 * READMEs, symbol and member docs. Returns sorted unique keys
 * '<where> <pattern> <match>' (stable, so the baseline diffs cleanly).
 */
export function publishLint(model) {
  const keys = new Set();
  const scan = (where, text) => { for (const h of lintText(text, model)) keys.add(`${where}\t${h.pattern}\t${h.match}`); };
  for (const e of model.packages.values()) {
    scan(`${e.pkg.id}:summary`, e.summary);
    scan(`${e.pkg.id}:readme`, readmeOf(model, e));
  }
  for (const s of model.symbols.values()) {
    scan(s.id, textOf(s.doc?.summary) + '\n' + (s.doc?.markdown || ''));
    // CLI pages also print exit-code meanings, option docs, routes and subcommand docs.
    const c = s.cli;
    if (c) {
      const parts = [...(c.exitCodes || []).map((e) => e.meaning), ...(c.localEndpoints || []).map((e) => e.summary), ...(c.flags || []).map((f) => f.doc?.markdown), ...(c.arguments || []).map((a) => a.doc?.markdown)];
      for (const sc of c.subcommands || []) parts.push(sc.doc?.summary, ...(sc.exitCodes || []).map((e) => e.meaning), ...(sc.flags || []).map((f) => f.doc?.markdown));
      scan(`${s.id}:cli`, parts.filter(Boolean).join('\n'));
    }
    for (const m of s.members || []) if (m.doc?.markdown) scan(`${s.id}#${m.anchor || m.name}`, m.doc.markdown);
  }
  return [...keys].sort();
}

/** Hits not in the baseline (an array of keys). */
export function newLintHits(model, baseline = []) {
  const have = new Set(baseline);
  return publishLint(model).filter((k) => !have.has(k));
}
