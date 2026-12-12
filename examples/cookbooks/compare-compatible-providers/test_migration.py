"""Check the cookbook's migration note against the released provider packages.

With traceAI-openai 0.1.16 and the 2026-11-19 provider releases installed together,
enabling a per-provider instrumentor next to OpenAIInstrumentor must still yield
exactly one span per call, labelled by API host. This module imports every
provider package directly, so a missing package fails instead of skipping.
"""

import json
import os
import socket
from importlib.metadata import version

import openai
import pytest
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from traceai_deepseek import DeepSeekInstrumentor
from traceai_fireworks import FireworksInstrumentor
from traceai_openai import OpenAIInstrumentor
from traceai_xai import XAIInstrumentor

try:
    from openai._base_client import httpx2 as httpx
except ImportError:
    from openai._base_client import httpx

BASE_URLS = {
    "deepseek": "https://api.deepseek.com",
    "fireworks": "https://api.fireworks.ai/inference/v1",
    "xai": "https://api.x.ai/v1",
}
HOSTS = {"api.deepseek.com", "api.fireworks.ai", "api.x.ai"}
LEGACY = (DeepSeekInstrumentor, FireworksInstrumentor, XAIInstrumentor)


@pytest.fixture(autouse=True)
def isolated_environment(monkeypatch):
    for name in list(os.environ):
        if name.startswith(("FI_", "OTEL_", "OPENAI_", "DEEPSEEK_", "FIREWORKS_", "XAI_")):
            monkeypatch.delenv(name)
    connect = socket.socket.connect

    def local_only(sock, address):
        if sock.family in (socket.AF_INET, socket.AF_INET6):
            assert address[0] in ("127.0.0.1", "::1"), (
                "Non-loopback network is forbidden"
            )
        return connect(sock, address)

    monkeypatch.setattr(socket.socket, "connect", local_only)


def respond(request):
    assert request.url.host in HOSTS
    body = json.loads(request.content)
    payload = {
        "id": "stub",
        "object": "chat.completion",
        "created": 1,
        "model": body["model"],
        "choices": [
            {
                "index": 0,
                "finish_reason": "stop",
                "message": {"role": "assistant", "content": "stub answer"},
            }
        ],
        "usage": {"prompt_tokens": 5, "completion_tokens": 7, "total_tokens": 12},
    }
    return httpx.Response(200, request=request, json=payload)


def test_released_versions_are_the_ones_the_page_names():
    assert version("traceAI-openai") == "0.1.16"
    assert version("traceAI-deepseek") == "0.1.4"
    assert version("traceAI-fireworks") == "0.1.4"
    assert version("traceAI-xai") == "0.1.3"


@pytest.mark.parametrize("shared_first", [True, False], ids=["shared-first", "legacy-first"])
def test_both_routes_enabled_yield_one_span_per_call(shared_first):
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    instrumentors = [OpenAIInstrumentor(), *(cls() for cls in LEGACY)]
    if not shared_first:
        instrumentors.reverse()
    try:
        for instrumentor in instrumentors:
            instrumentor.instrument(tracer_provider=provider)
        for label, base_url in BASE_URLS.items():
            with openai.OpenAI(
                api_key=f"synthetic-{label}-key",
                base_url=base_url,
                max_retries=0,
                http_client=httpx.Client(transport=httpx.MockTransport(respond)),
            ) as client:
                client.chat.completions.create(
                    model=f"stub-{label}-model",
                    messages=[{"role": "user", "content": "What is 15% of 240?"}],
                )
        spans = exporter.get_finished_spans()
        assert len(spans) == len(BASE_URLS), [
            (span.name, dict(span.attributes)) for span in spans
        ]
        assert sorted(span.attributes.get("gen_ai.provider.name") for span in spans) == sorted(
            BASE_URLS
        ), [(span.name, dict(span.attributes)) for span in spans]
    finally:
        for instrumentor in instrumentors:
            instrumentor.uninstrument()
        provider.shutdown()
