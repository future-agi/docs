/** Search records for /reference/symbols.json, in the layout rank.mjs reads. */
import { SYMBOL_FIELDS } from './rank.mjs';
import { BASE, hrefOf, summaryOf } from './model.mjs';

export function symbolRows(model) {
  const rows = [];
  for (const [id, s] of model.symbols) {
    const mod = model.modules.get(s.module);
    const pkg = model.packages.get(mod?.pkgId)?.pkg;
    rows.push([
      s.name, s.kind, pkg?.name || '', pkg?.language || id.split(':')[0],
      hrefOf(model, id).slice(BASE.length), summaryOf(s.doc).slice(0, 140), mod?.mod.importPath || '',
    ]);
  }
  rows.sort((a, b) => (a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : 0));
  return { fields: SYMBOL_FIELDS, base: BASE, rows };
}
