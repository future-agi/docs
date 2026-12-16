"""Exercise the published Cohere guide (Python) without vendor credentials or calls."""

import asyncio
import inspect
import os

import cohere
import pytest
import wrapt
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from traceai_cohere import CohereInstrumentor

import stub_http

PAGE = "src/pages/docs/integrations/providers/cohere.mdx"
MODEL = "synthetic-command-model"
PROMPT = "Explain semantic search in one sentence."
ANSWER = "Semantic search matches meaning, not only words."
META = {"billed_units": {"input_tokens": 7, "output_tokens": 9}, "tokens": {"input_tokens": 7, "output_tokens": 9}}


def respond(method, url, body):
    assert url.startswith("https://") and "/v1/" in url, url
    if body.get("model") == "synthetic-error":
        return stub_http.json_reply({"message": "Synthetic failure"}, status=400)
    if url.endswith("/v1/chat"):
        final = {"text": ANSWER, "generation_id": "g1", "finish_reason": "COMPLETE", "meta": META}
        if body.get("stream"):
            events = [
                {"event_type": "stream-start", "generation_id": "g1", "is_finished": False},
                {"event_type": "text-generation", "text": ANSWER[:9], "is_finished": False},
                {"event_type": "text-generation", "text": ANSWER[9:], "is_finished": False},
                {"event_type": "stream-end", "finish_reason": "COMPLETE", "is_finished": True, "response": final},
            ]
            text = "".join(stub_http.json.dumps(event) + "\n" for event in events)
            return 200, {"content-type": "application/stream+json"}, text.encode()
        return stub_http.json_reply(final)
    if url.endswith("/v1/embed"):
        return stub_http.json_reply({
            "id": "e1", "response_type": "embeddings_floats", "texts": body["texts"],
            "embeddings": [[0.5, 0.25, 0.125] for _ in body["texts"]],
            "meta": {"billed_units": {"input_tokens": 4}},
        })
    if url.endswith("/v1/rerank"):
        return stub_http.json_reply({
            "id": "r1", "results": [{"index": 1, "relevance_score": 0.75}],
            "meta": {"billed_units": {"search_units": 1}},
        })
    raise AssertionError(f"Unexpected request {method} {url}")


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    stub_http.isolate(monkeypatch, "CO_", "COHERE_")
    stub_http.answer(monkeypatch, respond)


@pytest.fixture
def traced():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    instrumentor = CohereInstrumentor()
    instrumentor.instrument(tracer_provider=provider)
    try:
        yield exporter
    finally:
        instrumentor.uninstrument()
        provider.shutdown()


def test_exact_page_snippets_export_to_loopback(monkeypatch):
    monkeypatch.setenv("COHERE_API_KEY", "synthetic-cohere-key")
    monkeypatch.setenv("COHERE_MODEL", MODEL)
    with stub_http.otlp_receiver(monkeypatch) as exports:
        try:
            stub_http.run_page(PAGE, "```python Python")
        finally:
            CohereInstrumentor().uninstrument()
    stub_http.check_export_headers(exports)
    (resource, name, attributes, _status), = stub_http.exported_spans(exports)
    assert resource["project_name"] == "cohere_project"
    assert name == "cohere.chat"
    assert attributes["gen_ai.provider.name"] == "cohere"
    assert attributes["gen_ai.request.model"] == MODEL
    assert attributes["gen_ai.usage.input_tokens"] == 7
    assert attributes["gen_ai.usage.output_tokens"] == 9
    assert "synthetic-cohere-key" not in stub_http.text_values(attributes)


