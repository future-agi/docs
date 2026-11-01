/** The commands an entry page shows, for the registry CLI (SPEC §12.2). Everything comes from the entry. */

export const INSTALL_DOCS = '/docs/omega/get-started/installation';

/**
 * `hub:publisher/name[@version]`, the CLI's registry reference (§2.3). The version is pinned only when it is
 * x.y.z: this text is copied into a shell, so nothing else ever follows the `@`.
 */
export const hubRef = (ref, version = null) => `hub:${ref}${version && /^\d+\.\d+\.\d+$/.test(String(version)) ? `@${version}` : ''}`;
/** The CLI default; regional, development and custom registries still need an override. */
export const DEFAULT_REGISTRY = 'https://api.futureagi.com/omega-hub/v1';
/** POSIX token quoting, shared with the in-app Hub command builder. */
export function shellQuote(value) {
  const text = String(value);
  return /^[a-zA-Z0-9_@%+=:,./-]+$/.test(text) ? text : `'${text.replaceAll("'", "'\"'\"'")}'`;
}
function registryArgs(registry) {
  const url = new URL(registry);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Invalid registry URL');
  const value = String(registry).replace(/\/+$/, '');
  return value === DEFAULT_REGISTRY ? [] : ['--registry', value];
}
export function hubCommand(args, registry = DEFAULT_REGISTRY) {
  return ['omega', 'hub', ...args, ...registryArgs(registry)].map(shellQuote).join(' ');
}
export function registryFlag(registry) {
  const args = registryArgs(registry);
  return args.length ? ` ${args.map(shellQuote).join(' ')}` : '';
}
export const addCommand = (ref, version, registry) => hubCommand(['add', hubRef(ref, version)], registry);
export const runCommand = (ref, version, registry) => hubCommand(['run', hubRef(ref, version)], registry);
export const installCommand = (ref, version, registry) => hubCommand(['add', hubRef(ref, version), '--install'], registry);
export const liveCommand = (ref, version, model, registry) => hubCommand(['run', hubRef(ref, version), '--live', model], registry);
/** A remix starts from an approved bundle and sets `remix_of` (§6.3). */
export const remixCommand = (ref, version, registry) => hubCommand(['new', `my-${ref.split('/')[1]}`.slice(0, 40).replace(/-+$/, ''), '--from', hubRef(ref, version)], registry);
export const loginCommand = (registry) => hubCommand(['login'], registry);
export const tokenLoginCommand = (registry) => hubCommand(['login', '--token-stdin'], registry);
export const publishCommand = (registry) => hubCommand(['publish', './my-entry', '--wait'], registry);
export const statusCommand = (registry) => hubCommand(['status'], registry);
export const publishCommands = (registry) => [loginCommand(registry), publishCommand(registry)].join('\n');
/** Missing key data is not evidence that an entry needs no key. */
export const noKeysNeeded = (entry) => Array.isArray(entry.latest?.keys) && entry.latest.keys.length === 0;
export const vendorLabel = (vendor) => ({ openai: 'OpenAI', anthropic: 'Anthropic', vertex: 'Vertex AI', gemini: 'Gemini', google: 'Google', openrouter: 'OpenRouter' })[vendor] ?? vendor;

/** What to run after `add --install`, from the manifest's own install block (plugins install switched off). */
export function installFollowUp(manifest) {
  const install = manifest?.install;
  if (!install || typeof install !== 'object') return null;
  const id = String(manifest.id ?? '');
  if (install.plugin) return { text: 'The plugin installs switched off. Run omega plugins list, replace PLUGIN_ID below with its installed id, then inspect and verify it before enabling it.', commands: ['omega plugins list', 'omega plugins inspect PLUGIN_ID', 'omega plugins verify PLUGIN_ID', 'omega plugins enable PLUGIN_ID'] };
  if (install.skillpack) {
    const where = install.skillpack === '.' ? id : `${id}/${install.skillpack}`;
    return { text: 'The skill pack is inspected and planned, not installed. Read the plan, then run the install command it prints:', commands: [`omega capability-packs inspect ${where}`, `omega capability-packs plan ${where}`] };
  }
  if (install.mcp?.name) return { text: 'From a built Omega checkout, the MCP server is registered. Check it:', commands: [`omega mcp get ${install.mcp.name}`] };
  return null;
}

/** Plain-language requirements; an unknown key is shown as "key value", never dropped. */
export function describeRequires(requires) {
  const out = [];
  for (const [key, value] of Object.entries(requires ?? {})) {
    if (key === 'node') out.push(`Node ${String(value).replace(/^>=\s*/, '')} or later`);
    else if ((key === 'playwright' || key === 'chromium') && value) out.push('Playwright Chromium');
    else if (key === 'bins') out.push(`${[].concat(value).join(', ')} on your PATH`);
    else out.push(`${key} ${typeof value === 'boolean' ? '' : String(value)}`.trim());
  }
  return out;
}

export const keylessLabel = (keyless) => ({ scripted: 'a scripted model', recorded: 'recorded model replies', echo: 'an echo model', none: 'no model' })[keyless] ?? String(keyless ?? 'no model');

const VENDORS = Object.freeze({ OPENAI_API_KEY: 'OpenAI', ANTHROPIC_API_KEY: 'Anthropic', OMEGA_VERTEX_CREDS: 'Vertex AI', GEMINI_API_KEY: 'Gemini', GOOGLE_API_KEY: 'Google', OPENROUTER_API_KEY: 'OpenRouter' });

/** A key name as the vendor a reader recognises. */
export const keyVendor = (name) => (Object.hasOwn(VENDORS, name) ? VENDORS[name] : name);

/** The link to where a key comes from: "Get an OpenAI key", "Get a Vertex AI key"; a key we do not know, by its name. */
export function keyLinkText(name) {
  if (!Object.hasOwn(VENDORS, name)) return `Where to get ${name}`;
  const vendor = VENDORS[name];
  return `Get ${/^[aeiou]/i.test(vendor) ? 'an' : 'a'} ${vendor} key`;
}
