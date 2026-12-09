"""Exercise the published Cerebras guide (Python) without vendor credentials or calls."""

import asyncio
import types

import pytest
from cerebras.cloud.sdk import AsyncCerebras, Cerebras
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from traceai_cerebras import CerebrasInstrumentor

import stub_http

PAGE = "src/pages/docs/integrations/providers/cerebras.mdx"
MODEL = "synthetic-cerebras-model"
PROMPT = "Explain wafer-scale computing in one sentence."
ANSWER = "One very large chip runs the whole model."
USAGE = {"prompt_tokens": 6, "completion_tokens": 10, "total_tokens": 16}
TIME_INFO = {"queue_time": 0.25, "prompt_time": 0.5, "completion_time": 0.75, "total_time": 1.5, "created": 1}


def respond(method, url, body):
    if url.endswith("/v1/tcp_warming"):
        return stub_http.json_reply({})
    assert url.endswith("/v1/chat/completions"), url
    if body["model"] == "synthetic-error":
        return stub_http.json_reply({"error": {"message": "Synthetic failure"}}, status=400)
    if body.get("stream"):
        base = {"id": "c1", "object": "chat.completion.chunk", "created": 1, "model": MODEL,
                "system_fingerprint": "fp"}
        return stub_http.sse_reply([
            {**base, "choices": [{"index": 0, "delta": {"role": "assistant", "content": ANSWER[:8]}}]},
            {**base, "choices": [{"index": 0, "delta": {"content": ANSWER[8:]}}]},
            {**base, "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}],
             "usage": USAGE, "time_info": TIME_INFO},
        ])
    return stub_http.json_reply({
        "id": "c1", "object": "chat.completion", "created": 1, "model": MODEL, "system_fingerprint": "fp",
        "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": ANSWER}}],
        "usage": USAGE, "time_info": TIME_INFO,
    })


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    stub_http.isolate(monkeypatch, "CEREBRAS_")
    stub_http.answer(monkeypatch, respond)


def instrumented():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    instrumentor = CerebrasInstrumentor()
    instrumentor.instrument(tracer_provider=provider)
    return exporter, provider, instrumentor


@pytest.fixture
def traced():
    exporter, provider, instrumentor = instrumented()
    try:
        yield exporter
    finally:
        instrumentor.uninstrument()
        provider.shutdown()


def check_usage_and_timing(attributes):
    assert attributes["gen_ai.usage.input_tokens"] == 6
    assert attributes["gen_ai.usage.output_tokens"] == 10
    assert attributes["gen_ai.usage.total_tokens"] == 16
    assert attributes["cerebras.queue_time"] == 0.25
    assert attributes["cerebras.prompt_time"] == 0.5
    assert attributes["cerebras.completion_time"] == 0.75
    assert attributes["cerebras.total_time"] == 1.5


def test_exact_page_snippets_export_to_loopback(monkeypatch):
    monkeypatch.setenv("CEREBRAS_API_KEY", "synthetic-cerebras-key")
    monkeypatch.setenv("CEREBRAS_MODEL", MODEL)
    with stub_http.otlp_receiver(monkeypatch) as exports:
        try:
            stub_http.run_page(PAGE, "```python Python")
        finally:
            CerebrasInstrumentor().uninstrument()
    stub_http.check_export_headers(exports)
    (resource, name, attributes, _status), = stub_http.exported_spans(exports)
    assert resource["project_name"] == "cerebras_project"
    assert name == "Cerebras Chat Completions"
    assert attributes["gen_ai.span.kind"] == "LLM"
    assert attributes["gen_ai.provider.name"] == "cerebras"
    assert attributes["gen_ai.request.model"] == MODEL
    check_usage_and_timing(attributes)
    assert "synthetic-cerebras-key" not in stub_http.text_values(attributes)


@pytest.mark.parametrize("asynchronous", [False, True])
def test_streaming_returns_an_iterator_and_reads_the_last_chunk(traced, asynchronous):
    messages = [{"role": "user", "content": PROMPT}]

    async def run_async():
        client = AsyncCerebras(api_key="synthetic-cerebras-key", max_retries=0, warm_tcp_connection=False)
        stream = await client.chat.completions.create(model=MODEL, messages=messages, stream=True)
        assert isinstance(stream, types.AsyncGeneratorType)
        return "".join([c.choices[0].delta.content or "" async for c in stream])

    if asynchronous:
        text = asyncio.run(run_async())
    else:
        client = Cerebras(api_key="synthetic-cerebras-key", max_retries=0)
        stream = client.chat.completions.create(model=MODEL, messages=messages, stream=True)
        assert isinstance(stream, types.GeneratorType)
        text = "".join(c.choices[0].delta.content or "" for c in stream)
    assert text == ANSWER
    (span,) = traced.get_finished_spans()
    assert span.name == "Cerebras Chat Completions"
    assert span.status.status_code.name == "OK"
    check_usage_and_timing(span.attributes)


def test_closing_a_stream_early_ends_the_span(traced):
    client = Cerebras(api_key="synthetic-cerebras-key", max_retries=0)
    stream = client.chat.completions.create(model=MODEL, messages=[{"role": "user", "content": PROMPT}],
                                            stream=True)
    next(stream)
    stream.close()
    assert [span.name for span in traced.get_finished_spans()] == ["Cerebras Chat Completions"]


def test_async_client_and_errors(traced):
    async def run():
        client = AsyncCerebras(api_key="synthetic-cerebras-key", max_retries=0, warm_tcp_connection=False)
        await client.chat.completions.create(model=MODEL, messages=[{"role": "user", "content": PROMPT}])

    asyncio.run(run())
    with pytest.raises(Exception):
        Cerebras(api_key="synthetic-cerebras-key", max_retries=0).chat.completions.create(
            model="synthetic-error", messages=[{"role": "user", "content": PROMPT}])
    ok, failed = traced.get_finished_spans()
    assert ok.status.status_code.name == "OK"
    check_usage_and_timing(ok.attributes)
    assert failed.status.status_code.name == "ERROR"


def test_hide_settings_remove_prompt_and_answer(monkeypatch):
    monkeypatch.setenv("FI_HIDE_INPUTS", "true")
    monkeypatch.setenv("FI_HIDE_OUTPUTS", "true")
    exporter, provider, instrumentor = instrumented()
    try:
        client = Cerebras(api_key="synthetic-cerebras-key", max_retries=0)
        client.chat.completions.create(model=MODEL, messages=[{"role": "user", "content": PROMPT}])
        list(client.chat.completions.create(model=MODEL, messages=[{"role": "user", "content": PROMPT}],
                                            stream=True))
    finally:
        instrumentor.uninstrument()
        provider.shutdown()
    spans = exporter.get_finished_spans()
    assert len(spans) == 2
    for span in spans:
        values = stub_http.text_values(dict(span.attributes))
        assert PROMPT not in values and ANSWER not in values and ANSWER[:8] not in values
        assert span.attributes["gen_ai.provider.name"] == "cerebras"
        assert span.attributes["gen_ai.request.model"] == MODEL
        check_usage_and_timing(span.attributes)