@pytest.mark.parametrize("asynchronous", [False, True])
def test_each_documented_method_has_its_span(traced, asynchronous):
    async def run_async():
        client = cohere.AsyncClient(api_key="synthetic-cohere-key")
        await client.chat(model=MODEL, message=PROMPT)
        assert "".join([e.text async for e in client.chat_stream(model=MODEL, message=PROMPT)
                        if e.event_type == "text-generation"]) == ANSWER
        await client.embed(model="synthetic-embed", texts=["a", "b"], input_type="search_document")
        await client.rerank(model="synthetic-rerank", query="capital", documents=["x", "y"], top_n=1)

    if asynchronous:
        asyncio.run(run_async())
    else:
        client = cohere.Client(api_key="synthetic-cohere-key")
        client.chat(model=MODEL, message=PROMPT)
        assert "".join(e.text for e in client.chat_stream(model=MODEL, message=PROMPT)
                       if e.event_type == "text-generation") == ANSWER
        client.embed(model="synthetic-embed", texts=["a", "b"], input_type="search_document")
        client.rerank(model="synthetic-rerank", query="capital", documents=["x", "y"], top_n=1)
    spans = {span.name: span for span in traced.get_finished_spans()}
    assert sorted(spans) == ["cohere.chat", "cohere.chat_stream", "cohere.embed", "cohere.rerank"]
    kinds = {name: span.attributes["gen_ai.span.kind"] for name, span in spans.items()}
    assert kinds == {"cohere.chat": "LLM", "cohere.chat_stream": "LLM",
                     "cohere.embed": "EMBEDDING", "cohere.rerank": "RERANKER"}
    assert all(span.attributes["gen_ai.provider.name"] == "cohere" for span in spans.values())
    assert spans["cohere.chat"].attributes["gen_ai.usage.input_tokens"] == 7
    assert spans["cohere.chat_stream"].attributes["gen_ai.usage.output_tokens"] == 9
    embed = spans["cohere.embed"].attributes
    assert embed["gen_ai.usage.input_tokens"] == 4
    assert embed["cohere.texts_count"] == 2
    assert embed["cohere.embeddings_count"] == 2
    assert embed["cohere.embedding_dimensions"] == 3
    rerank = spans["cohere.rerank"].attributes
    assert rerank["cohere.search_units"] == 1
    assert rerank["cohere.rerank.0.index"] == 1
    assert rerank["cohere.rerank.0.relevance_score"] == 0.75


def test_client_created_before_instrument_is_not_traced():
    client = cohere.Client(api_key="synthetic-cohere-key")
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    instrumentor = CohereInstrumentor()
    instrumentor.instrument(tracer_provider=provider)
    try:
        client.chat(model=MODEL, message=PROMPT)
        cohere.Client(api_key="synthetic-cohere-key").chat(model=MODEL, message=PROMPT)
    finally:
        instrumentor.uninstrument()
        provider.shutdown()
    # Only the client created after instrument() produces a span.
    assert [span.name for span in exporter.get_finished_spans()] == ["cohere.chat"]


def test_v2_clients_are_not_patched(traced):
    for name in ("ClientV2", "AsyncClientV2"):
        cls = getattr(cohere, name, None)
        if cls is None:
            continue
        for method in ("chat", "chat_stream", "embed", "rerank"):
            assert not isinstance(inspect.getattr_static(cls, method), wrapt.ObjectProxy), (name, method)
    assert isinstance(inspect.getattr_static(cohere.Client, "chat"), wrapt.ObjectProxy)


def test_failed_call_is_an_error_span(traced):
    with pytest.raises(Exception):
        cohere.Client(api_key="synthetic-cohere-key").chat(model="synthetic-error", message=PROMPT)
    (span,) = traced.get_finished_spans()
    assert span.status.status_code.name == "ERROR"


def test_hide_settings_remove_prompt_and_answer(monkeypatch):
    monkeypatch.setenv("FI_HIDE_INPUTS", "true")
    monkeypatch.setenv("FI_HIDE_OUTPUTS", "true")
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    instrumentor = CohereInstrumentor()
    instrumentor.instrument(tracer_provider=provider)
    try:
        client = cohere.Client(api_key="synthetic-cohere-key")
        client.chat(model=MODEL, message=PROMPT)
        list(client.chat_stream(model=MODEL, message=PROMPT))
    finally:
        instrumentor.uninstrument()
        provider.shutdown()
    spans = exporter.get_finished_spans()
    assert len(spans) == 2
    for span in spans:
        values = stub_http.text_values(dict(span.attributes))
        assert PROMPT not in values and ANSWER not in values and ANSWER[:9] not in values
        assert span.attributes["gen_ai.request.model"] == MODEL
        assert span.attributes["gen_ai.usage.input_tokens"] == 7
