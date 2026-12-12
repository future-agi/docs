import { PREREQUISITES } from '../hub/commands.mjs';

/** The three first-contribution tracks. Commands are the ones the Omega docs and the Hub submit page already publish. */
export const TRACKS = [
  {
    id: 'docs',
    icon: 'book',
    title: 'Fix a docs page',
    who: 'A typo, an unclear step, a broken link or a missing example.',
    steps: [
      { text: 'Find the file. A page at /docs/omega/<path> is docs/public-docs/<path>.md in the repository.' },
      { text: 'Fork the repository, clone your fork, and edit the file there.', cmd: 'gh repo fork future-agi/omega --clone' },
      { text: 'Check the page you changed.', cmd: 'node scripts/check-public-docs.mjs --paths docs/public-docs/<page>.md' },
      { text: 'Open a pull request and say what was wrong.' }
    ],
    guide: ['/docs/omega/community/contribute/docs', '/docs/omega/contributing/writing-docs']
  },
  {
    id: 'hub',
    icon: 'sparkles',
    title: 'Share something you built',
    who: 'An app, agent, team, workflow, skill, plugin or MCP server.',
    steps: [
      { text: 'Get a built checkout of Omega first. The last two lines define the omega command in your shell.', cmd: PREREQUISITES.join('\n') },
      { text: 'Start from a template.', cmd: 'omega hub new my-entry --kind app --author your-github-handle' },
      { text: 'Edit it. Keep a run that works with no key at all.' },
      { text: 'Check it and record the demo.', cmd: 'omega hub check my-entry --record' },
      { text: 'Open one pull request per entry.' }
    ],
    guide: ['/docs/omega/community/contribute/hub-entries', '/docs/omega/tutorials/share-your-agent']
  },
  {
    id: 'code',
    icon: 'code',
    title: 'Fix a bug or build an integration',
    who: 'A change to the runtime, the CLI, a provider or a connector.',
    steps: [
      { text: 'Pick an issue, or open one, and say you are taking it.' },
      { text: 'Install and build.', cmd: 'pnpm install --frozen-lockfile\npnpm build' },
      { text: 'Write a test that needs no key and fails first. Then make it pass.' },
      { text: 'Run every check, then open the pull request.', cmd: 'pnpm verify' }
    ],
    guide: ['/docs/omega/community/contribute/code', '/docs/omega/contributing']
  }
];

/** Ways to help that need no code. `on` items link to GitHub and only work once the repository is public. */
export const NO_CODE = [
  { text: 'Answer a question in Q&A', github: 'discussions/categories/{qa}' },
  { text: 'Reproduce a bug with a script that needs no key', docs: ['/docs/omega/help/get-help#make-the-reproduction-run-with-no-key'] },
  { text: 'Review an open pull request', github: 'pulls' },
  { text: "Improve a Hub entry's README", local: '/hub' }
];
