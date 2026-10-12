/** Build-time data for /community: the config, the Hub makers, the contributors fetch and the changelog's newest week. */
import { upcomingEvents } from './config.mjs';
import { latestChanges } from './changelog.mjs';
import { catalog, likes, buildTime, communityConfig, discussionsOn } from '../hub/data';
import { makers } from '../hub/makers.mjs';
import { stats } from '../hub/sort.mjs';
import { parseContributors } from './contributors.mjs';

const people = import.meta.glob('../../data/community-contributors.json', { eager: true, import: 'default' }) as Record<string, unknown>;

const changelogFiles = import.meta.glob('../../pages/docs/omega/help/changelog.mdx', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

export const config = communityConfig;
export const on = discussionsOn;
export const repoUrl = `https://github.com/${config.repo}`;

export const events = upcomingEvents(config.events, buildTime);

const grouped = makers(catalog.entries, likes);
export const communityMakers = grouped.community;
const hubStats = stats(catalog.entries);
export const facts = {
  entries: hubStats.entries,
  keyless: hubStats.keyless,
  communityMakers: communityMakers.length,
  commit: catalog.commit.slice(0, 7)
};

/** Contributors: shown only when the repository is public and the fetch produced people. */
export const contributors = on && config.contributorsWall ? parseContributors(Object.values(people)[0]) : null;

export const changes = latestChanges(Object.values(changelogFiles)[0] ?? '');
