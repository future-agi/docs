# Cloudflare Workers AI tracing with Future AGI (example)

Companion to the docs page `src/pages/docs/integrations/frameworks/cloudflare-workers-ai.mdx`.

This is a recipe, not a package. The Worker records two spans itself, around the `env.AI.run` binding call, and
sends them to Future AGI before it returns the `Response`. `env.AI.run` is a Workers binding, not an
OpenAI-compatible base URL, so the OpenAI and Anthropic instrumentations do not apply.

| File | What it is |
| --- | --- |
| `src/worker.mjs` | The Worker: `createHandler({ exporter, exportTimeoutMs, captureContent })` and its default export `createHandler()`. Reads a prompt from `GET ?prompt=...` or `POST {"prompt": "..."}`, calls `env.AI.run`, records `worker.fetch` and `workers_ai.run`, and awaits the export in `finally`. |
| `src/tracing.mjs` | A per-request span recorder and a fetch-based OTLP/JSON exporter to `{FI_BASE_URL}/tracer/v1/traces` with the `X-Api-Key` and `X-Secret-Key` headers and the resource attributes `project_name` and `project_type=observe`. |
| `wrangler.toml` | Deploy config: the `[ai]` binding `AI`, `FI_PROJECT_NAME` in `[vars]`, no `nodejs_compat`. |
| `test/worker.test.mjs` | `node:test` unit tests. |
| `test/page.test.mjs` | Checks that the docs page shows `src/worker.mjs`, `src/tracing.mjs` and `wrangler.toml` unchanged. |

No runtime or dev dependencies. `src/tracing.mjs` uses only what the Workers runtime provides (`fetch`,
`AbortController`, `crypto.getRandomValues`, `setTimeout`), so the Worker needs no `nodejs_compat` flag and no
bundler settings. `package-lock.json` has the root package only; it is there so `npm ci` works.

The recipe sends the same wire contract as the `@traceai/fi-core` HTTP exporter: the same collector path, the same
two auth headers, the same `project_name` and `project_type` resource attributes, and OTLP/JSON with
`Content-Type: application/json`.

## Tests

```bash
npm ci
npm test                          # node --test test/worker.test.mjs
node --test test/page.test.mjs    # the page shows the example files unchanged
```

Requires Node 22 or later. No network, no Cloudflare account, no `CLOUDFLARE_API_TOKEN`, no `wrangler`, no model
call. The keys in the tests are placeholders. The tests import the handler with a fake `env.AI.run`, a fake `ctx`,
and a fake exporter or a fake `globalThis.fetch`. `test/worker.test.mjs` checks that:

- the spans are exported before the `Response` resolves, both on success and when `env.AI.run` throws (the Worker
  then answers `502`);
- there is exactly one root (`worker.fetch`) and one AI child (`workers_ai.run`), and `gen_ai.request.model`
  equals the model id passed to `env.AI.run`;
- usage is left out when the result has no counts, never written as `0`, and recorded when the result has counts;
- the root has no query string and no client IP, and no prompt or response text is exported by default (and that
  the opt-in does export it, so the absence check can fail);
- missing or incomplete keys, or a missing `FI_PROJECT_NAME`, export nothing, throw nothing and leave the status
  unchanged;
- the real fetch exporter, against a fake `globalThis.fetch`, sends `X-Api-Key`, `X-Secret-Key` and a resource
  with `project_name` and `project_type=observe`;
- a rejected export, a non-2xx answer, a throwing exporter and an export that never answers leave the status
  unchanged, and the wait stops at the bound;
- a 2xx answer whose OTLP/JSON body reports `partialSuccess.rejectedSpans` above 0 fails the export with
  `collector rejected N spans: ...`, which the Worker logs, and the status is unchanged; an empty or other 2xx body
  counts as sent;
- `ctx.waitUntil` is never called.

The workflow `.github/workflows/cloudflare-workers-ai-docs.yml` runs both test files on Node 22 and 24.

## Settings

| Setting | Where | Sent as |
| --- | --- | --- |
| `FI_API_KEY` | `wrangler secret put` | `X-Api-Key` header |
| `FI_SECRET_KEY` | `wrangler secret put` | `X-Secret-Key` header |
| `FI_PROJECT_NAME` | `[vars]` in `wrangler.toml` | resource attribute `project_name` (also `service.name`) |
| (fixed) | `src/tracing.mjs` | resource attribute `project_type=observe` |
| `FI_BASE_URL` | optional `[vars]` | base origin; the export goes to `{FI_BASE_URL}/tracer/v1/traces`, default `https://api.futureagi.com/tracer/v1/traces` |
| `WORKERS_AI_MODEL` | optional `[vars]` | the model id passed to `env.AI.run` |

Both keys or none: one key alone is an incomplete pair and nothing is sent. A missing `FI_PROJECT_NAME`, or an
`FI_BASE_URL` that is not a valid `https` URL (loopback `http` is allowed for local testing) or carries
credentials, also means no export. In each case the Worker logs one warning per reason (never a key value) and
answers as usual. A redirect from the collector is not followed.

## Deploy it yourself

The tests do not deploy. Wrangler is not a dependency here; use your own install.

```bash
cd examples/frameworks/cloudflare-workers-ai
npx wrangler login
npx wrangler secret put FI_API_KEY      # paste your Future AGI API key
npx wrangler secret put FI_SECRET_KEY   # paste your Future AGI secret key
# Edit FI_PROJECT_NAME (and optionally WORKERS_AI_MODEL) in wrangler.toml.
npx wrangler deploy
curl "https://<your-worker>.<your-subdomain>.workers.dev/ask?prompt=What%20is%20the%20capital%20of%20France%3F"
```

Check the model id against Cloudflare's current Workers AI catalog first. Workers AI usage is billed by Cloudflare.

## Not covered

- `scheduled`, `queue` and other handlers: only `fetch` is shown.
- Streaming (`env.AI.run(model, { stream: true })`): the span ends when `run` resolves, before the stream is read,
  and usage is not read from a stream.
- AI Gateway options, other bindings, and parenting under an incoming `traceparent`: each request starts a new
  trace.
