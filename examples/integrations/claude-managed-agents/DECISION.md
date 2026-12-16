# Claude Managed Agents: integration notes

## Decision
Anthropic exports OpenTelemetry traces for Managed Agents to a Console telemetry destination.
This integration routes traces through an OpenTelemetry Collector to Future AGI (`destination -> OpenTelemetry Collector -> Future AGI`).

## Why a collector
Future AGI accepts HTTP `Content-Encoding: gzip` and the `X-Project-Name` request header, so the collector is used for:

- Bearer-token translation: validates the destination's bearer token and adds your Future AGI `X-Api-Key` and `X-Secret-Key` headers so those keys stay out of Anthropic
- Span-attribute mapping: maps Anthropic's `gen_ai.*` and `anthropic.*` attributes to `fi.span.kind` and `session.id`
- Content redaction: keeps prompts, replies, tool arguments, tool results and error text out unless you opt in with `FI_CAPTURE_CONTENT=true`
