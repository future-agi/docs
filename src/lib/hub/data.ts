/** Loads the synced Hub data (src/data/omega-hub) and the optional build-time likes. */
import { hasLikes } from './likes.mjs';
import { copy } from '../community/copy.mjs';
import { DEFAULT_CONFIG, normalizeConfig, resolveDiscussionsOn } from '../community/config.mjs';

export interface HubEntry {
  id: string; title: string; tagline: string; kind: string;
  cover: { emoji: string; from: string; to: string };
  author: { github: string; name?: string; kind: 'maintainer' | 'community' };
  tags: string[]; difficulty: string; license: string; added: string;
  remix_of: string | null; remixes: string[];
  models: { keyless: string; live: { model: string; keys: string[]; checked: unknown }[]; maxCalls: number | null };
  keys: { name: string; why: string; get: string; for: string; secret: boolean }[];
  requires: Record<string, unknown>; run: { keyless: string[]; live: string[] };
  test: string; install: unknown; featured: { week: string; why: string } | null;
  path: string; filesRoot: string; digest: string;
  files: { path: string; bytes: number; lines: number; lang: string }[];
  cast: { path: string; lines: number; caption: string } | null;
}
export interface HubCatalog { schema: string; repo: string; commit: string; entries: HubEntry[] }
export interface HubBundle {
  schema: string; manifest: Record<string, unknown>; readme: string; cast: string | null; codeUrl: string;
  files: { path: string; lang: string; bytes: number; lines: number; content: string | null; truncated: boolean }[];
}

const catalogs = import.meta.glob('../../data/omega-hub/catalog.json', { eager: true, import: 'default' }) as Record<string, HubCatalog>;
const bundles = import.meta.glob('../../data/omega-hub/entries/*.json', { eager: true, import: 'default' }) as Record<string, HubBundle>;
const likeFiles = import.meta.glob('../../data/hub-likes.json', { eager: true, import: 'default' }) as Record<string, any>;

export const catalog: HubCatalog = Object.values(catalogs)[0] ?? { schema: 'omega-hub-catalog/v1', repo: 'future-agi/omega', commit: '', entries: [] };
const communityFiles = import.meta.glob('../../data/omega-community.json', { eager: true, import: 'default' }) as Record<string, unknown>;
/** The community config (omega-community/v1): the synced .github/community.json, else the built-in default. */
export const communityConfig = normalizeConfig(Object.values(communityFiles)[0] ?? DEFAULT_CONFIG);
/**
 * While future-agi/omega is private every GitHub link and every 👍 count would be a 404 or an invented number.
 * The config's `public` flag turns on the GitHub links and the likes; PUBLIC_HUB_DISCUSSIONS=on|off overrides it per deploy.
 */
export const discussionsOn = resolveDiscussionsOn(communityConfig, import.meta.env.PUBLIC_HUB_DISCUSSIONS);
export const likes = (() => {
  const file = Object.values(likeFiles)[0];
  return discussionsOn && hasLikes(file) ? file : null;
})();
export const LIKES_CLOSED = copy(discussionsOn).hubSortHelp;
export const bundleOf = (id: string): HubBundle => {
  const found = Object.entries(bundles).find(([key]) => key.endsWith(`/entries/${id}.json`));
  if (!found) throw new Error(`no bundle for hub entry ${id}`);
  return found[1];
};
export const commit7 = catalog.commit.slice(0, 7);
// The build date drives only "New this week"; it is the build's, never the entry's.
export const buildTime = Date.now();
