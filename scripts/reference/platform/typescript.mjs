// Discovers the publishable TypeScript packages of a source checkout.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SKIP = new Set(['node_modules', 'dist', 'e2e', 'examples', '__tests__', 'tests', '.git']);

/** Directories (depth<=3) holding a non-private package.json with a name. */
export function discoverTsPackages(baseDir) {
  const found = [];
  const walk = (dir, depth) => {
    const pj = join(dir, 'package.json');
    if (existsSync(pj)) {
      try {
        const p = JSON.parse(readFileSync(pj, 'utf8'));
        if (p.name && !p.private) found.push({ dir, pkg: p });
      } catch { /* unreadable package.json is skipped */ }
    }
    if (depth >= 3) return;
    for (const e of readdirSync(dir)) {
      if (SKIP.has(e) || e.startsWith('.')) continue;
      const sub = join(dir, e);
      if (statSync(sub).isDirectory()) walk(sub, depth + 1);
    }
  };
  walk(baseDir, 0);
  return found.sort((a, b) => (a.pkg.name < b.pkg.name ? -1 : 1));
}
