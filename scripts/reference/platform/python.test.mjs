import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { extractPython, pyprojectMeta } from './python.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'py-pkg');
const python = process.env.REFERENCE_PYTHON || join(process.cwd(), '.cache/reference-venv/bin/python');
const skip = existsSync(python) ? false : 'no griffe interpreter (set REFERENCE_PYTHON)';

test('pyproject metadata', () => assert.equal(pyprojectMeta(dir).version, '0.3.0'));
test('re-exports from private modules become public symbols with the right kinds', { skip }, () => {
  const r = extractPython({ python, root: dir, pyprojectDir: dir, cfg: { name: 'Demo_Pkg', include: ['demo'], top: 'demo', pkgId: 'python:demo-pkg' } });
  const by = (n) => r.symbols.find((s) => s.name === n);
  assert.deepEqual(r.symbols.map((s) => s.name).sort(), ['LIMIT', 'Thing', 'helper']);
  assert.equal(by('Thing').kind, 'exception');
  assert.deepEqual(by('Thing').importPaths, ['from demo import Thing']);
  assert.equal(by('Thing').module, 'python:demo-pkg/index');
  const run = by('Thing').members.find((m) => m.name === 'run');
  assert.equal(run.signatures[0].async, true);
  assert.equal(run.signatures[0].parameters[0].doc.markdown, 'How many.');
  assert.equal(run.signatures[0].throws.length, 1);
  assert.equal(by('Thing').signatures[0].parameters.find((p) => p.name === 'strict').keywordOnly, true);
  assert.equal(by('helper').kind, 'module-function');
});
