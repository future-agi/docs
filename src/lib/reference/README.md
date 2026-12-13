# Reference renderer

Renders `/reference` (the API reference) from the JSON shards of
`reference-model.schema.json` (one shard per package, CLI, REST API or MCP server),
the usages sidecar `src/data/reference/usages.json`, and the site config
`scripts/reference/reference.config.json` (topics, groups, guides, counterparts,
publish overrides and lint).

| Piece | Where |
|---|---|
| Shard and sidecar loader (data dir: `REFERENCE_DATA_DIR`, else `src/data/reference`, otherwise fail closed; built-in fixtures are test-only, never a site fallback) | `load.mjs` |
| URL rules: v2 routes (the root module's `index` segment dropped), v1 routes and the redirects they need | `routes.mjs` |
| Model: packages, products and groups, topics, route table, reverse indexes, CLI anchors | `model.mjs`, `topics.mjs` |
| The Markdown pipeline (micromark + GFM, `{@link}` and RST pre-pass, Shiki), plain text, ledes, examples | `docs.mjs` |
| Contract blocks as HTML (declarations, parameter/property/key/enum tables, member cards, REST titles) | `blocks.mjs` |
| View models: landing, package and listing pages; symbol pages | `page.mjs`, `page-symbol.mjs` |
| Interface tabs and counterparts (Python to TypeScript, SDK to REST to MCP) | `counterparts.mjs` |
| Learn block (guides and tested cookbooks per symbol) | `learn.mjs` |
| Summary and README overrides, publish lint | `publish.mjs` |
| Type and signature HTML (linked spans, one parameter per line over 80 characters) | `render.mjs` |
| Sidebar (one interface: products, groups, packages, the current package's topics) | `sidebar.mjs` |
| Markdown twins, legacy `.md` stubs, `llms.txt` and per-package `llms.txt` | `markdown.mjs` |
| Per-interface search rows and the identifier ranker used by the search modal | `search.mjs`, `rank.mjs` |
| Redirects (v1 routes, `/reference/javascript`, former slugs, old `/docs/api/**` pages) | `redirects.mjs` |
| Link audit (model and built `dist`) | `audit.mjs` |

```sh
node --test src/lib/reference/reference.test.mjs
npm run test:reference && npm run check:reference
npx astro build && npm run check:reference:pages
node src/lib/reference/audit.mjs --dist dist
node scripts/tools/reference-ui-check.mjs --base http://127.0.0.1:4412 --out <dir>
```

Nothing here writes data. Extractors and the site ingest own `src/data/reference/**`.
