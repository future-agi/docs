"""Exercise the published Hugging Face guide without vendor credentials or calls."""

import asyncio
import json

import pytest
from huggingface_hub import AsyncInferenceClient, InferenceClient
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from traceai_huggingface import HuggingFaceInstrumentor

import stub_http

PAGE = "src/pages/docs/integrations/providers/huggingface.mdx"
MODEL = "synthetic-org/synthetic-chat-model"
TGI = "https://synthetic-text-generation.invalid"
EMBED = "https://synthetic-feature-extraction.invalid"
PROMPT = "Explain transfer learning in one sentence."
ANSWER = "A model trained on one task is reused for another."
USAGE = {"prompt_tokens": 8, "completion_tokens": 11, "total_tokens": 19}


def chat_payload(stream):
    base = {"id": "c1", "created": 1, "model": MODEL, "system_fingerprint": "fp"}
    if not stream:
        return stub_http.json_reply({
            **base, "object": "chat.completion", "usage": USAGE,
            "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": ANSWER}}],
        })
    return stub_http.sse_reply([
        {**base, "object": "chat.completion.chunk",
         "choices": [{"index": 0, "delta": {"role": "assistant", "content": ANSWER[:7]}}]},
        {**base, "object": "chat.completion.chunk",
         "choices": [{"index": 0, "delta": {"role": "assistant", "content": ANSWER[7:]}, "finish_reason": "stop"}]},
    ])


def respond(method, url, body):
    assert method == "POST", (method, url)
    if url.endswith("/v1/chat/completions"):
        if str(body.get("model", "")).startswith("synthetic-error"):
            return stub_http.json_reply({"error": "Synthetic failure"}, status=400)
        return chat_payload(body.get("stream"))
    if url.startswith(TGI):
        if body.get("stream"):
            words = [ANSWER[:7], ANSWER[7:]]
            return stub_http.sse_reply([
                {"index": i, "token": {"id": i, "text": w, "logprob": 0.0, "special": False},
                 "generated_text": None, "details": None} for i, w in enumerate(words)
            ], done=False)
        return stub_http.json_reply([{"generated_text": ANSWER}])
    if url.startswith(EMBED):
        return stub_http.json_reply([[0.5, 0.25, 0.125]])
    raise AssertionError(f"Unexpected request {method} {url}")


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    stub_http.isolate(monkeypatch, "HF_")
    monkeypatch.setenv("HF_HUB_DISABLE_TELEMETRY", "1")
    stub_http.answer(monkeypatch, respond)


def instrumented():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    instrumentor = HuggingFaceInstrumentor()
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


def test_exact_page_snippets_export_to_loopback(monkeypatch):
    monkeypatch.setenv("HF_TOKEN", "hf_synthetic_token")
    monkeypatch.setenv("HF_MODEL", MODEL)
    with stub_http.otlp_receiver(monkeypatch) as exports:
        try:
            stub_http.run_page(PAGE, "```python")
        finally:
            HuggingFaceInstrumentor().uninstrument()
    stub_http.check_export_headers(exports)
    (resource, name, attributes, _status), = stub_http.exported_spans(exports)
    assert resource["project_name"] == "huggingface_project"
    assert name == "huggingface.chat_completion"
    assert attributes["gen_ai.span.kind"] == "LLM"
    assert attributes["gen_ai.provider.name"] == "huggingface"
    assert attributes["gen_ai.request.model"] == MODEL
    assert attributes["gen_ai.usage.input_tokens"] == 8
    assert attributes["gen_ai.usage.output_tokens"] == 11
    assert attributes["gen_ai.usage.total_tokens"] == 19
    assert "hf_synthetic_token" not in stub_http.text_values(attributes)


def test_documented_methods_and_span_kinds(traced):
    created_before = InferenceClient(api_key="hf_synthetic_token")
    created_before.chat.completions.create(model=MODEL, messages=[{"role": "user", "content": PROMPT}])
    InferenceClient(model=TGI, api_key="hf_synthetic_token").text_generation(PROMPT)
    InferenceClient(api_key="hf_synthetic_token").feature_extraction("transfer learning", model=EMBED)
    spans = traced.get_finished_spans()
    assert [(s.name, s.attributes["gen_ai.span.kind"]) for s in spans] == [
        ("huggingface.chat_completion", "LLM"),
        ("huggingface.text_generation", "LLM"),
        ("huggingface.feature_extraction", "EMBEDDING"),
    ]
    assert spans[1].attributes["gen_ai.request.model"] == TGI
    assert ANSWER in spans[1].attributes["output.value"]
    # The extractor writes the array's text, then overwrites it with a type note (last write wins).
    note = json.loads(spans[2].attributes["output.value"])
    assert note["type"] == "embedding" and "ndarray" in note["shape"]
    assert "0.5" not in spans[2].attributes["output.value"]
    assert "huggingface.embedding_dimensions" not in spans[2].attributes
    assert all(s.attributes["gen_ai.provider.name"] == "huggingface" for s in spans)


