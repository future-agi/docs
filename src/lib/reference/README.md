# Reference renderer

Renders `/reference` (the API reference) from the JSON shards of
`reference-model.schema.json` (one shard per package, CLI, REST API or MCP server).

| Piece | Where |
|---|---|
| Shard loader (data dir: `REFERENCE_DATA_DIR`, else `src/data/reference`, else the built-in fixtures, which makes every page `noindex`) | `load.mjs` |
| Model, route table (a symbol id is its URL), categories, CLI anchors | `model.mjs` |
| View models per route type | `page.mjs` |
| Type and signature HTML (linked spans, one parameter per line over 80 characters), doc fallback | `render.mjs` |
| Sidebar (interface, function group, package, current package's modules) | `sidebar.mjs` |
| Markdown twins and `llms.txt` | `markdown.mjs` |
| `symbols.json` rows and the identifier ranker used by the search modal | `search.mjs`, `rank.mjs` |
| Redirects (`/reference/javascript`, former slugs, old `/docs/api/**` pages by method and path) | `redirects.mjs` |
| Link audit (model and built `dist`) | `audit.mjs` |
| Fixtures, and a generator at the planned scale | `__fixtures__/build-fixtures.mjs`, `__fixtures__/synth.mjs` |

```sh
node --test src/lib/reference/reference.test.mjs
node src/lib/reference/audit.mjs [--data <dir>] [--dist dist]
node src/lib/reference/__fixtures__/synth.mjs /tmp/synth 1 && REFERENCE_DATA_DIR=/tmp/synth npx astro build
node scripts/tools/reference-a11y.mjs --base http://localhost:4321 --out <dir> --screens
```

Nothing here writes data. Extractors and the site ingest own `src/data/reference/**`.
