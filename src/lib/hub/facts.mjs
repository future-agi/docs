/**
 * What an entry page and a card say about an entry, derived from the export only. Never invents a
 * number: a count of 0 reads "—", a missing field is left out (SPEC §6.2, §6.7).
 */
import { parseRef, entryHref } from './registry.mjs';

export const TIERS = Object.freeze({
  official: { label: 'Official', meaning: 'Published by Future AGI.' },
  verified: { label: 'Verified publisher', meaning: 'A Future AGI maintainer confirmed who this publisher is.' },
  community: { label: 'Community reviewed', meaning: 'Published by a community member.' }
});
/** The badge tooltip of §2.4: what every tier shares, and what review does not mean. */
export const TIER_NOTE = 'Every version on the Hub is checked automatically and approved by a Future AGI maintainer. Review is not a code audit: an entry runs with your permissions.';
export const tierLabel = (tier) => TIERS[tier]?.label ?? 'Community reviewed';
export const tierMeaning = (tier) => TIERS[tier]?.meaning ?? TIERS.community.meaning;

/** 1234 -> "1.2k", as Hugging Face prints counts. */
export function formatCount(value) {
  const n = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  if (n < 1000) return String(n);
  const [unit, size] = n < 1_000_000 ? ['k', 1000] : ['M', 1_000_000];
  const scaled = n / size;
  return `${scaled < 10 ? Math.floor(scaled * 10) / 10 : Math.floor(scaled)}${unit}`;
}

/** Installs and opens: "—" until there is data, never an invented 0 (HF's "not tracked", §6.2). */
export const countText = (value) => (Number.isFinite(value) && value > 0 ? formatCount(value) : '—');

/** An SVG polyline for a 30-day series, or null when every day is 0 (then nothing is drawn). */
export function sparkline(series, width = 120, height = 28) {
  const values = Array.isArray(series) ? series.map((v) => (Number.isFinite(v) && v > 0 ? v : 0)) : [];
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const max = Math.max(...values);
  const step = width / (values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`).join(' ');
  return { width, height, points };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-10-14T09:00:00Z" -> "Oct 14, 2026", in UTC so every build prints the same. */
export function shortDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
  return match ? `${MONTHS[Number(match[2]) - 1]} ${Number(match[3])}, ${match[1]}` : '';
}

/** "sha256:ab12cd34…" -> "sha256:ab12cd34". */
export const shortDigest = (digest) => {
  const match = /^(sha256:)?([0-9a-f]{8})/i.exec(String(digest ?? ''));
  return match ? `sha256:${match[2].toLowerCase()}` : '';
};

/** The five labelled lines of the confirmed disclosure (§6.7), in the order the page shows them. */
export const DISCLOSURE_PARTS = Object.freeze([
  ['network', 'Network'], ['files', 'Files'], ['shell', 'Shell'], ['background', 'Keeps running'], ['credentials', 'Credentials']
]);
export function disclosureOf(disclosure) {
  if (!disclosure || typeof disclosure !== 'object') return null;
  const parts = DISCLOSURE_PARTS.map(([key, label]) => ({ key, label, text: String(disclosure[key] ?? '').trim() })).filter((part) => part.text);
  const summary = String(disclosure.summary ?? '').trim();
  return summary || parts.length ? { summary, parts } : null;
}

const STATUS_TEXT = { pass: 'Passed', flag: 'Flagged, reviewed', fail: 'Failed' };

/**
 * The Evidence panel (§6.7, §7.2): the reviewed version and digest, then each automated check with its
 * status, titled from the rules file (the export's `rules.admission`), in the rules' order.
 */
export function evidenceOf(entry, rules) {
  const latest = entry.latest ?? {};
  const summary = latest.checkSummary ?? {};
  const statuses = summary.steps ?? {};
  const admission = Array.isArray(rules?.admission) ? rules.admission : [];
  const known = new Set(admission.map((step) => step.step));
  const steps = [
    ...admission.filter((step) => statuses[step.step]).map((step) => ({ id: step.step, title: step.title ?? step.step, status: statuses[step.step] })),
    ...Object.keys(statuses).filter((id) => !known.has(id)).map((id) => ({ id, title: id, status: statuses[id] }))
  ].map((step) => ({ ...step, statusText: STATUS_TEXT[step.status] ?? String(step.status) }));
  const commit = /^[0-9a-f]{7,40}$/i.test(String(latest.sourceCommit ?? '')) ? latest.sourceCommit.slice(0, 7) : null;
  const omega = /^[0-9a-f]{7,40}$/i.test(String(summary.omegaCommit ?? '')) ? summary.omegaCommit.slice(0, 7) : null;
  return {
    approved: shortDate(latest.approvedAt),
    version: latest.version ?? null,
    digest: shortDigest(latest.digest),
    commit,
    omega,
    networkOff: summary.network === 'none',
    steps,
    flagsReviewed: Number.isFinite(summary.flagsReviewed) ? summary.flagsReviewed : 0,
    rulesVersion: Number.isFinite(latest.rulesVersion) ? latest.rulesVersion : null
  };
}

/** "Derived from publisher/name" for a remix (§6.3), with a link when the target is listed. */
export function derivedFrom(entry, listed = new Set()) {
  const target = parseRef(entry.remixOf);
  if (!target) return null;
  return { ref: target.ref, version: target.version, href: listed.has(target.ref) ? entryHref(target.ref) : null };
}

/** Listed entries whose latest version remixes any version of `ref` (one level, like HF's model tree). */
export const remixesOf = (entries, ref) => entries.filter((entry) => parseRef(entry.remixOf)?.ref === ref && entry.ref !== ref);

/** Chromium is needed when the manifest says so (`requires.chromium`, or today's `requires.playwright`). */
export const needsChromium = (requires) => Boolean(requires && (requires.chromium || requires.playwright));

/**
 * "Checked live with <model> on <date>" (§6.7): Official entries only, since for other tiers the stamp is
 * the publisher's own claim. `checked` is a date string in the manifest.
 */
export function liveChecks(entry) {
  if (entry.tier !== 'official') return [];
  const live = entry.latest?.models?.live;
  return (Array.isArray(live) ? live : [])
    .filter((item) => typeof item?.checked === 'string' && /^\d{4}-\d{2}-\d{2}/.test(item.checked))
    .map((item) => ({ model: String(item.model), date: shortDate(item.checked) }));
}

const UNRANK = { 'rules change not yet met': 'rules change not yet met', quality: 'quality', 'misleading listing': 'misleading listing', 'under investigation': 'under investigation', other: 'other' };
/** "Not ranked: <category>" (§3.3); the private note never reaches the export. */
export const unrankedText = (entry) => (entry.ranked === false ? `Not ranked: ${UNRANK[entry.unrankedReason] ?? entry.unrankedReason ?? 'other'}` : null);

/** The tombstone line (§3.3): what happened to a removed or unlisted entry. */
export function tombstoneText(tombstone) {
  const category = String(tombstone?.category ?? '');
  const when = shortDate(tombstone?.at);
  const what = category === "publisher's request" ? "Removed at the publisher's request" : `Removed by Future AGI: ${category || 'breaks Hub rules'}`;
  return when ? `${what} · ${when}` : what;
}
