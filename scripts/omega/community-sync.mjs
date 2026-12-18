#!/usr/bin/env node
/**
 * Copies .github/community.json of an Omega checkout to src/data/omega-community.json (gitignored, optional).
 *
 *   npm run sync:community -- --omega <omega checkout>
 *   npm run sync:community -- --omega <omega checkout> --check     exit 1 if the copy is stale
 *
 * Without the file in the checkout it removes nothing and the site uses the built-in default
 * (src/lib/community/config.mjs). Invalid pieces are reported here and dropped at build.
 */
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeConfig } from '../../src/lib/community/config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEST = path.join(ROOT, 'src', 'data', 'omega-community.json');

export function dropped(raw, config) {
  const out = [];
  for (const key of ['events', 'programs', 'social']) if ((raw[key]?.length ?? 0) !== config[key].length) out.push(`${key}: ${raw[key].length - config[key].length} invalid item(s) dropped`);
  for (const key of ['chat', 'roadmap', 'officeHours', 'newsletter']) if (raw[key] && !config[key]) out.push(`${key}: invalid, section hidden`);
  return out;
}

async function main() {
  const argv = process.argv.slice(2);
  const at = argv.indexOf('--omega');
  const omega = at >= 0 ? argv[at + 1] : process.env.OMEGA_REPO;
  if (!omega) throw new Error('pass --omega <omega checkout> (or set OMEGA_REPO)');
  const source = path.join(omega, '.github', 'community.json');
  let text;
  try { text = await readFile(source, 'utf8'); } catch { console.log('community: no .github/community.json in that checkout; the site uses its default'); return; }
  const raw = JSON.parse(text);
  for (const line of dropped(raw, normalizeConfig(raw))) console.log(`community: ${line}`);
  if (argv.includes('--check')) {
    const current = await readFile(DEST, 'utf8').catch(() => null);
    if (current !== text) { console.error('community: src/data/omega-community.json is stale'); process.exit(1); }
    return;
  }
  await mkdir(path.dirname(DEST), { recursive: true });
  await copyFile(source, DEST);
  console.log('community: copied .github/community.json');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
