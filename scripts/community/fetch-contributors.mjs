#!/usr/bin/env node
/**
 * Build-time contributors for /community: people with a commit in the Omega repository, from GitHub's
 * /contributors endpoint, written to src/data/community-contributors.json (gitignored).
 *
 * Runs only when the repository is public (config `public`, or PUBLIC_HUB_DISCUSSIONS=on) and GITHUB_TOKEN is set.
 * Otherwise, or on any failure, it writes { schema, unavailable } and exits 0: the site then shows no wall.
 * Bots and anonymous authors are dropped. It never invents a person or a count.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeConfig, resolveDiscussionsOn, DEFAULT_CONFIG } from '../../src/lib/community/config.mjs';
import { filterContributors } from '../../src/lib/community/contributors.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'src', 'data', 'community-contributors.json');
const CONFIG = path.join(ROOT, 'src', 'data', 'omega-community.json');

export async function fetchAll({ token, repo, fetchImpl = fetch }) {
  const all = [];
  for (let page = 1; page <= 20; page += 1) {
    const response = await fetchImpl(`https://api.github.com/repos/${repo}/contributors?per_page=100&page=${page}`, {
      headers: { authorization: `bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'omega-community' }
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('unexpected answer');
    all.push(...batch);
    if (batch.length < 100) return all;
  }
  return all;
}

export async function run({ token = process.env.GITHUB_TOKEN, fetchImpl = fetch, now = Date.now(), env = process.env, configPath = CONFIG, out = OUT } = {}) {
  const write = async (body) => {
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, `${JSON.stringify(body, null, 2)}\n`);
  };
  const unavailable = async (reason) => {
    await write({ schema: 'omega-community-contributors/v1', unavailable: reason });
    console.log(`community contributors: unavailable (${reason}); the site shows no wall`);
    return null;
  };
  let raw = DEFAULT_CONFIG;
  try { raw = JSON.parse(await readFile(configPath, 'utf8')); } catch { /* default config */ }
  const config = normalizeConfig(raw);
  if (!resolveDiscussionsOn(config, env.PUBLIC_HUB_DISCUSSIONS)) return unavailable('repository not public yet');
  if (!config.contributorsWall) return unavailable('wall turned off');
  if (!token) return unavailable('no GITHUB_TOKEN');
  try {
    const people = filterContributors(await fetchAll({ token, repo: config.repo, fetchImpl }));
    const body = { schema: 'omega-community-contributors/v1', repo: config.repo, fetchedAt: new Date(now).toISOString(), people };
    await write(body);
    console.log(`community contributors: ${people.length} people`);
    return body;
  } catch (error) {
    return unavailable(String(error.message).replace(/\s+/g, ' ').slice(0, 120));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run();
