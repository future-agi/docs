/** The commands an entry page shows, for the registry CLI (SPEC §12.2). Everything comes from the entry. */

/** Until Omega is on npm, `omega` is the CLI of a built checkout; the last two lines define it for this shell. */
export const PREREQUISITES = Object.freeze([
  'git clone https://github.com/future-agi/omega.git',
  'cd omega',
  'pnpm install',
  'pnpm build',
  'export OMEGA_HOME="$PWD"',
  'omega() { node "$OMEGA_HOME/packages/cli/dist/index.js" "$@"; }'
]);

/**
 * `hub:publisher/name[@version]`, the CLI's registry reference (§2.3). The version is pinned only when it is
 * x.y.z: this text is copied into a shell, so nothing else ever follows the `@`.
 */
export const hubRef = (ref, version = null) => `hub:${ref}${version && /^\d+\.\d+\.\d+$/.test(String(version)) ? `@${version}` : ''}`;
export const addCommand = (ref, version) => `omega hub add ${hubRef(ref, version)}`;
export const runCommand = (ref) => `omega hub run ${hubRef(ref)}`;
export const installCommand = (ref, version) => `${addCommand(ref, version)} --install`;
export const liveCommand = (ref, model) => `omega hub run ${hubRef(ref)} --live ${model}`;
/** A remix starts from an approved bundle and sets `remix_of` (§6.3). */
export const remixCommand = (ref, version) => `omega hub new my-${ref.split('/')[1]} --from ${hubRef(ref, version)}`;

/** What to run after `add --install`, from the manifest's own install block (plugins install switched off). */
export function installFollowUp(manifest) {
  const install = manifest?.install;
  if (!install || typeof install !== 'object') return null;
  const id = String(manifest.id ?? '');
  if (install.plugin) return { text: 'The plugin installs switched off. Read it, then enable it:', commands: ['omega plugins list', 'omega plugins inspect <plugin id>', 'omega plugins enable <plugin id>'] };
  if (install.skillpack) {
    const where = install.skillpack === '.' ? id : `${id}/${install.skillpack}`;
    return { text: 'The skill pack is inspected and planned, not installed. Read the plan, then run the install command it prints:', commands: [`omega capability-packs inspect ${where}`, `omega capability-packs plan ${where}`] };
  }
  if (install.mcp?.name) return { text: 'The MCP server is registered. Check it:', commands: [`omega mcp get ${install.mcp.name}`] };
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
