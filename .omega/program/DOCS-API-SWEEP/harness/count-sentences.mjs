// Sentence counts on the API pages: base commit vs the worktree head (ruling 77 section 4 report).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const [WT, BASE] = process.argv.slice(2);
const { pageSentences } = await import(path.join(WT, 'src/lib/api/page-sentences.mjs'));
const files = execFileSync('git', ['-C', WT, 'ls-tree', '-r', '--name-only', BASE, '--', 'src/pages/docs/api'], { encoding: 'utf8' }).trim().split('\n').filter((f) => f.endsWith('.mdx'));
const ledger = JSON.parse(fs.readFileSync(path.join(WT, 'docs-truth/sentences.json'), 'utf8'));
const inLedger = new Set(Object.values(ledger.sentences).map((e) => e.text));
let B = 0, H = 0, kept = 0, gone = 0, added = 0, addedLedger = 0;
const goneList = [];
for (const f of files) {
  const base = pageSentences(execFileSync('git', ['-C', WT, 'show', `${BASE}:${f}`], { encoding: 'utf8' })).sentences;
  const headPath = path.join(WT, f);
  const head = fs.existsSync(headPath) ? pageSentences(fs.readFileSync(headPath, 'utf8')).sentences : [];
  const key = (s) => `${s.slot}\u0000${s.text}`;
  const hb = new Map(); for (const s of head) hb.set(key(s), (hb.get(key(s)) || 0) + 1);
  const bb = new Map(); for (const s of base) bb.set(key(s), (bb.get(key(s)) || 0) + 1);
  B += base.length; H += head.length;
  for (const [k, n] of bb) { const m = hb.get(k) || 0; kept += Math.min(n, m); if (n > m) { gone += n - m; goneList.push(`${f.replace('src/pages/docs/api/', '')} ${k.replace('\u0000', ' | ')}`); } }
  for (const [k, n] of hb) { const m = bb.get(k) || 0; if (n > m) { added += n - m; if (inLedger.has(k.split('\u0000')[1])) addedLedger += n - m; } }
}
console.log(JSON.stringify({ pages: files.length, base_placements: B, head_placements: H, kept_placements: kept, base_placements_gone: gone, head_placements_new: added, new_placements_from_ledger: addedLedger, new_placements_generated_or_structural: added - addedLedger }));
fs.writeFileSync(path.join(path.dirname(process.argv[1]), 'gone.txt'), goneList.join('\n') + '\n');
