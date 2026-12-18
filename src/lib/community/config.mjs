/**
 * The community config (schema omega-community/v1), pure and testable.
 * Source of truth: .github/community.json in the Omega repository, copied by scripts/omega/community-sync.mjs.
 * null or [] means "the section does not render": nothing here ever becomes a placeholder.
 */
export const DEFAULT_CONFIG = Object.freeze({
  schema: 'omega-community/v1',
  repo: 'future-agi/omega',
  public: false,
  discussions: { qa: 'q-a', ideas: 'ideas', showAndTell: 'show-and-tell', announcements: 'announcements', hub: 'hub' },
  chat: null,
  social: [],
  security: { privateReporting: false, email: null },
  conduct: { email: 'conduct@futureagi.com', escalation: null },
  maintainers: { team: null, handles: [] },
  roadmap: null,
  officeHours: null,
  events: [],
  programs: [],
  newsletter: null,
  contributorsWall: true
});

const PLACEHOLDER = /\b(tbd|todo|coming soon|example\.com|lorem)\b/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** An https URL, else null. Placeholder words and other schemes are refused. */
export function httpsUrl(value) {
  if (typeof value !== 'string' || PLACEHOLDER.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

const text = (value) => (typeof value === 'string' && value.trim() && !PLACEHOLDER.test(value) ? value.trim() : null);
const linkOf = (value, labelKey = 'name') => {
  const url = httpsUrl(value?.url);
  const label = text(value?.[labelKey]);
  return url && label ? { [labelKey]: label, url } : null;
};

/** Normalise a raw config. Unknown or invalid pieces are dropped (the section hides), never guessed. */
export function normalizeConfig(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_CONFIG;
  const programs = (Array.isArray(input.programs) ? input.programs : [])
    .map((p) => {
      const url = httpsUrl(p?.url);
      const name = text(p?.name);
      const summary = text(p?.summary);
      return url && name && summary ? { name, summary, url } : null;
    })
    .filter(Boolean);
  const events = (Array.isArray(input.events) ? input.events : [])
    .map((e) => {
      const url = httpsUrl(e?.url);
      const title = text(e?.title);
      const where = text(e?.where);
      const date = typeof e?.date === 'string' && ISO_DATE.test(e.date) && !Number.isNaN(Date.parse(`${e.date}T00:00:00Z`)) ? e.date : null;
      return url && title && where && date ? { title, date, where, url } : null;
    })
    .filter(Boolean);
  const office = input.officeHours;
  const officeHours = office && httpsUrl(office.url) && text(office.cadence) ? { cadence: text(office.cadence), url: httpsUrl(office.url), timezone: text(office.timezone) } : null;
  return {
    schema: d.schema,
    repo: typeof input.repo === 'string' && /^[\w.-]+\/[\w.-]+$/.test(input.repo) ? input.repo : d.repo,
    public: input.public === true,
    discussions: { ...d.discussions, ...(input.discussions && typeof input.discussions === 'object' ? input.discussions : {}) },
    chat: linkOf(input.chat),
    social: (Array.isArray(input.social) ? input.social : []).map((s) => linkOf(s)).filter(Boolean),
    security: { privateReporting: input.security?.privateReporting === true, email: text(input.security?.email) },
    conduct: { email: text(input.conduct?.email) ?? d.conduct.email, escalation: text(input.conduct?.escalation) },
    maintainers: { team: text(input.maintainers?.team), handles: (Array.isArray(input.maintainers?.handles) ? input.maintainers.handles : []).filter((h) => typeof h === 'string' && /^[\w-]+$/.test(h)) },
    roadmap: linkOf(input.roadmap),
    officeHours,
    events,
    programs,
    newsletter: linkOf(input.newsletter),
    contributorsWall: input.contributorsWall !== false
  };
}

/** Events that have not happened yet, soonest first. A date counts through its own day (UTC). */
export function upcomingEvents(events, now = Date.now()) {
  return events.filter((e) => Date.parse(`${e.date}T00:00:00Z`) + 86_400_000 > now).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** PUBLIC_HUB_DISCUSSIONS stays a deploy override: "on" or "off" wins, otherwise the config's `public` decides. */
export function resolveDiscussionsOn(config, envValue) {
  if (envValue === 'on') return true;
  if (envValue === 'off') return false;
  return config.public === true;
}
