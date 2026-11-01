/**
 * The Hub rules (`omega-hub-rules/v1`, SPEC §6.8) as the pages show them. Every word a reviewer
 * enforces comes from the registry's rules file, which the export embeds; the pages hold none of it,
 * so /hub/submit cannot say something the reviewers do not enforce.
 */
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const list = (value) => (Array.isArray(value) ? value : []);

/** A normalized view of the rules: missing parts become empty, never invented. */
export function rulesView(rules) {
  if (!rules || typeof rules !== 'object') return null;
  const counts = rules.counts && typeof rules.counts === 'object' ? rules.counts : {};
  const trending = rules.trending && typeof rules.trending === 'object' ? rules.trending : {};
  const weights = trending.weights && typeof trending.weights === 'object' ? trending.weights : {};
  const targets = rules.targets && typeof rules.targets === 'object' ? rules.targets : {};
  const contacts = rules.contacts && typeof rules.contacts === 'object' ? rules.contacts : {};
  const security = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(text(contacts.security)) ? text(contacts.security) : '';
  const discord = /^https:\/\/[^\s]+$/.test(text(contacts.discord)) ? text(contacts.discord) : '';
  return {
    version: Number.isFinite(rules.version) ? rules.version : null,
    effectiveAt: text(rules.effectiveAt),
    admission: list(rules.admission).map((step) => ({ step: text(step?.step), title: text(step?.title), text: text(step?.text) })).filter((step) => step.title || step.text),
    content: list(rules.content).map((rule) => ({ key: text(rule?.key), text: text(rule?.text) })).filter((rule) => rule.text),
    checklist: list(rules.checklist).map((item) => ({ key: text(item?.key), text: text(item?.text) })).filter((item) => item.text),
    counts: { installs: text(counts.installs), opens: text(counts.opens), likes: text(counts.likes) },
    trending: {
      text: text(trending.text),
      weights: Object.entries(weights).filter(([, w]) => Number.isFinite(w)).map(([name, w]) => ({ name, weight: w }))
    },
    reviewMeans: [].concat(rules.reviewMeans ?? []).map(text).filter(Boolean),
    targets: { review: text(targets.review), securityReport: text(targets.securityReport), otherReport: text(targets.otherReport) },
    contacts: { discord, security, securityNote: text(contacts.securityNote) }
  };
}

/**
 * A rules sentence split on `backticks`, so command names render as code. The text is never parsed as
 * markup: each piece is plain text, marked as code or not.
 */
export function codeSpans(value) {
  const parts = String(value ?? '').split('`');
  if (parts.length % 2 === 0) return [{ code: false, text: String(value ?? '') }];
  return parts.map((text, i) => ({ code: i % 2 === 1, text })).filter((part) => part.text);
}

const WEIGHT_NAMES = { installs7d: 'installs in the last 7 days', likes7d: 'likes in the last 7 days' };
/** The Trending formula in words, from the weights: "installs in the last 7 days × 1 + likes … × 3". */
export const formulaText = (weights) => weights.map(({ name, weight }) => `${WEIGHT_NAMES[name] ?? name} × ${weight}`).join(' + ');

/** Every string of the rules a page renders; tests and the build check look for each one in the HTML. */
export function displayedStrings(view) {
  if (!view) return [];
  return [
    ...view.admission.flatMap((step) => [step.title, step.text]),
    ...view.content.flatMap((rule) => [rule.key, rule.text]),
    ...view.checklist.map((item) => item.text),
    view.counts.installs, view.counts.opens, view.counts.likes,
    view.trending.text,
    ...view.reviewMeans,
    view.targets.review, view.targets.securityReport, view.targets.otherReport,
    view.contacts.securityNote ? '' : view.contacts.security, view.contacts.securityNote
  ].filter(Boolean);
}
