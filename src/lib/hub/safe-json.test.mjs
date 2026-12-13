import assert from 'node:assert/strict';
import test from 'node:test';
import { metaText } from './safe-json.mjs';

/** What BaseLayout does with a title and description: JSON.stringify into a <script type="application/ld+json">. */
const ldJson = (headline, description) => `<script type="application/ld+json">${JSON.stringify({ headline, description })}</script>`;
const scriptBodies = (html) => [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => match[1]);

test('a page title or description can never end the JSON-LD script element', () => {
  for (const payload of [
    '</script><script>alert(document.domain)</script>',
    '</SCRIPT><script>window.__x=1</script>',
    '<!--<script>window.__x=1</script>-->',
    '</scr\u0000ipt>',
    'a<b>c'
  ]) {
    const safe = metaText(payload);
    assert.doesNotMatch(safe, /[<>]/, payload);
    const html = ldJson(metaText(`${payload} (sam-dev) | Omega Hub`), metaText(payload));
    const bodies = scriptBodies(html);
    assert.equal(bodies.length, 1, `one script element, not two: ${payload}`);
    assert.deepEqual(Object.keys(JSON.parse(bodies[0])), ['headline', 'description']);
  }
});

test('the text still reads the same: look-alike quotes, one space between words', () => {
  assert.equal(metaText('</script>'), '\u2039/script\u203a');
  assert.equal(metaText('  Acme \n Labs\t'), 'Acme Labs');
  assert.equal(metaText('Answers from a CSV | acme-labs/csv-answers | Omega Hub'), 'Answers from a CSV | acme-labs/csv-answers | Omega Hub');
});

test('an unset description stays unset, so the layout default applies', () => {
  assert.equal(metaText(undefined), undefined);
  assert.equal(metaText(null), undefined);
  assert.equal(metaText(''), '');
});
