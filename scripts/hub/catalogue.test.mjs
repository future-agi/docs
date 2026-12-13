import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { LEGACY_IDS } from '../../src/lib/hub/legacy.mjs';
import { DEFAULT_OUT, SCHEMA, buildCatalogue, main, parseArgs, rowOf, serialize } from './catalogue.mjs';

const SHA = 'fc908fb39358a71a06c07a17a4bb6574b19079e4';
const manifest = (id, patch = {}) => ({ schema: 'omega-hub/v1', id, kind: 'agent', title: `Title of ${id}`, tagline: `What ${id} does.`, tags: ['starter'], cover: { emoji: '👋', from: 'blue', to: 'indigo' }, ...patch });

function omegaTree(entries, extra = (hub) => hub) {
  const dir = mkdtempSync(path.join(tmpdir(), 'hub-catalogue-'));
  const hub = path.join(dir, 'hub');
  mkdirSync(hub);
  for (const [id, body] of Object.entries(entries)) {
    mkdirSync(path.join(hub, id));
    if (body !== undefined) writeFileSync(path.join(hub, id, 'omega.hub.json'), typeof body === 'string' ? body : JSON.stringify(body));
  }
  extra(hub);
  return dir;
}

test('a row holds the manifest words and entry path without a pinned source URL', () => {
  const row = rowOf('first-agent', manifest('first-agent', { keys: [{ name: 'OPENAI_API_KEY' }], models: { live: [] } }));
  assert.deepEqual(row, {
    id: 'first-agent', kind: 'agent', title: 'Title of first-agent', tagline: 'What first-agent does.', tags: ['starter'],
    cover: { emoji: '👋', from: 'blue', to: 'indigo' }, source: 'hub/first-agent'
  });
  assert.equal(rowOf('x-y', manifest('x-y', { cover: { emoji: '★', from: 'teal' } })).cover.from, 'gray');
  assert.equal(rowOf('x-y', manifest('x-y', { cover: undefined, tags: undefined })).cover, null);
  assert.deepEqual(rowOf('x-y', manifest('x-y', { tags: undefined })).tags, []);
});

test('a manifest that cannot give a one-line row fails with its folder name', () => {
  assert.throws(() => rowOf('first-agent', manifest('other')), /hub\/first-agent\/omega\.hub\.json: id is "other"/);
  assert.throws(() => rowOf('a-b', manifest('a-b', { tagline: '' })), /tagline is not a one-line string/);
  assert.throws(() => rowOf('a-b', manifest('a-b', { tagline: 'two\nlines' })), /tagline is not a one-line string/);
  assert.throws(() => rowOf('a-b', manifest('a-b', { title: 3 })), /title is not a one-line string/);
  assert.throws(() => rowOf('a-b', manifest('a-b', { tags: 'starter' })), /tags is not a list/);
  assert.throws(() => rowOf('a-b', []), /not a JSON object/);
});

test('the catalogue lists every entry folder sorted by id, skips _ and . folders and files, and fails on a folder it cannot read', () => {
  const dir = omegaTree({ 'web-chat': manifest('web-chat'), 'first-agent': manifest('first-agent'), _template: undefined, '.cache': undefined },
    (hub) => writeFileSync(path.join(hub, 'README.md'), '# hub\n'));
  try {
    const catalogue = buildCatalogue(dir, SHA);
    assert.equal(catalogue.schema, SCHEMA);
    assert.equal(catalogue.commit, SHA);
    assert.equal(catalogue.path, 'hub');
    assert.ok(!Object.hasOwn(catalogue, 'url'));
    assert.ok(catalogue.entries.every((entry) => !Object.hasOwn(entry, 'url')));
    assert.deepEqual(catalogue.entries.map((e) => e.id), ['first-agent', 'web-chat']);
    assert.equal(serialize(catalogue), serialize(buildCatalogue(dir, SHA)), 'the output is deterministic');
  } finally { rmSync(dir, { recursive: true, force: true }); }
  for (const [entries, why] of [
    [{ 'no-manifest': undefined }, /hub\/no-manifest: no omega\.hub\.json/],
    [{ 'bad-json': '{' }, /hub\/bad-json\/omega\.hub\.json: not JSON/],
    [{ Upper: manifest('Upper') }, /hub\/Upper: not an entry id/],
    [{}, /no entries in/]
  ]) {
    const broken = omegaTree(entries);
    try { assert.throws(() => buildCatalogue(broken, SHA), why); } finally { rmSync(broken, { recursive: true, force: true }); }
  }
  assert.throws(() => buildCatalogue(tmpdir(), 'fc908fb3'), /full 40-character commit id/);
});

test('--check passes on an identical file and fails on a missing or different one; usage errors exit 2', async () => {
  const dir = omegaTree({ 'first-agent': manifest('first-agent') });
  const out = path.join(dir, 'catalogue.json');
  const lines = [];
  const io = { log: (line) => lines.push(line), error: (line) => lines.push(line) };
  try {
    assert.equal(await main(['--omega', dir, '--commit', SHA, '--out', out, '--check'], io), 1);
    assert.equal(await main(['--omega', dir, '--commit', SHA, '--out', out], io), 0);
    assert.equal(await main(['--omega', dir, '--commit', SHA, '--out', out, '--check'], io), 0);
    writeFileSync(out, readFileSync(out, 'utf8').replace('What first-agent does.', 'Something else.'));
    assert.equal(await main(['--omega', dir, '--commit', SHA, '--out', out, '--check'], io), 1);
    assert.equal(await main(['--omega', dir], io), 2);
    assert.equal(await main(['--omega', dir, '--commit', SHA, '--bogus'], io), 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.throws(() => parseArgs(['--omega']), /--omega needs a value/);
});

test('the checked-in catalogue: 27 entries with manifest words and paths; the commit is provenance, not a URL', () => {
  const catalogue = JSON.parse(readFileSync(DEFAULT_OUT, 'utf8'));
  assert.equal(catalogue.schema, SCHEMA);
  assert.match(catalogue.commit, /^[0-9a-f]{40}$/);
  assert.equal(catalogue.path, 'hub');
  assert.ok(!Object.hasOwn(catalogue, 'url'));
  assert.deepEqual(catalogue.entries.map((e) => e.id).sort(), [...LEGACY_IDS].sort());
  for (const entry of catalogue.entries) {
    assert.ok(!Object.hasOwn(entry, 'url'), entry.id);
    assert.equal(entry.source, `hub/${entry.id}`);
    for (const field of ['kind', 'title', 'tagline']) assert.ok(typeof entry[field] === 'string' && entry[field].trim() && !entry[field].includes('\n'), `${entry.id}.${field}`);
  }
  const dir = omegaTree(Object.fromEntries(catalogue.entries.map((entry) => [entry.id, entry])));
  try {
    assert.equal(readFileSync(DEFAULT_OUT, 'utf8'), serialize(buildCatalogue(dir, catalogue.commit)), 'the file is exactly what the generator writes');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
