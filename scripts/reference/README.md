# Platform reference data

Generated, normalized API reference for the Future AGI platform: Python and
TypeScript SDKs, the Management REST API and the MCP server. Output is the
shard format of `reference-model.schema.json` under `src/data/reference/`
(one JSON file per package; `platform-index.json` lists them).

| Command | What it does |
|---|---|
| `npm run sync:reference` | Fetch the sources pinned in `reference.lock.json`, regenerate every shard, record the swagger/MCP input hashes. |
| `npm run sync:reference -- --usages` | Refresh only the `usages.docs` links after a docs page changed (no sources needed). |
| `npm run check:reference` | Quick check (every PR, no sources): schema, routes, link targets, lock and hashes, size budget, absolute paths, stale docs usages. |
| `npm run check:reference:full` | Regenerate everything and compare byte for byte. |
| `node scripts/reference/bump.mjs` | Move the pins to each repository's newest commit (`ls-remote`, read-only). |
| `node scripts/reference/registry.mjs` | Record npm/PyPI publication and latest version in the lock. |

Sources come from `REFERENCE_SOURCES_DIR/<id>` when that directory is at the
pinned commit, otherwise from a shallow fetch into `.cache/reference-sources/`.
Python needs a venv with the pinned `griffe` (`REFERENCE_PYTHON` or
`.cache/reference-venv`; see `platform/py/requirements.txt`).

Layout: `lib/` (model helpers, checks), `platform/openapi.mjs` (REST + MCP),
`platform/ts-extract.mjs` (TypeScript compiler API), `platform/py/extract_py.py`
(griffe), `platform/sdk-routes.mjs` (SDK -> REST calls), `platform/usages.mjs`
(docs pages that use a symbol). The REST API is read from the swagger file
committed in the platform repository; it is never regenerated and no running
service is contacted.
