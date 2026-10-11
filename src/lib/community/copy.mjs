/**
 * Every prelaunch-aware sentence on the community and Hub pages, keyed by whether GitHub is open to the public.
 * One switch (discussionsOn) flips all of it. No number is typed here: counts come from data at build time.
 */
export const copy = (on) => ({
  hubSortHelp: on ? 'Thumbs up counts are not available in this build.' : 'Likes open when the repository is public.',
  submitWhere: on ? null : 'future-agi/omega (it opens to the public soon)',
  submitRules: on ? null : 'The full rules ship with the Omega docs when the repository opens. Until then, omega hub --help lists every command.',
  makersLead: (hasLikes) => (hasLikes ? 'Sorted by thumbs up in the last 30 days.' : 'Sorted by number of entries.'),
  communityLead: on
    ? 'Omega is open source. Questions go to GitHub Discussions, bugs to Issues, and changes to pull requests that CI checks.'
    : 'Omega is open source and its repository opens to the public soon. Until then this page points at the docs that answer each question, and the Hub is open to browse.',
  gatedChip: 'Opens at launch'
});
