import test from 'node:test';
import assert from 'node:assert/strict';
import { hubMissingLinks } from './missing.mjs';

test('unbuilt entry help links to search and the configured app without asserting existence', () => {
  assert.deepEqual(hubMissingLinks('/hub/team/entry/', 'https://app.example/hub'), { search: '/hub?q=entry', app: 'https://app.example/hub/team/entry' });
  for (const path of ['/other/team/entry', '/hub/publishers/name', '/hub/submit/name', '/hub/../../name', '/hub/%22/name']) assert.equal(hubMissingLinks(path, 'https://app.example/hub'), null);
  for (const base of [null, '', 'javascript:alert(1)', '//app.example/hub', 'https://user:password@app.example/hub', 'https://app.example/hub?x=1']) assert.equal(hubMissingLinks('/hub/team/entry', base).app, null);
});
