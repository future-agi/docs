/**
 * What a production build of the Hub pages accepts as data (the deploy in .github/workflows/deploy.yml).
 *
 * A production build is one with OMEGA_HUB_PRODUCTION=1 (or `fetch-registry.mjs --production`). It renders
 * only an export read live from a real registry: an https URL on a public host. It never renders the test
 * fixture, a saved snapshot, data read from a registry on this machine or a private network (the local
 * integration demo), or no data at all. Two gates use this module:
 *   - scripts/hub/fetch-registry.mjs fails (exit 1) instead of keeping what is there;
 *   - src/lib/hub/data.ts throws while the build loads the data, so `astro build` fails too.
 * Local builds are not production builds and keep working as before (OMEGA_HUB_FIXTURE=1 for sample data).
 *
 * One state is not refused: no registry configured (OMEGA_HUB_REGISTRY empty) and no data loaded. The Omega Hub
 * registry is then Coming soon, and /hub lists the omega repository's hub/ entries (catalogue.mjs) with a visible
 * label, so the deploy does not stop for want of a registry. A registry that is configured is held to every check
 * here, and so is any data that is loaded.
 */

const ON = /^(1|true|yes|on)$/i;
const flag = (value) => ON.test(String(value ?? '').trim());

/** True when this is a production build: OMEGA_HUB_PRODUCTION is 1, true, yes or on. */
export const productionBuild = (env = process.env) => flag(env?.OMEGA_HUB_PRODUCTION);
/** True when no registry is configured: OMEGA_HUB_REGISTRY is missing or blank. */
export const registryUnset = (env = process.env) => !String(env?.OMEGA_HUB_REGISTRY ?? '').trim();
/** True when a local build asks for the test fixture: OMEGA_HUB_FIXTURE is 1, true, yes or on. */
export const fixtureBuild = (env = process.env) => flag(env?.OMEGA_HUB_FIXTURE);

/** Names and suffixes that never reach a public registry (RFC 2606, RFC 6761, mDNS, cloud-internal). */
const RESERVED_NAMES = ['localhost', 'local', 'internal', 'test', 'invalid', 'example', 'home.arpa', 'example.com', 'example.net', 'example.org'];

function privateIPv4(host) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return null;
  const [a, b] = [Number(match[1]), Number(match[2])];
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
}

function privateIPv6(host) {
  if (!host.startsWith('[')) return null;
  const ip = host.slice(1, -1).toLowerCase();
  if (ip === '::' || ip === '::1') return true;
  if (/^::ffff:/.test(ip)) return true; // an IPv4 address in IPv6 form: refused rather than decoded
  return /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip);
}

/** Why `host` (as URL.hostname gives it) is not a public host, or null when it is. */
export function nonPublicHost(host) {
  const name = String(host ?? '').toLowerCase().replace(/\.$/, '');
  if (!name) return 'no host';
  const v6 = privateIPv6(name);
  if (v6 !== null) return v6 ? `${name} is a loopback or private address` : null;
  const v4 = privateIPv4(name);
  if (v4 !== null) return v4 ? `${name} is a loopback or private address` : null;
  if (!name.includes('.')) return `${name} is not a public host name`;
  const reserved = RESERVED_NAMES.find((suffix) => name === suffix || name.endsWith(`.${suffix}`));
  return reserved ? `${name} is a reserved name (.${reserved}), not a public host` : null;
}

/** Why `value` is not an https URL on a public host, or null when it is. */
export function publicUrlProblem(value) {
  let url;
  try { url = new URL(String(value ?? '')); } catch { return `"${String(value ?? '')}" is not a URL`; }
  if (url.protocol !== 'https:') return `${url.origin} is not https`;
  if (url.username || url.password) return `${url.origin} carries credentials`;
  return nonPublicHost(url.hostname);
}

/**
 * Why an export (or registry.json written from one) cannot be production data, or null when it can:
 * it is the test fixture, or its own registry or app address is not https on a public host. Those two
 * addresses are what the pages link to, so they are held to the same rule as the registry read.
 */
export function exportProblem(doc) {
  if (doc?.fixture === true) return 'it is the test fixture (fixture: true)';
  for (const field of ['registry', 'app']) {
    const problem = publicUrlProblem(doc?.[field]);
    if (problem) return `its ${field} address is not a public https URL: ${problem}`;
  }
  return null;
}

/**
 * Why loaded Hub data (loadRegistry's result) cannot go into a production build, or null when it can:
 * there is none, it is not from a live registry read (`source.kind` is "registry", written by
 * fetch-registry.mjs), the registry it was read from is not public, or the export fails exportProblem.
 */
export function productionDataProblem(loaded) {
  if (!loaded?.connected) return `there is no registry data (${loaded?.reason ?? 'not loaded'})`;
  if (loaded.fixture) return 'the data is the test fixture (fixture: true)';
  const source = loaded.source;
  if (source?.kind !== 'registry') return `the data was not read from a registry (source: ${source?.kind ?? 'unknown'})`;
  const read = publicUrlProblem(source.url);
  if (read) return `the data was read from a registry that is not public: ${read}`;
  return exportProblem(loaded.registry);
}

/** Throws when this is a production build and `loaded` cannot be shown; returns `loaded` otherwise. */
export function assertProductionData(loaded, env = process.env) {
  if (!productionBuild(env)) return loaded;
  // No registry configured and no data: Coming soon plus the repository entries, not a failed build (see the header).
  if (!loaded?.connected && !loaded?.fixture && registryUnset(env)) return loaded;
  const problem = productionDataProblem(loaded);
  if (problem) {
    throw new Error(`hub: OMEGA_HUB_PRODUCTION is set and ${problem}. A production build renders only an export fetched from the `
      + 'Omega Hub registry: run `node scripts/hub/fetch-registry.mjs --production` with OMEGA_HUB_REGISTRY set first.');
  }
  return loaded;
}
