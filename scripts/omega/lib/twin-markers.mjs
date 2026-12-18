/**
 * @module omega/lib/twin-markers
 *
 * A preload for Omega's site builder (`node --import <this file> build.mjs …`), run by
 * omega-site.mjs. It never changes the Omega checkout: it gives four of Omega's container
 * directives a `twin(parsed, ctx)` hook, the extension point Omega's twin writer documents
 * (emit/_twin.mjs: "A directive module may say how its directive reads in the twin by
 * adding `twin(parsed, ctx)` to its `directive` export"), so the Markdown twins keep the
 * structure the HTML pages have:
 *
 *   <!-- tabs sync=reader -->   ->  <!-- omega-sync {"open":"tabs","sync":"reader"} -->
 *   <!-- tab: By hand -->       ->  <!-- omega-sync {"open":"tab","label":"By hand"} -->
 *   <!-- /tabs -->              ->  <!-- omega-sync {"close":"tabs"} -->
 *   <!-- cards cols=3 icons=a,b --> / <!-- /cards -->, <!-- steps --> / <!-- /steps -->,
 *   <!-- hero --> / <!-- /hero -->  likewise.
 *
 * Without the hooks the twin drops these comments (a tab keeps only a bold label), and a
 * tab group, a card grid or a numbered list of steps reads as one long run of prose.
 * lib/markers.mjs reads the markers back; convert.mjs turns each container into the site's
 * Tabs, CardGroup and Steps components.
 *
 * `OMEGA_SYNC_SITE` is the builder's directory (docs/public-docs/site). The builder's own
 * entry imports markdown.mjs (which loads every block and directive module) before anything
 * else, so this preload does the same first: importing a directive module on its own would
 * load the block registries in a different order, which Omega's lib/discover.mjs warns can
 * leave a top-level await unsettled on Node 18 and 22.
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { markerLine } from './markers.mjs';

const site = process.env.OMEGA_SYNC_SITE;

/** The hooks, by directive module file. Each returns the lines the twin writes in place of the comment. */
const HOOKS = {
  'tabs.mjs': (parsed) => {
    if (parsed.name === 'tab') return [markerLine({ open: 'tab', label: parsed.text })];
    if (parsed.closing) return [markerLine({ close: 'tabs' })];
    return [markerLine({ open: 'tabs', ...(parsed.attributes?.sync ? { sync: parsed.attributes.sync } : {}) })];
  },
  'cards.mjs': (parsed) => {
    if (parsed.closing) return [markerLine({ close: 'cards' })];
    const attributes = parsed.attributes ?? {};
    const icons = attributes.icons ? attributes.icons.split(',').map((name) => name.trim()).filter(Boolean) : [];
    return [markerLine({ open: 'cards', ...(attributes.cols ? { cols: Number(attributes.cols) } : {}), icons })];
  },
  'steps.mjs': (parsed) => [markerLine(parsed.closing ? { close: 'steps' } : { open: 'steps' })],
  'hero.mjs': (parsed) => [markerLine(parsed.closing ? { close: 'hero' } : { open: 'hero' })]
};

async function install() {
  if (!site) return;
  await import(pathToFileURL(path.join(site, 'markdown.mjs')).href);
  for (const [file, hook] of Object.entries(HOOKS)) {
    const module = await import(pathToFileURL(path.join(site, 'blocks', 'directives', file)).href);
    const directive = module.directive;
    if (!directive || typeof directive !== 'object') {
      console.warn(`omega-sync preload: blocks/directives/${file} has no directive export; its structure is not kept`);
      continue;
    }
    const upstream = typeof directive.twin === 'function' ? directive.twin : null;
    directive.twin = (parsed, ctx) => {
      // An upstream hook writes the directive's own text; the marker goes first so the
      // structure is still known.
      const own = upstream ? upstream(parsed, ctx) : null;
      const lines = Array.isArray(own) ? own : own?.lines ?? [];
      const marked = [...hook(parsed, ctx), ...lines];
      return own && !Array.isArray(own) && Number.isInteger(own.next) ? { lines: marked, next: own.next } : marked;
    };
  }
}

await install();
