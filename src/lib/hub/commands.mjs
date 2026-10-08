/** The commands the detail page shows. Everything comes from the entry; nothing is invented. */
/** After a build there is no `omega` on PATH: the last two lines define it for this shell, from the checkout's own CLI. */
export const PREREQUISITES = [
  'git clone https://github.com/future-agi/omega.git',
  'cd omega',
  'pnpm install',
  'pnpm build',
  'export OMEGA_HOME="$PWD"',
  'omega() { node "$OMEGA_HOME/packages/cli/dist/index.js" "$@"; }'
];

export const addCommand = (id) => `omega hub add ${id}`;
export const runCommand = (id) => `omega hub run ${id}`;
export const installCommand = (id) => `omega hub add ${id} --install`;

/** What to do after `add --install`, from the entry's own install block. Each line is a real CLI command or a plain sentence. */
export function installFollowUp(entry, pluginId) {
  const install = entry.install;
  if (!install) return null;
  if (install.plugin) return { text: 'The plugin installs switched off. Read it, then enable it:', commands: [`omega plugins inspect ${pluginId ?? '<plugin id>'}`, `omega plugins enable ${pluginId ?? '<plugin id>'}`] };
  if (install.skillpack) {
    const where = install.skillpack === '.' ? entry.id : `${entry.id}/${install.skillpack}`;
    return { text: 'The skill pack is inspected and planned, not installed. Read the plan, then run the install command it prints:', commands: [`omega capability-packs inspect ${where}`, `omega capability-packs plan ${where}`] };
  }
  if (install.mcp) return { text: 'The MCP server is registered. Check it:', commands: [`omega mcp get ${install.mcp.name}`] };
  return null;
}

/** Plain-language requirements; unknown keys are shown as "key value", never dropped. */
export function describeRequires(requires, id) {
  const out = [];
  for (const [key, value] of Object.entries(requires ?? {})) {
    if (key === 'node') out.push({ text: `Node ${String(value).replace(/^>=\s*/, '')} or later` });
    else if (key === 'playwright' && value) out.push({ text: 'Playwright Chromium', command: 'pnpm --filter @omega/browser-tools-provider exec playwright install chromium' });
    else if (key === 'bins') out.push({ text: `${[].concat(value).join(', ')} on your PATH (the prerequisites below define it)` });
    else out.push({ text: `${key} ${typeof value === 'boolean' ? '' : String(value)}`.trim() });
  }
  return out;
}

export const liveCommand = (id, model) => `omega hub run ${id} --live ${model}`;
export const remixCommands = (id) => [`omega hub new my-${id} --from ${id}`, `omega hub check my-${id} --record`];
export const badgeMarkdown = (id) => `[![Run it on Omega Hub](https://img.shields.io/badge/Omega%20Hub-run%20it-6d5dfc)](https://docs.futureagi.com/hub/${id})`;

/** `.env`-style lines naming each key, with no value. */
export function envLines(keys) {
  return keys.filter((key) => key.for === 'live' || key.for === 'service').map((key) => `${key.name}=`).join('\n');
}

export function agentPrompt(entry) {
  return `From my Omega checkout (built with pnpm install and pnpm build; \`omega\` below means \`node packages/cli/dist/index.js\`), add the Omega Hub entry "${entry.id}" (${entry.title}) with \`omega hub add ${entry.id}\`, run it with no key using \`omega hub run ${entry.id}\`, and show me the output. ` +
    (entry.models.live.length > 0 ? `Then help me switch it to my own model by setting ${[...new Set(entry.models.live.flatMap((item) => item.keys))].join(' or ')} and running \`omega hub run ${entry.id} --live <model>\`. ` : '') +
    (entry.install ? `If it is a plugin, skill or MCP entry, install it with \`omega hub add ${entry.id} --install\`. ` : '') +
    'Do not print or commit any key values.';
}

export const keylessLabel = (keyless) => ({ scripted: 'scripted model', recorded: 'recorded model replies', echo: 'echo model', none: 'no model' })[keyless] ?? keyless;

/** A key name as the vendor a reader recognises. */
export const keyVendor = (name) => ({ OPENAI_API_KEY: 'OpenAI', ANTHROPIC_API_KEY: 'Anthropic', OMEGA_VERTEX_CREDS: 'Vertex', GEMINI_API_KEY: 'Gemini', GOOGLE_API_KEY: 'Google', OPENROUTER_API_KEY: 'OpenRouter' })[name] ?? name;
