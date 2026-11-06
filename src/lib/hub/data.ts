/**
 * The Hub data a build renders: the registry export (`omega-hub-registry/v1`) and the per-entry reads,
 * from OMEGA_HUB_DATA_DIR (default src/data/omega-hub). See registry.mjs for the layout.
 * With no data, `hub.connected` is false: /hub lists the omega repository's hub/ entries (catalogue.mjs) and
 * the registry-only pages say the registry is Coming soon. Data from the test fixture has `hub.fixture` true,
 * and every Hub page says its registry rows are sample data.
 * A production build (OMEGA_HUB_PRODUCTION=1) fails here unless the data is a live read of a public
 * registry (production.mjs): it never ships the fixture or a saved or local snapshot. With no registry
 * configured and no data it builds the Coming-soon state (the repository entries on /hub) instead of failing.
 */
import { assertProductionData } from './production.mjs';
import { dataDirOf, loadRegistry } from './registry.mjs';
import { rulesView } from './rules-view.mjs';

export type Tier = 'official' | 'verified' | 'community';
export interface Disclosure { summary: string; network: string; files: string; shell: string; background: string; credentials: string }
export interface CheckSummary { steps?: Record<string, string>; flags?: Record<string, number>; flagsReviewed?: number; checkerVersion?: string | null; omegaCommit?: string | null; runnerImage?: string | null; runMs?: number | null; network?: string | null }
export interface HubKey { name: string; why: string; get: string; for: string }
export interface HubLatest {
  version: string; digest: string; bundleSha256: string; publishedAt: string; approvedAt: string;
  capabilities: { cli?: boolean; openInStudio?: boolean; deploy?: boolean; consoleTemplate?: boolean };
  checkSummary: CheckSummary; disclosure: Disclosure | null; rulesVersion: number | null; sourceCommit: string | null;
  keys: HubKey[]; models: { keyless?: string; live?: { model: string; keys: string[]; checked?: string | null }[]; maxCalls?: number | null };
}
export interface HubEntry {
  ref: string; publisher: string; name: string; kind: string; title: string; tagline: string;
  cover: { emoji: string; from: string; to: string } | null; tags: string[]; difficulty: string | null; license: string | null;
  tier: Tier; vendors: string[]; noKeyNeeded: boolean; requires: Record<string, unknown>;
  likes: number; installs30d: number; installs7d: number; likes7d: number; opens30d: number; installsDaily30: number[];
  remixOf: string | null; remixCount: number; pick: { week: string; why: string } | null; ranked: boolean; unrankedReason?: string | null;
  firstPublishedAt: string | null; latest: HubLatest; versions: { version: string; publishedAt: string; yanked: string | null }[];
}
export interface HubPublisher {
  handle: string; displayName: string; tier: Tier; verifiedAt: string | null; avatar?: 'png' | 'jpg' | null;
  bio: string; website: string | null; entryCount: number; likes: number; installs30d: number; firstPublishedAt: string | null;
}
export interface HubRegistry {
  schema: 'omega-hub-registry/v1'; generatedAt: string; registry: string; app: string; discord: string;
  publishers: HubPublisher[]; entries: HubEntry[]; picks: { ref: string; week: string; why: string }[];
  tombstones: { ref: string; category: string; at: string | null }[]; redirects: { from: string; to: string }[];
  rules: Record<string, unknown>;
}
export interface HubFile { path: string; bytes: number; sha256?: string; lang: string; content: string | null; truncated: boolean }
export interface HubDetail {
  schema: 'omega-hub-docs-entry/v1'; ref: string; version: string; manifest: Record<string, any>; readme: string;
  files: HubFile[]; cast: string | null;
  versions: { version: string; status: string; publishedAt: string; notes: string | null; yankedReason: string | null; digest: string; rulesVersion: number | null }[];
}

const loaded = assertProductionData(loadRegistry(dataDirOf()));
export const hub = {
  connected: loaded.connected as boolean,
  reason: loaded.reason as string | null,
  fixture: loaded.fixture as boolean,
  registry: loaded.registry as HubRegistry | null,
  detail: loaded.detail as (ref: string) => HubDetail | null,
  avatarFile: loaded.avatarFile as (handle: string, ext: string) => Buffer | null
};
export const rules = rulesView(hub.registry?.rules ?? null);
/** The Discord invite: the export's own value, else the site's (src/lib/discord.ts holds the same invite). */
export { discordUrl } from '../discord';
