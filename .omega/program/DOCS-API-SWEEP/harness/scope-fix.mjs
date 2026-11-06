// Fix-round aid (verify after ruling 105, P3 citation scope): every citation of a ledger entry must stand
// in code the location's handler reaches (cite-scope.mjs citeScopeDetails). For a location that keeps at
// least one in-reach citation, the out-of-reach ones are scoped away from it (their `at` loses it; a
// citation left with no location is dropped). Locations with no in-reach citation are listed for a
// review by hand (the sentence is re-cited or removed), not touched. Writes the ledger only with --write.
//   node scope-fix.mjs <worktree> <future-agi repo> <ref> [--write] > report.json
import fs from 'node:fs';
import path from 'node:path';
const [WT, BACKEND, REF] = process.argv.slice(2);
const write = process.argv.includes('--write');
const { loadBackendSource } = await import(path.join(WT, 'scripts/tools/api-backend-source.mjs'));
const { citeScopeDetails } = await import(path.join(WT, 'src/lib/api/cite-scope.mjs'));
const { LEDGER_FILE, formatLedger } = await import(path.join(WT, 'src/lib/api/truth-ledger.mjs'));
const b = loadBackendSource({ git: BACKEND, ref: REF });
const ledger = JSON.parse(fs.readFileSync(path.join(WT, LEDGER_FILE), 'utf8'));
const views = JSON.parse(fs.readFileSync(path.join(WT, 'src/data/api/backend-views.json'), 'utf8')).pages;
const evidence = JSON.parse(fs.readFileSync(path.join(WT, 'src/data/api/backend-evidence.json'), 'utf8'));
const details = citeScopeDetails(ledger, views, b.readFile, evidence.endpointRefs || {});
const rescoped = [];
const manual = [];
const same = (a, c) => a.file === c.file && a.token === c.token && a.lines[0] === c.lines[0] && a.lines[1] === c.lines[1];
for (const d of details) {
  const show = (c) => `${c.file.replace(/^futureagi\//, '')}:${c.lines[0]} ${c.token.slice(0, 90)}`;
  // A response field with no in-reach citation (writer citations alone) needs a read-path citation by hand.
  if (!d.inside.length || /#response\./.test(d.loc)) { manual.push({ key: d.key.slice(0, 12), text: d.e.text, loc: d.loc, outside: d.outside.map(show) }); continue; }
  const e = ledger.sentences[d.key];
  for (const o of d.outside) {
    const c = e.cite.find((x) => same(x, o));
    c.at = (c.at || e.at).filter((l) => l !== d.loc);
  }
  e.cite = e.cite.filter((c) => !c.at || c.at.length);
  // A citation scoped to every location again needs no `at`.
  for (const c of e.cite) if (c.at && c.at.length === e.at.length && e.at.every((l) => c.at.includes(l))) delete c.at;
  rescoped.push({ key: d.key.slice(0, 12), text: d.e.text, loc: d.loc, dropped: d.outside.map(show), kept: d.inside.map(show) });
}
if (write) fs.writeFileSync(path.join(WT, LEDGER_FILE), formatLedger(ledger));
console.log(JSON.stringify({ details: details.length, rescoped, manual }, null, 1));
