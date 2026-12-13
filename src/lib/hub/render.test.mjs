import assert from 'node:assert/strict';
import test from 'node:test';
import { bundleLink, renderMarkdown, safeUrl } from './render.mjs';

test('README file links resolve against the version bundle, preserving safe query and fragment', async () => {
  const fileBase = 'https://registry.example/v1/entries/team/tool/versions/1.0.0/files';
  const html = await renderMarkdown('[source](./main.mjs) [license](LICENSE) [space](<docs/a b.md?raw=1#section>) [anchor](#section) [external](//example.org/page)', { fileBase });
  assert.ok(html.includes(`href="${fileBase}/main.mjs"`));
  assert.ok(html.includes(`href="${fileBase}/LICENSE"`));
  assert.ok(html.includes(`href="${fileBase}/docs/a%20b.md?raw=1#section"`));
  assert.ok(html.includes('href="#section"'));
  assert.ok(html.includes('href="//example.org/page" rel="nofollow noopener noreferrer"'));
  for (const unsafe of ['../secret', './%2e%2e/secret', '/root', 'dir/%2Froot', 'dir/%5cfile', 'x/%00y', 'x\\\\y', 'file:secret']) assert.equal(bundleLink(unsafe, fileBase), null, unsafe);
  assert.equal(bundleLink('./main.mjs', null), null);
  const dropped = await renderMarkdown('[up](../secret) [file](main.mjs)');
  assert.doesNotMatch(dropped, /href=/);
  assert.match(dropped, />up<|>file</);
});

test('a remote README image becomes a link, never an <img>', async () => {
  const html = await renderMarkdown('![A chart](https://example.com/chart.png)\n\n![tracker](http://t.example/p.gif)');
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /<a href="https:\/\/example\.com\/chart\.png" rel="nofollow noopener noreferrer" class="hub-img-link">Image: A chart<\/a>/);
  assert.match(html, /href="http:\/\/t\.example\/p\.gif"/);
});

test('an image in the bundle links to the registry copy; an image inside a link is its alt text', async () => {
  const base = 'https://api.example/omega-hub/v1/entries/a/bb/versions/1.0.0/files';
  const html = await renderMarkdown('![shot](./docs/shot-one.png) [![badge](https://img.example/b.svg)](https://x.example) ![up](../secret.png)', { fileBase: base });
  assert.doesNotMatch(html, /<img/);
  assert.match(html, new RegExp(`href="${base}/docs/shot-one\\.png"`));
  assert.match(html, /<a href="https:\/\/x\.example" rel="nofollow noopener noreferrer">\[badge\]<\/a>/);
  assert.doesNotMatch(html, /secret\.png/);
});

test('README rendering: raw HTML dropped, unsafe URLs removed, entities decoded once', async () => {
  const html = await renderMarkdown('<script>alert(1)</script>\n\n[a](javascript:alert(1)) [b](https://x.y) ![i](data:image/png;base64,AA)\n\n```bash\necho "<handle>" && x\n```\n');
  assert.doesNotMatch(html, /<script|javascript:|data:image/);
  assert.match(html, /href="https:\/\/x\.y"/);
  assert.doesNotMatch(html, /&amp;#x3C;|&#x26;#x3C;/);
  assert.equal(safeUrl(' JaVa\nscript:alert(1)'), false);
  assert.equal(safeUrl('/hub/x'), true);
});
