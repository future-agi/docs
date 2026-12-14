import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const source = readFileSync(new URL('src/lib/redirects.ts', root), 'utf8');

// Site CTAs (launch manifest) once linked these hand-typed paths (OME-1759).
const CTA_ALIASES = {
  '/docs/omega/getting-started/quickstart': '/docs/omega/get-started/quickstart',
  '/docs/omega/getting-started': '/docs/omega/get-started',
  '/docs/omega/studio': '/docs/omega/components/studio',
};

function pageExists(route) {
  const base = 'src/pages' + route;
  return ['.mdx', '.md', '.astro', '/index.mdx', '/index.md', '/index.astro'].some((ext) =>
    existsSync(new URL(base + ext, root))
  );
}

test('legacy Omega CTA paths redirect to real pages', () => {
  for (const [from, to] of Object.entries(CTA_ALIASES)) {
    const escaped = from.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const m = source.match(new RegExp(`'${escaped}':\\s*'([^']+)'`));
    assert.ok(m, `missing redirect for ${from}`);
    assert.equal(m[1], to, `${from} should redirect to ${to}`);
    assert.ok(pageExists(to), `redirect target ${to} has no page`);
    assert.ok(!pageExists(from), `${from} is a real page; the redirect would be shadowed`);
  }
});
