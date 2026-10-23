// Fix-round-2 aid (gloss-words.mjs): for each gloss location with words its citations do not carry,
// look for code lines that name them, and list (or, with --write, add) them as citations. Only naming
// lines qualify, so a verb cannot be grounded by a stray line:
//   - the page handler's class line and its handler `def` line (backend-views.json file and symbol);
//   - the enclosing `class` line of each existing citation (the serializer or model the field is on);
//   - a help_text=, verbose_name= or label= line within 6 lines of an existing citation, in the same
//     declaration (no blank line between);
//   - the help_text=, verbose_name= or label= line of the field's own declaration (`<name> =
//     models.X(` or `serializers.X(`) in the models and serializers of the page view's app.
// A location is grounded only when the added lines carry every missing word; the rest is printed for
// a review against the code (rewrite, re-basis with the code that does it, or remove).
//   node ground-glosses.mjs <worktree> <future-agi repo> <out.json> [--write]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [WT, BACKEND, OUT, WRITE] = process.argv.slice(2);
const { ungroundedWords, codeRoots, roots } = await import(path.join(WT, 'src/lib/api/gloss-words.mjs'));
const { LEDGER_FILE, formatLedger } = await import(path.join(WT, 'src/lib/api/truth-ledger.mjs'));
const ledger = JSON.parse(fs.readFileSync(path.join(WT, LEDGER_FILE), 'utf8'));
const views = JSON.parse(fs.readFileSync(path.join(WT, 'src/data/api/backend-views.json'), 'utf8')).pages;
const cache = new Map();
const lines = (f) => {
  if (!cache.has(f)) { try { cache.set(f, execFileSync('git', ['-C', BACKEND, 'show', `${ledger.commit}:${f}`], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n')); } catch { cache.set(f, null); } }
  return cache.get(f);
};
const classAbove = (ls, n) => { for (let i = n - 1; i >= 0; i--) if (/^\s*class\s+\w+/.test(ls[i])) return i + 1; return null; };
function handlerLines(view) {
  if (!view?.file || !view.symbol) return [];
  const ls = lines(view.file);
  if (!ls) return [];
  const [cls, fn] = String(view.symbol).split('.');
  const c = ls.findIndex((l) => new RegExp(`^class\\s+${cls}\\b`).test(l));
  if (c < 0) return [];
  const out = [{ file: view.file, n: c + 1 }];
  if (fn) {
    for (let i = c + 1; i < ls.length && !/^class\s/.test(ls[i]); i++) if (new RegExp(`^\\s+(?:async\\s+)?def\\s+${fn}\\b`).test(ls[i])) { out.push({ file: view.file, n: i + 1 }); break; }
  }
  return out;
}
const tree = new Map();
const appFiles = (viewFile) => {
  const app = String(viewFile || '').split('/').slice(0, 2).join('/');
  if (!app.startsWith('futureagi/')) return [];
  if (!tree.has(app)) tree.set(app, execFileSync('git', ['-C', BACKEND, 'ls-tree', '-r', '--name-only', ledger.commit, app], { encoding: 'utf8' }).split('\n').filter((f) => /\/(?:models|serializers)(?:\/[^/]+|)\.py$|\/(?:models|serializers)\.py$/.test(f) && !/\/tests?\//.test(f)));
  return tree.get(app);
};
function declarationHelp(viewFile, field) {
  const out = [];
  if (!/^\w+$/.test(field)) return out;
  for (const f of appFiles(viewFile)) {
    const ls = lines(f);
    if (!ls) continue;
    ls.forEach((l, i) => {
      if (!new RegExp(`^\\s+${field}\\s*(?::[^=]+)?=\\s*(?:models|serializers)\\.\\w+\\(`).test(l)) return;
      let depth = 0;
      for (let j = i; j < Math.min(ls.length, i + 12); j++) {
        if (/\b(?:help_text|verbose_name|label)\s*=/.test(ls[j])) out.push({ file: f, n: j + 1 });
        depth += (ls[j].match(/\(/g) || []).length - (ls[j].match(/\)/g) || []).length;
        if (depth <= 0) break;
      }
    });
  }
  return out;
}
function candidates(e, loc) {
  const out = [];
  const leaf = loc.split('#')[1].split('.').pop();
  const view = views[`src/pages/docs/api/${loc.split('#')[0]}`];
  out.push(...handlerLines(view));
  out.push(...declarationHelp(view?.file, leaf));
  for (const c of e.cite.filter((x) => !x.at || x.at.includes(loc))) {
    const ls = lines(c.file);
    if (!ls) continue;
    const k = classAbove(ls, c.lines[0]);
    if (k) out.push({ file: c.file, n: k });
    for (const dir of [-1, 1]) {
      for (let i = (dir < 0 ? c.lines[0] - 1 : c.lines[1] + 1), d = 0; d < 6 && i >= 1 && i <= ls.length; i += dir, d++) {
        if (!ls[i - 1].trim()) break;
        if (/\b(?:help_text|verbose_name|label)\s*=/.test(ls[i - 1])) out.push({ file: c.file, n: i });
      }
    }
  }
  const seen = new Set();
  return out.filter((x) => { const k = `${x.file}:${x.n}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .map((x) => ({ ...x, token: lines(x.file)[x.n - 1].trim() })).filter((x) => x.token);
}
const report = { grounded: [], residue: [] };
for (const e of Object.values(ledger.sentences)) {
  if (e.basis !== 'gloss') continue;
  for (const loc of e.at) {
    const tokens = e.cite.filter((c) => !c.at || c.at.includes(loc)).map((c) => c.token);
    const view = views[`src/pages/docs/api/${loc.split('#')[0]}`];
    let missing = ungroundedWords(e.text, loc, tokens, view);
    if (!missing.length) continue;
    // Greedy cover: the line that carries the most missing words first.
    const picked = [];
    const pool = candidates(e, loc).map((c) => ({ ...c, r: codeRoots(c.token) }));
    for (;;) {
      const best = pool.map((c) => ({ c, covers: missing.filter((w) => [...roots(w)].some((x) => c.r.has(x))) })).sort((a, b) => b.covers.length - a.covers.length)[0];
      if (!best || !best.covers.length) break;
      picked.push(best.c);
      pool.splice(pool.indexOf(best.c), 1);
      missing = missing.filter((w) => !best.covers.includes(w));
      if (!missing.length) break;
    }
    if (missing.length) { report.residue.push({ text: e.text, loc, missing, cite: e.cite.filter((c) => !c.at || c.at.includes(loc)) }); continue; }
    report.grounded.push({ text: e.text, loc, added: picked.map(({ file, n, token }) => ({ file, lines: [n, n], token })) });
    if (WRITE) for (const p of picked) e.cite.push({ file: p.file, lines: [p.n, p.n], token: p.token, ...(e.at.length > 1 ? { at: [loc] } : {}) });
  }
}
fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
if (WRITE) fs.writeFileSync(path.join(WT, LEDGER_FILE), formatLedger(ledger));
console.log(`grounded ${report.grounded.length} location(s) with ${report.grounded.reduce((n, g) => n + g.added.length, 0)} added line(s); residue ${report.residue.length} location(s) of ${new Set(report.residue.map((r) => r.text)).size} sentence(s)`);
