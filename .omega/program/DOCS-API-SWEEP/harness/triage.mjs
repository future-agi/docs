// Migration aid (ruling 77), not a gate: split autocite.mjs's candidates into the sentences whose
// candidate citation can prove them (a gloss of the field the cited line declares) and the ones that
// state behaviour and need a citation of the code that does it (or removal). The split only sets
// how deep the review of each sentence goes; every sentence is reviewed.
//
//   node triage.mjs <cands.json> <out dir>      writes gloss.txt, behaviour.txt, counts.json
import fs from 'node:fs';
import path from 'node:path';

const [CANDS, OUT] = process.argv.slice(2);
const rows = JSON.parse(fs.readFileSync(CANDS, 'utf8'));
const STRONG = new Set(['decl', 'key', 'read', 'quoted', 'pagination', 'decl-far', 'key-far', 'read-far', 'quoted-far', 'handler']);
const BEHAVIOUR = /\b(?:when|whenever|if|unless|only|must|required|requires?|defaults?|ignored?|errors?|fail\w*|refus\w*|reject\w*|cannot|can't|not|no|never|always|every|each|all|both|either|before|after|until|limit\w*|max\w*|min\w*|most|least|between|instead|also|otherwise|returns?|returned|delet\w*|creat\w*|updat\w*|remov\w*|mark\w*|sets?|send\w*|sent|sav\w*|stor\w*|overwrit\w*|replac\w*|appl\w*|trigger\w*|runs?|start\w*|stop\w*|async\w*|background|pages?|dashboard|screen|button|click\w*|shown|display\w*|visible|unique|exists?|existing|already|first|last|order\w*|sort\w*|newest|oldest|per|up to|over|under|within|cascade\w*|soft|restor\w*|archiv\w*|auto\w*|immediately|later|future|older|newer|case|exact\w*|match\w*|contain\w*|search\w*|filter\w*)\b/i;
const kindOf = (loc) => loc.split('#')[1].split('.')[0];
const gloss = [];
const behaviour = [];
for (const r of rows) {
  const kinds = new Set(r.at.map(kindOf));
  const plain = r.text.replace(/`[^`]*`/g, '');
  const spans = (r.text.match(/`[^`]*`/g) || []).length;
  const words = r.text.split(/\s+/).length;
  const strong = r.cands.every((c) => STRONG.has(c.how));
  const isBehaviour = r.harvest || [...kinds].some((k) => ['prose', 'note', 'header', 'description', 'status'].includes(k))
    || /\d/.test(plain) || spans > 0 || words > 12 || BEHAVIOUR.test(plain) || !strong;
  (isBehaviour ? behaviour : gloss).push(r);
}
const fmtCand = (c) => `${c.how} ${c.file ? `${c.file}:${c.line}` : ''} ${c.token ? `| ${c.token.slice(0, 110)}` : ''}`;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'gloss.txt'), gloss.map((r, i) => `G${i} ${r.at.length}x ${r.at[0]} | ${r.text} || ${fmtCand(r.cands[0])}`).join('\n') + '\n');
fs.writeFileSync(path.join(OUT, 'behaviour.txt'), behaviour.map((r, i) => {
  const uniq = [...new Map(r.cands.map((c) => [`${c.file}:${c.line}`, c])).values()].slice(0, 3);
  return [`= ${r.text}`, `# B${i} ${r.at.length}x ${r.at.slice(0, 4).join(' ')}${r.at.length > 4 ? ' ...' : ''}`,
    ...(r.harvest || []).slice(0, 4).map((c) => `#   harvest ${c.file}:${c.line} | ${c.token.slice(0, 120)}`),
    ...uniq.map((c) => `#   ${fmtCand(c)}`)].join('\n');
}).join('\n\n') + '\n');
const count = (list) => ({ sentences: list.length, placements: list.reduce((n, r) => n + r.at.length, 0) });
const counts = { gloss: count(gloss), behaviour: count(behaviour) };
fs.writeFileSync(path.join(OUT, 'counts.json'), JSON.stringify(counts, null, 1));
console.log(counts);
