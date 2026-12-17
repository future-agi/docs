// Text the published reference must never carry. A shard generated
// from a non-public Omega commit once documented a constant that posed as
// another vendor's first-party CLI on a subscription sign-in path, with the
// identity string as its value and a doc comment calling it a terms-of-service
// gray area. Omega removed it in 1.0.0; this deny-list keeps such text from
// coming back through a sync.
//
// The rules are narrow on purpose. Public Omega 1.0.1 has a deprecated
// `usesImpersonationSystemBlock` accessor (always false), a class doc that says
// the provider sends "no Claude Code system block", and a
// `requiresTosAcknowledgment` property: all of those must still pass.

/** { id, re }: `re` is tested against every string value of a shard (object keys are not checked). */
export const DENIED_TEXT = [
  { id: 'withdrawn-subscription-oauth-constant', re: /ANTHROPIC_OAUTH_|OAUTH_IMPERSONATION/i },
  { id: 'claude-code-system-identity', re: /You are Claude Code\b/i },
  { id: 'impersonation-wording', re: /\bimpersonat(?:e|es|ed|ing|ion)\b[^.]{0,40}\b(?:first-party|Claude|Anthropic)\b|\bimpersonation system (?:block|prompt)\b/i },
  { id: 'tos-gray-area', re: /\bToS gray area\b|\bterms[- ]of[- ]service gray area\b/i },
  { id: 'claude-pro-max-oauth', re: /\banthropic-oauth\b|Claude\s*\(\s*Pro\s*\/\s*Max\s*\)|Claude\s+Pro\s*(?:\/|&|and|or)\s*Max|Continue to Claude Sign-In/i },
];

/**
 * Every denied string in a shard, as "<symbol id or path>: <rule id>" (first hit per rule and place).
 * `where` names the nearest symbol (or the package for package-level text).
 */
export function deniedTextIn(shard) {
  const hits = new Set();
  const walk = (value, where) => {
    if (typeof value === 'string') {
      for (const r of DENIED_TEXT) if (r.re.test(value)) hits.add(`${where}: ${r.id}`);
    } else if (Array.isArray(value)) {
      for (const v of value) walk(v, where);
    } else if (value && typeof value === 'object') {
      const here = typeof value.id === 'string' && value.id.includes(':') ? value.id : where;
      for (const v of Object.values(value)) walk(v, here);
    }
  };
  walk(shard, shard?.package?.id ?? 'shard');
  return [...hits];
}
