#!/usr/bin/env node
/**
 * count-token-check.mjs: no Omega count token reaches a reader.
 *
 * Omega marks numbers in its prose with count tokens (`<!-- n: key -->75<!-- /n -->`) so a
 * docs gate can check them against the code. The reader must only see the number. This scans
 * a built site (HTML, plus the .md twins, llms files, feed and search data) for a token or an
 * escaped one (`&lt;!-- n:`) anywhere outside <pre> and <code>, where a page may show the
 * syntax on purpose (Omega's writing guide does).
 *
 *   node scripts/tools/count-token-check.mjs [--dist <dir>]     # default: ./dist
 *
 * Exit 0 clean, 1 when a token is found (each file and a snippet are printed).
 */
import fs from 'node:fs';
import path from 'node:path';

const i = process.argv.indexOf('--dist');
const dist = path.resolve(i > 0 ? process.argv[i + 1] : 'dist');
if (!fs.existsSync(dist)) { console.error(`count-token-check: ${dist} does not exist (build the site first)`); process.exit(2); }

const TOKEN = /<!--\s*\/?n[\s:]|&lt;!--\s*\/?n[\s:]/;
const TEXT = /\.(html|md|txt|xml|json)$/;
const stripCode = (html) => html.replace(/<pre\b[\s\S]*?<\/pre>/gi, '').replace(/<code\b[\s\S]*?<\/code>/gi, '');
// Markdown twins and llms files: fenced code and inline code may show the syntax.
const stripMdCode = (md) => md.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '');

const found = [];
let scanned = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'pagefind' && e.name !== '_astro') walk(p); continue; }
    if (!TEXT.test(e.name)) continue;
    const raw = fs.readFileSync(p, 'utf8');
    scanned++;
    if (!TOKEN.test(raw)) continue;
    const body = e.name.endsWith('.html') ? stripCode(raw) : /\.(md|txt)$/.test(e.name) ? stripMdCode(raw) : raw;
    const m = TOKEN.exec(body);
    if (m) found.push({ file: path.relative(dist, p), snippet: body.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' ') });
  }
}
walk(dist);
for (const f of found.slice(0, 40)) console.error(`count token: ${f.file}: …${f.snippet}…`);
console.log(found.length ? `${found.length} file(s) show an Omega count token to readers (of ${scanned} scanned)` : `ok: no count token outside code in ${scanned} files`);
process.exit(found.length ? 1 : 0);
