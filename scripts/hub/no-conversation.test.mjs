/**
 * The Hub has no conversation surface (SPEC §2.2, §14.4 acceptance 4): no thread links, no likes from a
 * code host, no third-party avatars, no chat widget, no remix through a code host. This scans every file
 * the hub-docs lane owns. The banned words are assembled from parts so this file does not match itself.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OWNED = ['src/pages/hub', 'src/lib/hub', 'src/components/hub', 'src/layouts/HubLayout.astro', 'scripts/hub', 'src/styles/hub.css'];
const BANNED = new RegExp([
  ['discus', 'sion'], ['hub-', 'likes'], ['fetch-', 'likes'], ['avatars', '\\.', 'githubusercontent'], ['AiChat', 'Widget'], ['q', '-a'], ['Remix from ', 'GitHub']
].map((parts) => parts.join('')).join('|'), 'i');
/** What the integration crawl (SPEC §16 step 9) refuses in page text, other than "Discuss on Discord". */
const CONVERSATION = new RegExp(['com' + 'ment', 're' + 'ply', 'ques' + 'tion'].join('|'), 'i');

function files(at) {
  const full = path.join(ROOT, at);
  if (statSync(full).isFile()) return [full];
  return readdirSync(full, { withFileTypes: true }).flatMap((item) => files(path.join(at, item.name)));
}

test('no owned Hub file mentions a conversation surface, code-host likes or third-party avatars', () => {
  const hits = OWNED.flatMap(files).flatMap((file) => readFileSync(file, 'utf8').split('\n')
    .map((line, i) => (BANNED.test(line) ? `${path.relative(ROOT, file)}:${i + 1}: ${line.trim()}` : null)).filter(Boolean));
  assert.deepEqual(hits, []);
});

test('Hub page copy never invites a thread: no comment, reply or question wording in the pages and components', () => {
  const copy = ['src/pages/hub', 'src/components/hub', 'src/layouts/HubLayout.astro'].flatMap(files);
  const hits = copy.flatMap((file) => readFileSync(file, 'utf8').split('\n')
    .map((line, i) => (CONVERSATION.test(line) ? `${path.relative(ROOT, file)}:${i + 1}: ${line.trim()}` : null)).filter(Boolean));
  assert.deepEqual(hits, []);
});
