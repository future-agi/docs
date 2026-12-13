import core from '../data/reference/typescript/omega-core.json' with { type: 'json' };
import cli from '../data/reference/cli/omega.json' with { type: 'json' };
import cliPackage from '../data/reference/typescript/omega-cli.json' with { type: 'json' };
import { isPublished } from './reference/page-symbol.mjs';

const CLI_NAMES = new Set(['@future-agi/omega', '@future-agi/omega-cli']);

// Share the reference's publication decision; stale scopes cannot enable installs.
const canonicalNpm = (pkg) => isPublished(pkg)
  && pkg.name?.startsWith('@future-agi/')
  && pkg.registry?.kind === 'npm'
  && pkg.registry?.name === pkg.name;

export function omegaPublished() {
  return canonicalNpm(core.package) && core.package.name === '@future-agi/omega-core' && !!core.package.install;
}

export function omegaPublicationMarkdown(section) {
  if (section === 'prerequisite') {
    const library = omegaPublished()
      ? '**Omega.** Install the Omega library with `npm install @future-agi/omega-core`.'
      : '**Omega.** This integration requires an Omega environment; see the [Agent Command Center quickstart](/docs/command-center/quickstart) for platform setup.';
    // Generated records select the receipted owner; only ledgered names enable
    // the global command. Its receipt is independent of the core receipt.
    const owner = cli.package.registry?.name;
    const pkg = cliPackage.package;
    const install = pkg.name === owner && canonicalNpm(pkg) && CLI_NAMES.has(pkg.name) && pkg.install ? `npm install -g ${pkg.name}` : '';
    return library + (install ? ` Install the \`omega\` command with \`${install}\`.` : '');
  }
  if (section === 'gateway') {
    const example = omegaPublished()
      ? "```ts\nimport { chatCompletionsModel } from '@future-agi/omega-core';\n```\n\n"
      : '';
    return example + "Configure the provider's `baseUrl` as the gateway URL and supply your gateway key through `apiKey`.\n\nSee the [Agent Command Center quickstart](/docs/command-center/quickstart) for gateway setup.";
  }
  return '';
}
