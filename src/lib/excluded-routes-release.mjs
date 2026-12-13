import path from 'node:path';
import { isIP } from 'node:net';
import { producerBinding } from './excluded-routes-source.mjs';

const SITE = 'https://docs.futureagi.com';
const KINDS = ['pages', 'subtrees'];
const PRODUCTS = ['omega', 'omega-agents', 'memory', 'shared', 'withdrawn'];
const SHA256 = /^[0-9a-f]{64}$/;
// Site evidence vocabulary, checked after decoding (plus the original hold terms).
const PLACEHOLDER = /todo|tbd|placeholder|\b(?:FIXME|changeme|replace_me|your_[a-z_]+)\b|<[^<>]*>|\b(?:0\.0\.0|x\.y\.z)\b/i;
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const under = (route, prefix) => route === prefix || route.startsWith(prefix + '/');

/** Preserve candidate A's exact aliases, origin handling and malformed-URL behavior. */
export function routeMatcher(routes) {
  const pages = new Set(routes.pages);
  return (href, base = '/') => {
    if (!href || !(pages.size || routes.subtrees.length)) return false;
    try {
      const url = new URL(href, new URL(base, SITE));
      if (url.origin !== SITE) return false;
      const route = decodeURIComponent(url.pathname).replace(/\/+$/, '').replace(/\.(?:html|md)$/, '').replace(/\/index$/, '') || '/';
      return pages.has(route) || routes.subtrees.some((prefix) => under(route, prefix));
    } catch { return false; }
  };
}

function validatePartition(hold, release) {
  if (!object(release) || release.schemaVersion !== 1 || !object(release.groups) || typeof release.rule !== 'string' || !release.rule.trim()) {
    throw new Error('invalid release partition schema or membership rule');
  }
  for (const name of PRODUCTS.slice(0, 3)) {
    if (!object(release.groups[name])) throw new Error(`missing release partition group: ${name}`);
  }
  const expected = new Map(), assigned = new Map();
  for (const kind of KINDS) {
    if (!Array.isArray(hold[kind])) throw new Error(`invalid hold partition: ${kind}`);
    for (const route of hold[kind]) {
      if (typeof route !== 'string' || !/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(route)) throw new Error(`invalid partition route: ${route}`);
      if (expected.has(route)) throw new Error(`duplicate hold partition route: ${route}`);
      expected.set(route, kind);
    }
  }
  for (const [name, group] of Object.entries(release.groups)) {
    if (!PRODUCTS.includes(name) || !object(group)) throw new Error(`unknown partition group: ${name}`);
    // Withdrawal is not a publication hold: no receipt can reopen it. A future
    // owner decision must explicitly change the policy, not populate a receipt.
    if (name === 'withdrawn' && group.receipt !== null) {
      throw new Error('withdrawn receipt must always be null: owner ruling 2026-10-31 removes Omega Python completely; reconsider after one month');
    }
    if (!Object.hasOwn(group, 'receipt')) throw new Error(`missing receipt in partition group: ${name}`);
    for (const kind of KINDS) {
      if (!Array.isArray(group[kind])) throw new Error(`missing partition list: ${name}.${kind}`);
      for (const route of group[kind]) {
        if (expected.get(route) !== kind) throw new Error(`unknown partition ${kind} route: ${route}`);
        if (assigned.has(route)) throw new Error(`duplicate partition route: ${route}`);
        assigned.set(route, name);
      }
    }
  }
  for (const route of expected.keys()) {
    if (!assigned.has(route)) throw new Error(`missing partition route: ${route}`);
    for (const prefix of hold.subtrees) {
      if (under(route, prefix) && assigned.get(route) !== assigned.get(prefix)) {
        throw new Error(`overlapping release partition groups: ${prefix} and ${route}`);
      }
    }
  }
}

/** A locator identifies owner-gated evidence; formatting is not proof of approval.
 * Only an accepted owner-gated receipt may be committed by the publication gate.
 * The build performs no network fetch and never invents or auto-populates a receipt.
 */
