/** The commands the detail page shows. Everything comes from the entry; nothing is invented. */
export const PREREQUISITES = ['git clone https://github.com/future-agi/omega.git', 'cd omega', 'pnpm install', 'pnpm build'];

export const addCommand = (id) => `omega hub add ${id}`;
export const runCommand = (id) => `omega hub run ${id}`;
export const liveCommand = (id, model) => `omega hub run ${id} --live ${model}`;
export const remixCommands = (id) => [`omega hub new my-${id} --from ${id}`, `omega hub check my-${id} --record`];
export const badgeMarkdown = (id) => `[![Run it on Omega Hub](https://img.shields.io/badge/Omega%20Hub-run%20it-6d5dfc)](https://docs.futureagi.com/hub/${id})`;

/** `.env`-style lines naming each key, with no value. */
export function envLines(keys) {
  return keys.filter((key) => key.for === 'live' || key.for === 'service').map((key) => `${key.name}=`).join('\n');
}

export function agentPrompt(entry) {
  return `In my project, add the Omega Hub entry "${entry.id}" (${entry.title}) with \`omega hub add ${entry.id}\`, run it with no key using \`omega hub run ${entry.id}\`, and show me the output. ` +
    (entry.models.live.length > 0 ? `Then help me switch it to my own model by setting ${[...new Set(entry.models.live.flatMap((item) => item.keys))].join(' or ')} and running \`omega hub run ${entry.id} --live <model>\`. ` : '') +
    'Do not print or commit any key values.';
}

export const keylessLabel = (keyless) => ({ scripted: 'scripted model', recorded: 'recorded model replies', echo: 'echo model', none: 'no model' })[keyless] ?? keyless;
