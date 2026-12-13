import assert from 'node:assert/strict';
import test from 'node:test';
import { displayedStrings, formulaText, rulesView } from './rules-view.mjs';
import { randomizeRules, readFixture } from './test-fixture.mjs';

test('rules text reaches the page view; a security note replaces the email action', async () => {
  const { rules } = await readFixture();
  const random = randomizeRules(rules);
  const shown = displayedStrings(rulesView(random));
  const expected = [
    ...random.admission.flatMap((s) => [s.title, s.text]), ...random.content.flatMap((r) => [r.key, r.text]), ...random.checklist.map((i) => i.text),
    ...Object.values(random.counts), random.trending.text, ...random.reviewMeans,
    random.targets.review, random.targets.securityReport, random.targets.otherReport, random.contacts.securityNote
  ];
  assert.deepEqual([...shown].sort(), [...expected].sort());
  assert.equal(shown.length, 10 * 2 + 8 * 2 + 10 + 3 + 1 + 2 + 3 + 1);
  const direct = rulesView({ contacts: { security: 'reports@example.org', securityNote: '' } });
  assert.deepEqual(displayedStrings(direct), ['reports@example.org']);
});

test('the real rules version 1: two review paragraphs, the published Trending weights, the contacts', async () => {
  const view = rulesView((await readFixture()).rules);
  assert.equal(view.version, 1);
  assert.equal(view.reviewMeans.length, 2);
  assert.match(view.reviewMeans[1], /^Review is not a code audit/);
  assert.equal(formulaText(view.trending.weights), 'installs in the last 7 days × 1 + likes in the last 7 days × 3');
  assert.equal(view.contacts.discord, 'https://discord.com/invite/n2tCUKBkAw');
  assert.equal(view.checklist.length, 10);
});

test('missing or malformed rules give an empty view, never invented text', () => {
  assert.equal(rulesView(null), null);
  const view = rulesView({ admission: 'nope', contacts: { security: 'not an address', discord: 'javascript:x' } });
  assert.deepEqual(view.admission, []);
  assert.equal(view.contacts.security, '');
  assert.equal(view.contacts.discord, '');
  assert.deepEqual(displayedStrings(view), []);
});

test('backticked names in a rules sentence become code; the words are kept as they are', async () => {
  const { codeSpans } = await import('./rules-view.mjs');
  assert.deepEqual(codeSpans('An entry. `omega hub run` runs with no key.'), [{ code: false, text: 'An entry. ' }, { code: true, text: 'omega hub run' }, { code: false, text: ' runs with no key.' }]);
  assert.deepEqual(codeSpans('one ` stray'), [{ code: false, text: 'one ` stray' }]);
  assert.deepEqual(codeSpans('<b>x</b>'), [{ code: false, text: '<b>x</b>' }]);
});
