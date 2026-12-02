# vLLM client tracing example

Conformance tests for the docs page `src/pages/docs/integrations/providers/vllm.mdx`
(`/docs/integrations/providers/vllm`). The page traces requests from the stock `openai` Python
client to a vLLM server with traceAI-openai's `OpenAIInstrumentor` and `set_client_provider`.

The tests are hermetic. A local OpenAI-compatible stand-in plays the vLLM server (the recipe reads
`VLLM_BASE_URL`), a recording OTLP collector plays Future AGI, and CI runs them with loopback
networking only.

| Path | What it is |
| --- | --- |
| `case.py` | The only file that differs between the provider examples: base URL, provider label, env names, legacy instrumentor |
| `migration_app.py` | One chat completion with the shared and/or the provider-specific instrumentor enabled |
| `standin/stub.py` | Local stand-in for `POST .../chat/completions`. Not vLLM |
| `standin/connect_probe.py` | Shared with the other provider examples; unused here because the recipe has no public host |
| `tests/test_page.py` | Runs the page's Python recipe as written, with `VLLM_BASE_URL` pointed at the stand-in, and checks the exported span |
| `tests/test_migration.py` | The page's migration claim: with both instrumentors enabled, one span per call |

## How CI runs it

`.github/workflows/openai-compatible-providers-docs.yml` has two legs per provider:

- **documented-page** installs only the page's pinned install line and runs `tests/test_page.py`.
- **migration** also installs the page's migration install line and runs `tests/test_migration.py`.

Both legs run pytest under `unshare --net`, so any attempt to reach the internet fails.
