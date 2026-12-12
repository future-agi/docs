import { isHiddenRoute } from '../lib/hidden-routes.mjs';

/** Index-page links are compiled without touching handwritten or generated MDX. */
export function rehypeHiddenLinks() {
  return (tree, file) => {
    const source = String(file.path || '').replaceAll('\\', '/');
    const page = source.split('/src/pages/')[1];
    if (!page) return;
    const base = `/${page.replace(/\.mdx?$/, '').replace(/\/index$/, '/')}`;
    const visit = (node) => {
      // Markdown links have become HAST anchors. Preserve their label as text,
      // not a link (including links inside tables and generated index pages).
      if (node.type === 'element' && node.tagName === 'a' && isHiddenRoute(node.properties?.href, base)) {
        node.tagName = 'span';
        delete node.properties.href;
      }
      // Explicit MDX <a href="..."> links do not pass through HAST anchors.
      if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name === 'a') {
        const href = node.attributes?.find((a) => a.type === 'mdxJsxAttribute' && a.name === 'href');
        const expression = href?.value?.data?.estree?.body?.[0]?.expression;
        const value = typeof href?.value === 'string' ? href.value : expression?.type === 'Literal' ? expression.value : undefined;
        if (typeof value === 'string' && isHiddenRoute(value, base)) {
          node.name = 'span';
          node.attributes = node.attributes.filter((a) => a !== href);
        }
      }
      for (const child of node.children || []) visit(child);
    };
    visit(tree);
  };
}
