"""Exercise the native Together section of the Together AI guide without vendor credentials or calls."""

import asyncio
import gc

import pytest
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from together import AsyncTogether, Together
from traceai_together import TogetherInstrumentor

import stub_http

PAGE = "src/pages/docs/integrations/traceai/togetherai.mdx"
SECTION = "## Trace the native Together client"
MODEL = "openai/gpt-oss-120b"
PROMPT = "Tell me the top 3 things to do in San Francisco"
ANSWER = "Visit Golden Gate Park, Alcatraz and the Ferry Building."
USAGE = {"prompt_tokens": 12, "completion_tokens": 14, "total_tokens": 26}


def respond(method, url, body):
    assert method == "POST", (method, url)
    if body.get("model") == "synthetic-error":
        return stub_http.json_reply({"error": {"message": "Synthetic failure"}}, status=400)
    base = {"id": "t1", "created": 1, "model": body["model"]}
    if url.endswith("/embeddings"):
        return stub_http.json_reply({"object": "list", "model": body["model"], "usage": {"prompt_tokens": 3, "total_tokens": 3},
                                     "data": [{"object": "embedding", "index": 0, "embedding": [0.5, 0.25]}]})
    chat = url.endswith("/chat/completions")
    assert chat or url.endswith("/completions"), url
    if body.get("stream"):
        def choice(text, last=False):
            item = {"index": 0, "delta": {"role": "assistant", "content": text}} if chat else {"index": 0, "text": text}
            return {**item, **({"finish_reason": "stop"} if last else {})}
        kind = "chat.completion.chunk" if chat else "text_completion"
        return stub_http.sse_reply([
            {**base, "object": kind, "choices": [choice(ANSWER[:10])]},
            {**base, "object": kind, "choices": [choice(ANSWER[10:], last=True)], "usage": USAGE},
        ])
    if chat:
        choice = {"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": ANSWER}}
    else:
        choice = {"index": 0, "finish_reason": "stop", "text": ANSWER}
    return stub_http.json_reply({**base, "object": "chat.completion" if chat else "text_completion",
                                 "choices": [choice], "usage": USAGE})


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    stub_http.isolate(monkeypatch, "TOGETHER_")
    stub_http.answer(monkeypatch, respond)


def instrumented():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    instrumentor = TogetherInstrumentor()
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


def native_blocks(opener):
    section = stub_http.page_text(PAGE).split(SECTION, 1)[1].split("\n## ", 1)[0]
    return stub_http.re.findall(r"^" + stub_http.re.escape(opener) + r"\n(.*?)^```", section,
                                stub_http.re.DOTALL | stub_http.re.MULTILINE)


def test_native_section_install_line():
    (command,) = native_blocks('```bash title="Install"')
    assert command.strip() == 'pip install "traceAI-together>=0.1.3" together'


def test_exact_native_snippet_exports_to_loopback(monkeypatch):
    monkeypatch.setenv("TOGETHER_API_KEY", "synthetic-together-key")
    (code,) = native_blocks('```python title="together_native.py"')
    with stub_http.otlp_receiver(monkeypatch) as exports:
        try:
            # Execute the version-controlled guide under loopback-only networking.
            exec(compile(code, PAGE, "exec"), {})  # noqa: S102
        finally:
            TogetherInstrumentor().uninstrument()
    stub_http.check_export_headers(exports)
    (resource, name, attributes, _status), = stub_http.exported_spans(exports)
    assert resource["project_name"] == "togetherai_native_project"
    assert name == "together.chat.completions"
    assert attributes["gen_ai.span.kind"] == "LLM"
    assert attributes["gen_ai.provider.name"] == "together"
    assert attributes["gen_ai.usage.input_tokens"] == 12
    assert attributes["gen_ai.usage.output_tokens"] == 14
    assert "synthetic-together-key" not in stub_http.text_values(attributes)


@pytest.mark.parametrize("asynchronous", [False, True])
def test_documented_methods_and_span_kinds(traced, asynchronous):
    messages = [{"role": "user", "content": PROMPT}]

    async def run_async():
        client = AsyncTogether(api_key="synthetic-together-key", max_retries=0)
        await client.chat.completions.create(model=MODEL, messages=messages)
        await client.completions.create(model=MODEL, prompt=PROMPT)
        await client.embeddings.create(model="synthetic-embed", input=PROMPT)

    if asynchronous:
        asyncio.run(run_async())
    else:
        client = Together(api_key="synthetic-together-key", max_retries=0)
        client.chat.completions.create(model=MODEL, messages=messages)
        client.completions.create(model=MODEL, prompt=PROMPT)
        client.embeddings.create(model="synthetic-embed", input=PROMPT)
    spans = traced.get_finished_spans()
    assert [(s.name, s.attributes["gen_ai.span.kind"]) for s in spans] == [
        ("together.chat.completions", "LLM"),
        ("together.completions", "LLM"),
        ("together.embeddings", "EMBEDDING"),
    ]
    assert all(s.attributes["gen_ai.provider.name"] == "together" for s in spans)
    assert spans[0].attributes["gen_ai.usage.total_tokens"] == 26


def test_stream_keeps_sdk_behaviour_and_ends_once(traced):
    client = Together(api_key="synthetic-together-key", max_retries=0)
    messages = [{"role": "user", "content": PROMPT}]

    stream = client.chat.completions.create(model=MODEL, messages=messages, stream=True)
    assert "".join(c.choices[0].delta.content or "" for c in stream) == ANSWER

    with client.chat.completions.create(model=MODEL, messages=messages, stream=True) as stream:
        next(iter(stream))

    stream = client.chat.completions.create(model=MODEL, messages=messages, stream=True)
    next(iter(stream))
    stream.close()

    for chunk in client.chat.completions.create(model=MODEL, messages=messages, stream=True):
        break
    gc.collect()

    spans = traced.get_finished_spans()
    assert len(spans) == 4
    assert [bool(s.attributes.get("together.stream.incomplete")) for s in spans] == [False, True, True, True]
    assert ANSWER in spans[0].attributes["output.value"]


def test_failed_call_is_an_error_span(traced):
    with pytest.raises(Exception):
        Together(api_key="synthetic-together-key", max_retries=0).chat.completions.create(
            model="synthetic-error", messages=[{"role": "user", "content": PROMPT}])
    (span,) = traced.get_finished_spans()
    assert span.status.status_code.name == "ERROR"


def test_hide_settings_remove_prompt_and_answer(monkeypatch):
    monkeypatch.setenv("FI_HIDE_INPUTS", "true")
    monkeypatch.setenv("FI_HIDE_OUTPUTS", "true")
    exporter, provider, instrumentor = instrumented()
    try:
        client = Together(api_key="synthetic-together-key", max_retries=0)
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
        assert PROMPT not in values and ANSWER not in values and ANSWER[:10] not in values
        assert span.attributes["gen_ai.provider.name"] == "together"
        assert span.attributes["gen_ai.request.model"] == MODEL
        assert span.attributes["gen_ai.usage.input_tokens"] == 12
