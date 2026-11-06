/**
 * @module omega/lib/headings
 *
 * The heading ids this site gives a generated page, and how Omega's ids map onto them.
 *
 * Astro's MDX integration compiles every page with remark-gfm and remark-smartypants, then
 * gives each heading the github-slugger id of its rendered text (rehypeHeadingIds from
 * @astrojs/markdown-remark). Smartypants changes that text (`--` becomes an em dash, quotes
 * curl), so an id Omega computed from the source can differ from the one the page ends up
 * with. Rather than imitate the pipeline, this module runs it: the same processor Astro
 * builds, minus syntax highlighting, on the generated body. A page that does not compile
 * fails here, with its line and column, before anything is written.
 *
 * The packages are Astro's own dependencies (installed with it), imported from this repo's
 * node_modules, so the ids come from the exact versions the site builds with.
 */

async function loadPipeline() {
  try {
    const { createProcessor, nodeTypes } = await import('@mdx-js/mdx');
    const { default: remarkGfm } = await import('remark-gfm');
    const { default: remarkSmartypants } = await import('remark-smartypants');
    const { default: rehypeRaw } = await import('rehype-raw');
    const { rehypeHeadingIds } = await import('@astrojs/markdown-remark');
    const { VFile } = await import('vfile');
    return { createProcessor, nodeTypes, remarkGfm, remarkSmartypants, rehypeRaw, rehypeHeadingIds, VFile };
  } catch (error) {
    throw new Error(
      `cannot load Astro's MDX pipeline (${error.message}). Run \`npm install\` in the docs repository first.`
    );
  }
}

/** Collect actual rendered ids, not anchor-shaped text inside code or escaped HTML. */
function rehypePageIds() {
  return (tree, file) => {
    const ids = new Set();
    const visit = (node) => {
      if (node.type === 'element' && typeof node.properties?.id === 'string') ids.add(node.properties.id);
      if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
        for (const attribute of node.attributes ?? []) {
          if (attribute.type === 'mdxJsxAttribute' && attribute.name === 'id' && typeof attribute.value === 'string') ids.add(attribute.value);
        }
      }
      for (const child of node.children ?? []) visit(child);
    };
    visit(tree);
    file.data.omegaIds = ids;
  };
}

/** Compile one MDX body and return its headings plus all static rendered ids. */
export async function createPageReader() {
  const pipeline = await loadPipeline();
  const processor = pipeline.createProcessor({
    format: 'mdx',
    jsxImportSource: 'astro',
    elementAttributeNameCase: 'html',
    remarkPlugins: [pipeline.remarkGfm, pipeline.remarkSmartypants],
    rehypePlugins: [
      [pipeline.rehypeRaw, { passThrough: pipeline.nodeTypes }],
      [pipeline.rehypeHeadingIds, { experimentalHeadingIdCompat: false }],
      rehypePageIds
    ]
  });
  return async function readPage(body, name) {
    const file = new pipeline.VFile({ path: `${name}.mdx`, value: body });
    await processor.process(file);
    return { headings: file.data.astro?.headings ?? [], ids: file.data.omegaIds };
  };
}

/** Compile a body and return only its headings, preserving the heading-reader API. */
export async function createHeadingReader() {
  const readPage = await createPageReader();
  return async (body, name) => (await readPage(body, name)).headings;
}

/** Text reduced to letters and digits, so smartypants and punctuation do not matter. */
const headingKey = (text) =>
  String(text)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Map Omega's heading ids (pages.json `headings`) to this site's (`siteHeadings`). Headings
 * are matched by their text, occurrence by occurrence, not by position, because the twin and
 * the rendered source can differ in which headings they hold. The first depth-1 heading is
 * the title the layout draws: it maps to '' (link to the top of the page).
 */
export function anchorMapFor(omegaHeadings, siteHeadings, siteIds = siteHeadings.map((heading) => heading.slug)) {
  const byKey = new Map();
  for (const heading of siteHeadings) {
    const key = headingKey(heading.text);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(heading.slug);
  }
  const used = new Map();
  const map = new Map();
  let titleSeen = false;
  for (const heading of omegaHeadings ?? []) {
    if (heading.depth === 1 && !titleSeen) {
      titleSeen = true;
      map.set(heading.id, '');
      continue;
    }
    const key = headingKey(heading.text);
    const ids = byKey.get(key) ?? [];
    const count = used.get(key) ?? 0;
    if (count < ids.length) {
      used.set(key, count + 1);
      if (!map.has(heading.id)) map.set(heading.id, ids[count]);
    }
  }
  return { map, siteIds: new Set(siteIds) };
}
