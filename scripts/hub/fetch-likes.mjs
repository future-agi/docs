#!/usr/bin/env node
/**
 * Build-time likes for the Hub: counts 👍 on each entry's GitHub Discussion (category "Hub" of
 * future-agi/omega) and writes src/data/hub-likes.json (omega-hub-likes/v1, gitignored).
 *
 * Needs GITHUB_TOKEN (read access to Discussions). Without it, or on any failure, it writes
 * { schema, unavailable: "<reason>" } and exits 0: the site then shows no numbers. It never invents one.
 * A like is a distinct reactor who is not the entry's own author (read from the catalog).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'src', 'data', 'hub-likes.json');
const CATALOG = path.join(ROOT, 'src', 'data', 'omega-hub', 'catalog.json');
const MARKER = /<!-- omega-hub:id=([a-z][a-z0-9-]{2,39}) -->/;
const DAY = 86_400_000;

const REACTIONS = 'reactions(content:THUMBS_UP,first:100,orderBy:{field:CREATED_AT,direction:DESC}){totalCount pageInfo{hasNextPage endCursor} nodes{createdAt user{login}}}';
const CATEGORIES = `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){discussionCategories(first:50){nodes{id name}}}}`;
const QUERY = `query($owner:String!,$name:String!,$after:String,$categoryId:ID!){repository(owner:$owner,name:$name){
  discussions(first:50,after:$after,categoryId:$categoryId){pageInfo{hasNextPage endCursor}nodes{id number url body category{name}
    comments{totalCount}
    ${REACTIONS}}}}}`;
const MORE = `query($id:ID!,$after:String){node(id:$id){... on Discussion{${REACTIONS.replace('first:100,', 'first:100,after:$after,')}}}}`;

/** Pure: discussions (GraphQL nodes) + the author of each entry -> the likes file. */
export function buildLikes({ discussions, authors, now, repo = 'future-agi/omega', category = 'Hub' }) {
  const entries = {};
  for (const node of discussions) {
    if (node.category?.name !== category) continue;
    const id = MARKER.exec(node.body ?? '')?.[1];
    if (!id || !(id in authors)) continue;
    const reactors = new Map();
    for (const reaction of node.reactions?.nodes ?? []) {
      const login = reaction.user?.login;
      if (!login || login.toLowerCase() === String(authors[id]).toLowerCase()) continue;
      const earlier = reactors.get(login);
      if (!earlier || reaction.createdAt > earlier) reactors.set(login, reaction.createdAt);
    }
    const within = (days) => [...reactors.values()].filter((at) => now - Date.parse(at) <= days * DAY).length;
    entries[id] = { discussion: node.number, url: node.url, likes: reactors.size, likes7d: within(7), likes30d: within(30), comments: node.comments?.totalCount ?? 0 };
  }
  return { schema: 'omega-hub-likes/v1', repo, category, fetchedAt: new Date(now).toISOString(), entries };
}

async function graphql({ token, fetchImpl, query, variables }) {
  const response = await fetchImpl('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'omega-hub-likes' },
    body: JSON.stringify({ query, variables })
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  const body = await response.json();
  if (body.errors?.length) throw new Error(body.errors[0].message ?? 'GraphQL error');
  return body.data;
}

/** Every 👍 of one discussion: the first page came with it; the rest are fetched by cursor. */
async function allReactions({ token, fetchImpl, node }) {
  const nodes = [...(node.reactions?.nodes ?? [])];
  let page = node.reactions?.pageInfo;
  for (let i = 0; page?.hasNextPage && i < 200; i += 1) {
    const data = await graphql({ token, fetchImpl, query: MORE, variables: { id: node.id, after: page.endCursor } });
    const more = data?.node?.reactions;
    if (!more) throw new Error('reactions are not readable with this token');
    nodes.push(...more.nodes);
    page = more.pageInfo;
  }
  return { ...node, reactions: { ...node.reactions, nodes } };
}

/** Discussions of the Hub category only (resolved by name), with all their thumbs-up reactions. */
export async function fetchDiscussions({ token, fetchImpl = fetch, owner = 'future-agi', name = 'omega', category = 'Hub' }) {
  const cats = await graphql({ token, fetchImpl, query: CATEGORIES, variables: { owner, name } });
  const found = cats?.repository?.discussionCategories?.nodes?.find((c) => c.name === category);
  if (!found) throw new Error(`the "${category}" Discussions category was not found`);
  const discussions = [];
  let after = null;
  for (let page = 0; page < 40; page += 1) {
    const data = await graphql({ token, fetchImpl, query: QUERY, variables: { owner, name, after, categoryId: found.id } });
    const list = data?.repository?.discussions;
    if (!list) throw new Error('the repository or its discussions are not readable with this token');
    for (const node of list.nodes) discussions.push(await allReactions({ token, fetchImpl, node }));
    if (!list.pageInfo.hasNextPage) return discussions;
    after = list.pageInfo.endCursor;
  }
  throw new Error('too many discussion pages');
}

export async function run({ token = process.env.GITHUB_TOKEN, fetchImpl = fetch, now = Date.now(), catalogPath = CATALOG, out = OUT } = {}) {
  const unavailable = async (reason) => {
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, `${JSON.stringify({ schema: 'omega-hub-likes/v1', unavailable: reason }, null, 2)}\n`);
    console.log(`hub likes: unavailable (${reason}); the site shows no counts`);
    return null;
  };
  if (!token) return unavailable('no GITHUB_TOKEN');
  try {
    const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
    const authors = Object.fromEntries(catalog.entries.map((entry) => [entry.id, entry.author.github]));
    const likes = buildLikes({ discussions: await fetchDiscussions({ token, fetchImpl }), authors, now });
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, `${JSON.stringify(likes, null, 2)}\n`);
    console.log(`hub likes: ${Object.keys(likes.entries).length} entries with a Discussion`);
    return likes;
  } catch (error) {
    return unavailable(String(error.message).replace(/\s+/g, ' ').slice(0, 120));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run();
