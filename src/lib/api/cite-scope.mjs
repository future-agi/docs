/**
 * Whether a ledger citation is on the code path of the page it proves (read under --git, with the
 * backend files at the ledger's commit). A citation into the page's own view file (backend-views.json
 * `file`) must stand in the handler's class (the class of `symbol`), in a top-level function or class
 * of that file that the handler's class names (directly, or through another one it names), or at
 * module level. A line inside another view of the same file proves nothing about this page. A
 * location whose every citation is such a line fails; a citation into another file (a serializer, a
 * model, a helper module) is not judged here.
 *
 * Launch review (DOCS-API-SWEEP fix-round verify, 2026-10-23, finding 3): getcallexecutiondetails'
 * avg_agent_latency and agent_talk_percentage cited RunTestKPIsView lines 1959 and 1979 of
 * simulate/views/run_test.py; the page is CallExecutionDetailView's, which reads neither line. The
 * token re-read passed, because the token does stand on the cited line.
 */

/** The top-level `class` and `def` blocks of a Python file: [{ name, start, end }] (1-based lines). */
export function topLevelBlocks(text) {
  const lines = String(text).split('\n');
  const out = [];
  lines.forEach((l, i) => {
    const m = /^(?:class|def|async\s+def)\s+(\w+)/.exec(l);
    if (m) {
      if (out.length) out[out.length - 1].end = i;
      out.push({ name: m[1], start: i + 1, end: lines.length });
    } else if (out.length && /^[A-Za-z_@]/.test(l) && out[out.length - 1].end === lines.length) {
      // A module-level statement ends the block before it (decorators open the next one).
      if (!/^@/.test(l)) out[out.length - 1].end = i;
    }
  });
  return out;
}

/** The names of the top-level blocks reachable from `name` by naming (the handler class first). */
export function reachableBlocks(text, name) {
  const blocks = topLevelBlocks(text);
  const lines = String(text).split('\n');
  const source = (b) => lines.slice(b.start - 1, b.end).join('\n');
  const byName = new Map(blocks.map((b) => [b.name, b]));
  const seen = new Set();
  const queue = byName.has(name) ? [name] : [];
  while (queue.length) {
    const n = queue.shift();
    if (seen.has(n)) continue;
    seen.add(n);
    const src = source(byName.get(n));
    for (const other of byName.keys()) if (!seen.has(other) && new RegExp(`\\b${other}\\b`).test(src)) queue.push(other);
  }
  return { blocks, seen };
}

/**
 * Problems: each ledger location (page#slot) whose every applicable citation is a line of the page's
 * view file outside the handler's reach. `views`: backend-views.json pages (keyed by the page file);
 * `read(file)`: the file at the ledger's commit (throws or returns null when absent).
 */
export function checkCiteScope(ledger, views, read, file = 'docs-truth/sentences.json') {
  const out = [];
  const reach = new Map();
  const reachOf = (v) => {
    const k = `${v.file}:${v.symbol}`;
    if (!reach.has(k)) {
      let text = null;
      try { text = read(v.file); } catch { text = null; }
      reach.set(k, text ? reachableBlocks(text, String(v.symbol).split('.')[0]) : null);
    }
    return reach.get(k);
  };
  for (const [key, e] of Object.entries(ledger?.sentences || {})) {
    for (const loc of e.at || []) {
      const v = views?.[`src/pages/docs/api/${loc.split('#')[0]}`];
      if (!v?.file || !v.symbol) continue;
      const r = reachOf(v);
      if (!r || !r.seen.size) continue;
      const cites = (e.cite || []).filter((c) => !c?.at || c.at.includes(loc));
      const inScope = (c) => {
        if (c.file !== v.file) return true;
        const b = r.blocks.find((x) => c.lines[0] >= x.start && c.lines[0] <= x.end);
        return !b || r.seen.has(b.name);
      };
      if (cites.length && !cites.some(inScope)) {
        const where = cites.map((c) => `${c.lines[0]} (${r.blocks.find((x) => c.lines[0] >= x.start && c.lines[0] <= x.end)?.name})`).join(', ');
        out.push(`${file}: ${key.slice(0, 12)} "${e.text.slice(0, 60)}" at ${loc}: cites ${v.file} line ${where}, which ${String(v.symbol).split('.')[0]} (the page's handler) does not reach; cite the code this page runs`);
      }
    }
  }
  return out;
}
