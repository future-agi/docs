import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PAGE = path.join(ROOT, 'src/pages/docs/omega/memory/foundational-multimodal-memory.mdx');

test('foundational-multimodal-memory Section 5 snippets match published @future-agi/omega-memory@1.0.1 types', () => {
  const text = readFileSync(PAGE, 'utf8');
  assert.doesNotMatch(text, /live 30-second demo video/i, 'must not claim an unshipped demo video');

  const blocks = [...text.matchAll(/^```ts\n([\s\S]*?)^```/gm)].map((m) => m[1]);
  assert.ok(blocks.length >= 3, `expected at least 3 TypeScript code examples, got ${blocks.length}`);

  const multimodalBlock = blocks.find((b) => b.includes('encodeDocument'));
  assert.ok(multimodalBlock, 'expected multimodal encodeDocument snippet');
  const encodeCall = multimodalBlock.match(/encodeDocument\(\{[\s\S]*?\}\)/)?.[0] ?? '';
  assert.match(encodeCall, /mediaType:\s*"image\/png"/, 'encodeDocument must pass mediaType instead of modality');
  assert.doesNotMatch(encodeCall, /\bmodality\s*:/, 'encodeDocument must not pass non-existent modality property');

  const dreamBlock = blocks.find((b) => b.includes('runDreamCycle'));
  assert.ok(dreamBlock, 'expected runDreamCycle snippet');
  assert.match(dreamBlock, /scope:\s*"workspace"/, 'runDreamCycle must pass scope instead of tenant');
  assert.doesNotMatch(dreamBlock, /\btenant\s*:/, 'runDreamCycle must not pass non-existent tenant property');
});

test('the former page addresses redirect to the memory guide, and the navigation links it directly', () => {
  const guide = '/docs/omega/memory/foundational-multimodal-memory';
  const redirects = readFileSync(path.join(ROOT, 'src/lib/redirects.ts'), 'utf8');
  for (const section of ['guides', 'memory']) {
    const former = `/docs/omega/${section}/foundational-multimodal-and-living-memory`;
    assert.ok(redirects.includes(`'${former}': '${guide}'`), `${former} must redirect to ${guide}`);
  }
  const navigation = readFileSync(path.join(ROOT, 'src/lib/omega-navigation.ts'), 'utf8');
  assert.ok(navigation.includes(`"href": "${guide}"`), 'the navigation must link the memory guide');
  assert.doesNotMatch(navigation, /living[ -]memory/i);
});
