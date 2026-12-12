/**
 * The Hub's old URLs (before the registry, every entry lived at /hub/<id>; makers at /hub/makers).
 * These 27 ids were the git-synced catalog at the switch to the registry (SPEC §2.3, §7.6). They are a
 * fixed historical list, so the redirect pages exist even in a build with no registry data.
 */
export const LEGACY_IDS = Object.freeze([
  'bank-voice-line', 'cafe-chat-page', 'chatbot-with-memory', 'ci-release-gate', 'coding-agent',
  'data-analyst', 'document-qa', 'engineering-team', 'first-agent', 'incident-team', 'local-web-gui',
  'mcp-notes-agent', 'notes-plugin', 'omega-coding-skills', 'payment-saga', 'research-society',
  'self-improving-agent', 'serve-tools-over-mcp', 'shop-browser-assistant', 'slack-and-whatsapp',
  'society-tree', 'sql-analyst', 'summarize-feedback', 'support-org', 'support-skill-pack',
  'verified-task-tree', 'web-chat-app'
]);

/** The publisher every old entry moved to. */
export const LEGACY_PUBLISHER = 'future-agi';

/**
 * Where each old /hub/<id> goes: the entry page when the registry lists `future-agi/<id>` (or a tombstone
 * or a redirect stands at that reference); else the entry's card on /hub (`/hub#<id>`) when /hub lists it
 * from the omega repository (`catalogueIds`, see catalogue.mjs); else the browse page. An old link never
 * lands on a 404, and never loses the entry while /hub shows it.
 */
export function legacyRedirects(knownRefs = new Set(), catalogueIds = new Set()) {
  return LEGACY_IDS.map((id) => {
    const ref = `${LEGACY_PUBLISHER}/${id}`;
    return { id, to: knownRefs.has(ref) ? `/hub/${ref}` : catalogueIds.has(id) ? `/hub#${id}` : '/hub' };
  });
}
