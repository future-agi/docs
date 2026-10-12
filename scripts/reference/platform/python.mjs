// Runs the griffe-based extractor for one Python distribution and returns a
// reference-model fragment. The interpreter is never allowed to import the
// SDK (griffe reads source only) and runs isolated (-I).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pypiSlug } from '../lib/model.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, 'py', 'extract_py.py');

/** name/version/description from a pyproject.toml ([project] or [tool.poetry]). */
export function pyprojectMeta(dir) {
  const t = readFileSync(join(dir, 'pyproject.toml'), 'utf8');
  const pick = (k) => t.match(new RegExp(`^${k}\\s*=\\s*"([^"]*)"`, 'm'))?.[1];
  return { name: pick('name'), version: pick('version'), description: pick('description') };
}

export function extractPython({ python, root, pyprojectDir, cfg }) {
  const slug = pypiSlug(cfg.name ?? cfg.slug);
  const dir = mkdtempSync(join(tmpdir(), 'ref-py-'));
  try {
    const conf = {
      root, top: cfg.top ?? 'fi', include: cfg.include, strip: cfg.strip ?? 1, pkgId: `python:${slug}`, sourcePrefix: cfg.sourcePrefix ?? '',
      exclude: cfg.exclude ?? ['tests', 'test', 'generated', 'examples', 'e2e_tests'], pyproject: join(pyprojectDir, 'pyproject.toml'),
    };
    writeFileSync(join(dir, 'cfg.json'), JSON.stringify(conf));
    const r = spawnSync(python, ['-I', SCRIPT, join(dir, 'cfg.json'), join(dir, 'out.json')], { encoding: 'utf8', maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`python extractor failed for ${slug}: ${(r.stderr || '').split('\n').filter((l) => !/^\S+\.py:\d+:/.test(l)).slice(-8).join('\n')}`);
    return JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
