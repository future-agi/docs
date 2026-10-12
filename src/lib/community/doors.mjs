/**
 * The "where to go" doors. Each door has a docs target (which may not be on the menu yet), an optional
 * GitHub target that only works once the repository is public, and a one-line "goes to" note.
 * resolveDoor never returns a dead link: a gated door falls back to the docs page that explains it.
 */
const REPO = (config) => `https://github.com/${config.repo}`;

export function buildDoors(config) {
  const base = REPO(config);
  const d = config.discussions;
  return [
    { id: 'help', icon: 'help', title: 'Get unstuck', line: 'The order to look things up in, then how to ask.', goes: 'Docs: Get help', docs: ['/docs/omega/help/get-help'] },
    { id: 'ask', icon: 'message', title: 'Ask a question', line: 'How do I do this? Why did it do that?', goes: 'GitHub Discussions: Q&A', docsGoes: 'Docs: Get help', github: `${base}/discussions/categories/${d.qa}`, docs: ['/docs/omega/help/get-help'] },
    { id: 'bug', icon: 'bug', title: 'Report a bug', line: 'The form asks for your commit and the output of omega doctor.', goes: 'GitHub Issues', docsGoes: 'Docs: Get help', github: `${base}/issues/new?template=bug_report.yml`, docs: ['/docs/omega/help/get-help#file-a-bug-report'] },
    { id: 'docs', icon: 'book', title: 'Fix or report a docs problem', line: 'Every docs page names the file it comes from.', goes: 'Docs: contribute to the docs', docs: ['/docs/omega/community/contribute/docs', '/docs/omega/contributing/writing-docs'] },
    { id: 'idea', icon: 'idea', title: 'Propose an idea', line: 'Start with the problem you have. Say if you would help build it.', goes: 'GitHub Discussions: Ideas', docsGoes: 'Docs: Contributing', github: `${base}/discussions/categories/${d.ideas}`, docs: ['/docs/omega/contributing'] },
    { id: 'share', icon: 'sparkles', title: 'Share what you built', line: 'One folder, one pull request. CI runs it with no key.', goes: 'Omega Hub: submit', local: '/hub/submit' },
    { id: 'security', icon: 'shield', title: 'Report a security problem', line: 'Never in a public issue or discussion.', goes: 'Docs: security policy', docs: ['/docs/omega/contributing/security'], tone: 'warn' },
    { id: 'changes', icon: 'route', title: 'Follow what changed', line: 'Newest first, with Known issues and Deprecations beside it.', goes: 'Docs: Changelog', docs: ['/docs/omega/help/changelog'] }
  ];
}

/**
 * @param door one entry of buildDoors
 * @param ctx { on: boolean, known: (href) => boolean }
 * @returns { href, external, gated } or null when nothing resolves
 */
export function resolveDoor(door, { on, known }) {
  if (door.local) return { href: door.local, external: false, gated: false, goes: door.goes };
  if (door.github && on) return { href: door.github, external: true, gated: false, goes: door.goes };
  const doc = (door.docs ?? []).find((href) => known(href.split('#')[0]));
  if (doc) return { href: doc, external: false, gated: Boolean(door.github), goes: door.docsGoes ?? door.goes };
  return null;
}
