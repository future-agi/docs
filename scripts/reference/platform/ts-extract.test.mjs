import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { extractTsPackage } from './ts-extract.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'ts-pkg');
const r = extractTsPackage({ pkgDir: dir, repoRoot: dir, pkgId: 'typescript:fixture-demo', pkgName: '@fixture/demo' });
const by = (n) => r.symbols.find((s) => s.name === n);

test('modules come from the exports map; root is index', () => {
  assert.deepEqual(r.modules.map((m) => m.slug).sort(), ['index', 'testing']);
});
test('a symbol re-exported from the root has one page under the non-root subpath', () => {
  const m = by('mockClient');
  assert.equal(m.module, 'typescript:fixture-demo/testing');
  assert.deepEqual(m.importPaths, ['@fixture/demo/testing', '@fixture/demo']);
});
test('internal symbols are skipped; private members hidden', () => {
  assert.equal(by('hidden'), undefined);
  assert.ok(!by('Client').members.some((x) => x.name === 'secret'));
});
test('functions carry params, returns, throws, examples and doc', () => {
  const f = by('createClient');
  const sig = f.signatures[0];
  assert.equal(sig.parameters[0].name, 'options');
  assert.equal(sig.parameters[0].doc.markdown, 'Client options.');
  assert.equal(sig.parameters[0].properties.length, 2);
  assert.equal(sig.returns.doc.markdown, 'A new client.');
  assert.equal(sig.throws.length, 1);
  assert.match(f.doc.markdown, /Example/);
  assert.equal(sig.returns.type.refs[0].target, 'typescript:fixture-demo/index/Client');
});
test('classes: heritage, constructor, overloads grouped, statics', () => {
  const c = by('Client');
  assert.equal(c.category, 'Client');
  assert.equal(c.typeParameters[0].name, 'T');
  assert.equal(c.extends[0].text, 'Base');
  assert.equal(c.implements[0].refs[0].external.package, 'remote-lib');
  assert.equal(c.members.find((m) => m.name === 'get').signatures.length, 2);
  assert.ok(c.members.find((m) => m.name === 'create').static);
  assert.equal(c.signatures[0].parameters[0].name, 'options');
});
test('arrow-function consts are functions; enums and types', () => {
  assert.equal(by('arrow').kind, 'function');
  assert.equal(by('arrow').signatures[0].async, true);
  assert.equal(by('Level').members[1].default, '1');
  assert.equal(by('Mode').type.text, "'a' | 'b'");
  assert.equal(by('VERSION').kind, 'variable');
});
test('case-insensitive name clashes get a kind suffix', () => {
  assert.deepEqual([by('TextPart').slug, by('textPart').slug].sort(), ['TextPart', 'textPart-variable'].sort());
});
