# Anthropic Go example

The complete program for the [Anthropic Go guide](https://docs.futureagi.com/docs/integrations/traceai/go/anthropic): a small
weather agent on the Anthropic Go SDK (`github.com/anthropics/anthropic-sdk-go`) traced with
`github.com/future-agi/traceAI/go/anthropic`.

One run is one trace: an agent span, an LLM span that asks for `get_weather`, the tool span, and the final answer
(streamed with `-stream`). `-fail` adds one call to a model that does not exist, to show an ERROR span.

Custom agent and tool spans carry only identity, session and status metadata, not prompts, answers, tool arguments
or results. The middleware captures content by default; the guide's privacy settings turn it off. Privacy switches
affect telemetry, not the answer printed to your terminal.

## Run it

Needs Go 1.26 or later, a Future AGI key pair and an Anthropic API key.

```bash
go mod init example.com/anthropic-go-example
go get github.com/future-agi/traceAI/go/anthropic@v0.1.0 github.com/anthropics/anthropic-sdk-go@v1.82.0
go mod tidy

export FI_API_KEY="your-futureagi-api-key"
export FI_SECRET_KEY="your-futureagi-secret-key"
export FI_PROJECT_NAME="anthropic-go-example"
export ANTHROPIC_API_KEY="your-anthropic-api-key"
go run . -stream -fail
```

`FI_BASE_URL` is optional (default `https://api.futureagi.com`). `-model` picks the model.

## Test it

`main_test.go` runs the program's agent against a local `httptest` Messages endpoint (JSON and server-sent events)
with an in-memory span exporter. Every case runs twice: with the SDK's own span, which the middleware enriches, and
with the SDK's spans off (`option.WithoutOpenTelemetry()`), where the middleware opens the span and sets the token
counts and error type itself. It needs no API key and makes no network call:

```bash
go test -race ./...
```
