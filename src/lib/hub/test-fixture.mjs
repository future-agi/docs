/** Test helper: the committed registry fixture, written to a temporary data directory. */
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeData } from '../../../scripts/hub/lib/snapshot.mjs';

export const FIXTURE = fileURLToPath(new URL('../../../scripts/hub/fixtures/registry-export.json', import.meta.url));
export const readFixture = async () => JSON.parse(await readFile(FIXTURE, 'utf8'));

export async function fixtureDataDir(mutate = (snapshot) => snapshot) {
  const dir = path.join(await mkdtemp(path.join(tmpdir(), 'hub-lib-')), 'data');
  await writeData(mutate(await readFixture()), dir);
  return dir;
}

/**
 * The fixture with markup where nobody reviews it: a publisher's display name and bio (profile edits go
 * live without review), plus one entry's title and tagline (the checker blocks markup there; this is depth).
 */
export const HOSTILE = Object.freeze({
  displayName: '</script><script>window.__hubx=1</script>',
  bio: '</SCRIPT><script>window.__hubx=2</script> <!--<script>',
  title: '</script><script>window.__hubx=3</script>',
  tagline: '<!--<script>window.__hubx=4</script>'
});

export function hostileSnapshot(snapshot) {
  const copy = structuredClone(snapshot);
  const sam = copy.publishers.find((publisher) => publisher.handle === 'sam-dev');
  sam.displayName = HOSTILE.displayName;
  sam.bio = HOSTILE.bio;
  const notes = copy.entries.find((entry) => entry.ref === 'sam-dev/notes-tools');
  notes.title = HOSTILE.title;
  notes.tagline = HOSTILE.tagline;
  return copy;
}

/** Every text of the rules replaced by a random token: what the page shows must be exactly those tokens. */
export function randomizeRules(rules, token = () => `r${Math.random().toString(36).slice(2, 12)}`) {
  const copy = structuredClone(rules);
  const t = () => token();
  copy.admission.forEach((step) => { step.title = t(); step.text = t(); });
  copy.content.forEach((rule) => { rule.key = t(); rule.text = t(); });
  copy.checklist.forEach((item) => { item.text = t(); });
  for (const key of Object.keys(copy.counts)) copy.counts[key] = t();
  copy.trending.text = t();
  copy.reviewMeans = copy.reviewMeans.map(t);
  for (const key of ['review', 'securityReport', 'otherReport']) copy.targets[key] = t();
  copy.contacts.security = `${t()}@example.com`;
  copy.contacts.securityNote = t();
  return copy;
}