def test_client_created_before_instrument_is_traced():
    client = InferenceClient(api_key="hf_synthetic_token")
    exporter, provider, instrumentor = instrumented()
    try:
        client.chat_completion(model=MODEL, messages=[{"role": "user", "content": PROMPT}])
    finally:
        instrumentor.uninstrument()
        provider.shutdown()
    assert [s.name for s in exporter.get_finished_spans()] == ["huggingface.chat_completion"]


def test_async_client_methods(traced):
    async def run():
        client = AsyncInferenceClient(api_key="hf_synthetic_token")
        await client.chat_completion(model=MODEL, messages=[{"role": "user", "content": PROMPT}])
        await AsyncInferenceClient(model=TGI, api_key="hf_synthetic_token").text_generation(PROMPT)
        await client.feature_extraction("transfer learning", model=EMBED)

    asyncio.run(run())
    assert [s.name for s in traced.get_finished_spans()] == [
        "huggingface.chat_completion", "huggingface.text_generation", "huggingface.feature_extraction",
    ]


def test_sync_streams_record_text_and_end(traced):
    client = InferenceClient(api_key="hf_synthetic_token")
    chunks = client.chat_completion(model=MODEL, messages=[{"role": "user", "content": PROMPT}], stream=True)
    assert "".join(c.choices[0].delta.content or "" for c in chunks) == ANSWER
    tokens = InferenceClient(model=TGI, api_key="hf_synthetic_token").text_generation(PROMPT, stream=True)
    assert "".join(tokens) == ANSWER
    chat, text = traced.get_finished_spans()
    assert chat.name == "huggingface.chat_completion" and text.name == "huggingface.text_generation"
    for span in (chat, text):
        assert span.attributes["output.value"] == ANSWER
        assert span.status.status_code.name == "OK"
    assert "gen_ai.usage.input_tokens" not in chat.attributes


def test_async_stream_output_is_not_recorded(traced):
    async def run():
        client = AsyncInferenceClient(api_key="hf_synthetic_token")
        stream = await client.chat_completion(model=MODEL, messages=[{"role": "user", "content": PROMPT}],
                                              stream=True)
        return "".join([c.choices[0].delta.content or "" async for c in stream])

    assert asyncio.run(run()) == ANSWER
    (span,) = traced.get_finished_spans()
    assert ANSWER not in stub_http.text_values(dict(span.attributes))


def test_failed_call_is_an_error_span(traced):
    with pytest.raises(Exception):
        InferenceClient(api_key="hf_synthetic_token").chat_completion(
            model="synthetic-error", messages=[{"role": "user", "content": PROMPT}])
    (span,) = traced.get_finished_spans()
    assert span.status.status_code.name == "ERROR"


def test_hide_settings_remove_prompt_and_answer(monkeypatch):
    monkeypatch.setenv("FI_HIDE_INPUTS", "true")
    monkeypatch.setenv("FI_HIDE_OUTPUTS", "true")
    exporter, provider, instrumentor = instrumented()
    try:
        client = InferenceClient(api_key="hf_synthetic_token")
        client.chat_completion(model=MODEL, messages=[{"role": "user", "content": PROMPT}])
        list(client.chat_completion(model=MODEL, messages=[{"role": "user", "content": PROMPT}], stream=True))
    finally:
        instrumentor.uninstrument()
        provider.shutdown()
    plain, streamed = exporter.get_finished_spans()
    for span in (plain, streamed):
        values = stub_http.text_values(dict(span.attributes))
        assert PROMPT not in values and ANSWER not in values and ANSWER[:7] not in values
        assert span.attributes["gen_ai.provider.name"] == "huggingface"
        assert span.attributes["gen_ai.request.model"] == MODEL
    assert plain.attributes["gen_ai.usage.input_tokens"] == 8
