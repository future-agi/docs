# Fireworks AI tracing example

Conformance tests for the docs page `src/pages/docs/integrations/providers/fireworks.mdx`
(`/docs/integrations/providers/fireworks`). The page traces Fireworks AI with the stock `openai`
Python client and traceAI-openai's `OpenAIInstrumentor`.

The tests are hermetic. They run against a local OpenAI-compatible stand-in and a recording OTLP
collector, never against Fireworks or Future AGI, and CI runs them with loopback networking only.
The page's TypeScript section is not exercised here.

| Path | What it is |
| --- | --- |
| `case.py` | The only file that differs between the provider examples: base URL, provider label, env names, legacy instrumentor |
| `migration_app.py` | One chat completion with the shared and/or the provider-specific instrumentor enabled |
| `standin/stub.py` | Local stand-in for `POST .../chat/completions`. Also answers when used as an HTTP proxy, so the client keeps the real host. Not Fireworks |
| `standin/connect_probe.py` | Refusing HTTP proxy that records which host the unmodified recipe dials. Opens no tunnel |
| `tests/test_page.py` | Runs the page's Python recipe as written (scheme changed to `http`, request routed to the stand-in) and checks the exported span |
| `tests/test_migration.py` | The page's migration claim: with both instrumentors enabled, one span per call |

## How CI runs it

`.github/workflows/openai-compatible-providers-docs.yml` has two legs per provider:

- **documented-page** installs only the page's pinned install line and runs `tests/test_page.py`.
- **migration** also installs the page's migration install line and runs `tests/test_migration.py`.

Both legs run pytest under `unshare --net`, so any attempt to reach the internet fails.