export function validateReceipt(receipt) {
  if (!object(receipt) || typeof receipt.locator !== 'string') throw new Error('invalid publication receipt locator');
  const locator = receipt.locator;
  // Do not trim: whitespace, credentials, backslashes and protocol-relative URLs
  // must not be normalized into evidence which the owner never accepted.
  if (/[\s\\]/.test(locator) || !/^(?:https:\/\/[^/#?]+(?:[/?][^#]*)?|\/(?!\/)[^#]*)#sha256=[0-9a-f]{64}$/.test(locator)) {
    throw new Error('invalid publication receipt locator or sha256');
  }
  let url, decoded;
  try { url = new URL(locator, SITE); decoded = decodeURIComponent(locator); }
  catch { throw new Error('invalid publication receipt locator encoding'); }
  const host = url.hostname.replace(/\.$/, '');
  // URL normalizes away :443 and empty ports. Inspect the original authority too;
  // a colon also rejects bracketed IP literals before they could be accepted.
  const authority = /^https:\/\/([^/?#]*)/.exec(locator)?.[1] || '';
  if (url.protocol !== 'https:' || url.username || url.password || url.port || authority.includes(':') ||
      isIP(host) || PLACEHOLDER.test(decoded) ||
      /(?:^|\.)(?:example\.(?:com|org|net)|example|invalid|test|local|localhost)$/i.test(host) ||
      /(?:^|[./_-])example(?:[./_#-]|$)/i.test(decoded) ||
      !/^#sha256=[0-9a-f]{64}$/.test(url.hash)) {
    throw new Error('invalid publication receipt locator (placeholder or example evidence)');
  }
  if (!object(receipt.producer) || !/^[0-9a-f]{40}$/.test(receipt.producer.commit)) throw new Error('invalid receipt producer commit');
  if (!SHA256.test(receipt.producer.sha256)) throw new Error('invalid receipt producer sha256');
}

/** One validated decision for links, model/search/llms, pruning and sitemap.
 * Null is the ONLY unreleased state. Every other invalid value throws, even if
 * another group could be released. No stale receipt silently holds or serves.
 */
export function resolveExclusions(hold, release, sourceRoot = process.cwd()) {
  validatePartition(hold, release);
  const released = new Set();
  const active = Object.entries(release.groups).filter(([, group]) => group.receipt !== null);
  // Freeze receipt/group snapshots so later caller mutation cannot change the
  // decision after validation. Re-read source bytes at the build boundaries.
  const groups = active.map(([name, group]) => [name, JSON.parse(JSON.stringify(group))]);
  const validate = () => {
    if (groups.length && process.env.REFERENCE_DATA_DIR &&
        path.resolve(sourceRoot, process.env.REFERENCE_DATA_DIR) !== path.resolve(sourceRoot, 'src/data/reference')) {
      throw new Error('release binding requires the committed reference source directory');
    }
    for (const [name, group] of groups) {
      validateReceipt(group.receipt);
      const actual = producerBinding(group, sourceRoot);
      if (actual.commit !== group.receipt.producer.commit) throw new Error(`receipt producer commit mismatch: ${name}`);
      if (actual.sha256 !== group.receipt.producer.sha256) throw new Error(`receipt producer digest mismatch: ${name}`);
    }
  };
  validate();
  for (const [, group] of groups) for (const kind of KINDS) for (const route of group[kind]) released.add(route);
  const excludedRoutes = Object.freeze({ ...hold,
    pages: Object.freeze(hold.pages.filter((route) => !released.has(route))),
    subtrees: Object.freeze(hold.subtrees.filter((route) => !released.has(route))),
  });
  return Object.freeze({ excludedRoutes, hasExcludedRoutes: excludedRoutes.pages.length + excludedRoutes.subtrees.length > 0,
    isExcludedRoute: routeMatcher(excludedRoutes), validate });
}
