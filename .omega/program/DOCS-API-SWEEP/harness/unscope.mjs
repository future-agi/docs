// Fix-round aid: take locations off citations that do not prove the sentence there (a response
// field's citation of another serializer's declaration). ops: [{ text, loc, file, lines: [a] }].
//   node unscope.mjs <worktree> <ops.json>
import fs from 'node:fs';
import path from 'node:path';
const [WT, OPS] = process.argv.slice(2);
const { LEDGER_FILE, formatLedger } = await import(path.join(WT, 'src/lib/api/truth-ledger.mjs'));
const { sentenceHash } = await import(path.join(WT, 'src/lib/api/page-text.mjs'));
const file = path.join(WT, LEDGER_FILE);
const ledger = JSON.parse(fs.readFileSync(file, 'utf8'));
let bad = 0;
for (const op of JSON.parse(fs.readFileSync(OPS, 'utf8'))) {
  const e = ledger.sentences[sentenceHash(op.text)];
  const c = e?.cite.find((x) => x.file === op.file && x.lines[0] === op.lines[0] && (x.at || e.at).includes(op.loc));
  if (!c) { console.error(`no citation ${op.file}:${op.lines[0]} at ${op.loc} for "${op.text}"`); bad++; continue; }
  c.at = (c.at || e.at).filter((l) => l !== op.loc);
  if (!e.cite.some((x) => x !== c && (!x.at || x.at.includes(op.loc)))) { console.error(`"${op.text}" at ${op.loc} would keep no citation`); bad++; }
  if (!c.at.length) e.cite = e.cite.filter((x) => x !== c);
}
if (bad) process.exit(1);
fs.writeFileSync(file, formatLedger(ledger));
console.log('ledger written');
