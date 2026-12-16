"""Exercise the provider-comparison cookbook without vendor credentials or calls.

Provider attribution keys on the real API host of each client's base_url, and a
loopback server is labelled "openai" by design. So the provider requests are
answered in-process at the HTTP client boundary, keeping the documented hosts
intact, and only the trace export goes to a loopback OTLP receiver.
"""

import gzip
import json
import os
import re
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import openai
import pytest
from opentelemetry.proto.collector.trace.v1.trace_service_pb2 import (
    ExportTraceServiceRequest,
)
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from traceai_openai import OpenAIInstrumentor, set_client_provider
from traceai_openai._providers import provider_from_host

# Use the HTTP module imported by the OpenAI SDK itself.
try:
    from openai._base_client import httpx2 as httpx
except ImportError:
    from openai._base_client import httpx

PAGE = (
    Path(__file__).resolve().parents[3]
    / "src/pages/docs/cookbook/quickstart/compare-compatible-providers.mdx"
)

# Documented base_url -> (API host, provider label, request path, key variable, model variable)
PROVIDERS = {
    "https://api.deepseek.com": (
        "api.deepseek.com",
        "deepseek",
        "/chat/completions",
        "DEEPSEEK_API_KEY",
        "DEEPSEEK_MODEL",
    ),
    "https://api.fireworks.ai/inference/v1": (
        "api.fireworks.ai",
        "fireworks",
        "/inference/v1/chat/completions",
        "FIREWORKS_API_KEY",
        "FIREWORKS_MODEL",
    ),
    "https://api.x.ai/v1": (
        "api.x.ai",
        "xai",
        "/v1/chat/completions",
        "XAI_API_KEY",
        "XAI_MODEL",
    ),
}
BY_HOST = {host: (label, path) for host, label, path, _, _ in PROVIDERS.values()}
PROMPTS = [
    "What is 15% of 240?",
    "Suggest two names for a weather app.",
    "Explain prompt caching in one sentence.",
]
RUN_TAG = "comparison-run-1"
FI_KEYS = ("synthetic-fi-api-key", "synthetic-fi-secret-key")


def key_for(label):
    return f"synthetic-{label}-key"


def model_for(label):
    return f"stub-{label}-model"


@pytest.fixture(autouse=True)
def isolated_environment(monkeypatch):
    for name in list(os.environ):
        if name.startswith(
            ("FI_", "OTEL_", "OPENAI_", "DEEPSEEK_", "FIREWORKS_", "XAI_")
        ):
            monkeypatch.delenv(name)
    monkeypatch.setenv("NO_PROXY", "127.0.0.1,localhost")
    connect = socket.socket.connect

    def local_only(sock, address):
        if sock.family in (socket.AF_INET, socket.AF_INET6):
            assert address[0] in ("127.0.0.1", "::1"), (
                "Non-loopback network is forbidden"
            )
        return connect(sock, address)

    monkeypatch.setattr(socket.socket, "connect", local_only)


def respond(request):
    """Answer a Chat Completions request the way an OpenAI-compatible host does."""
    label, path = BY_HOST[request.url.host]
    assert request.url.path == path, "The documented base_url must be used verbatim"
    assert request.headers["authorization"] == f"Bearer {key_for(label)}"
    body = json.loads(request.content)
    if body["model"] == "synthetic-error":
        return httpx.Response(
            400,
            request=request,
            json={"error": {"message": "Synthetic failure", "type": "invalid_request_error"}},
        )
    assert body["model"] == model_for(label)
    (message,) = body["messages"]
    payload = {
        "id": f"stub-{label}",
        "object": "chat.completion",
        "created": 1,
        "model": body["model"],
        "choices": [
            {
                "index": 0,
                "finish_reason": "stop",
                "message": {
                    "role": "assistant",
                    "content": f"{label} answers: {message['content']}",
                },
            }
        ],
        "usage": {"prompt_tokens": 5, "completion_tokens": 7, "total_tokens": 12},
    }
    return httpx.Response(200, request=request, json=payload)


def route_stub_hosts(monkeypatch, extra=None):
    """Answer the documented hosts in-process; leave every other request alone."""
    original = httpx.Client.send

    def send(self, request, **kwargs):
        if request.url.host in BY_HOST:
            return respond(request)
        if extra is not None and request.url.host in extra:
            return extra[request.url.host](request)
        return original(self, request, **kwargs)

    monkeypatch.setattr(httpx.Client, "send", send)


def python_blocks(text):
    return re.findall(r"```python\n(.*?)```", text, re.DOTALL)


def attribute_value(any_value):
    kind = any_value.WhichOneof("value")
    if kind == "array_value":
        return [attribute_value(item) for item in any_value.array_value.values]
    return getattr(any_value, kind) if kind else None


@pytest.fixture
def traced():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    instrumentor = OpenAIInstrumentor()
    instrumentor.instrument(tracer_provider=provider)
    try:
        yield exporter
    finally:
        instrumentor.uninstrument()
        provider.shutdown()


@pytest.mark.parametrize(
    "base_url, expected",
    [(url, label) for url, (_, label, _, _, _) in PROVIDERS.items()]
    + [
        ("http://127.0.0.1:8000/v1", "openai"),
        ("http://localhost:8000/v1", "openai"),
        ("https://api.deepseek.com.example.net/v1", "openai"),
    ],
)
def test_host_mapping_matches_the_published_table(base_url, expected):
    assert provider_from_host(httpx.URL(base_url).host) == expected
    if expected != "openai":
        host = httpx.URL(base_url).host
        assert f"| `{base_url}` | `{host}` | `{expected}` |" in PAGE.read_text()


@pytest.mark.parametrize("base_url", list(PROVIDERS))
def test_failed_call_keeps_the_provider_label(monkeypatch, traced, base_url):
    route_stub_hosts(monkeypatch)
    _, label, _, _, _ = PROVIDERS[base_url]
    with openai.OpenAI(api_key=key_for(label), base_url=base_url, max_retries=0) as client:
        with pytest.raises(openai.BadRequestError):
            client.chat.completions.create(
                model="synthetic-error",
                messages=[{"role": "user", "content": PROMPTS[0]}],
            )
    (span,) = traced.get_finished_spans()
    assert span.attributes["gen_ai.provider.name"] == label
    assert span.status.status_code.name == "ERROR"


def test_unlisted_host_override_from_the_page(monkeypatch, traced):
    def local_server(request):
        payload = {
            "id": "stub-local",
            "object": "chat.completion",
            "created": 1,
            "model": "stub-local-model",
            "choices": [
                {
                    "index": 0,
                    "finish_reason": "stop",
                    "message": {"role": "assistant", "content": "local answer"},
                }
            ],
        }
        return httpx.Response(200, request=request, json=payload)

    route_stub_hosts(monkeypatch, extra={"localhost": local_server})
    section = PAGE.read_text().split("## Label a host that is not on the list")[1]
    (snippet,) = python_blocks(section.split("\n## ")[0])
    namespace = {}
    exec(compile(snippet, str(PAGE), "exec"), namespace)  # noqa: S102
    local = namespace["local"]
    try:

        def call():
            local.chat.completions.create(
                model="stub-local-model",
                messages=[{"role": "user", "content": PROMPTS[0]}],
            )

        call()
        set_client_provider(local, provider=None)
        call()
        with pytest.raises(ValueError):
            set_client_provider(local, provider="http://localhost:8000")
    finally:
        local.close()
    labels = [span.attributes["gen_ai.provider.name"] for span in traced.get_finished_spans()]
    assert labels == ["vllm", "openai"]


def test_page_install_commands_name_the_released_packages():
    page = PAGE.read_text()
    assert (
        'pip install --upgrade "traceAI-openai>=0.1.16" '
        '"fi-instrumentation-otel>=1.5.2" "openai>=1.69.0"'
    ) in page
    assert (
        'pip install --upgrade "traceAI-openai>=0.1.16" "traceAI-deepseek>=0.1.4" '
        '"traceAI-fireworks>=0.1.4" "traceAI-xai>=0.1.3"'
    ) in page


@pytest.mark.parametrize("compression", ["none", "gzip"])
def test_tutorial_exports_one_labelled_span_per_call(monkeypatch, compression):
    exports = []

    class Receiver(BaseHTTPRequestHandler):
        def do_POST(self):
            raw = self.rfile.read(int(self.headers["content-length"]))
            if self.headers.get("content-encoding") == "gzip":
                raw = gzip.decompress(raw)
            exports.append(
                (self.path, dict(self.headers), ExportTraceServiceRequest.FromString(raw))
            )
            self.send_response(200)
            self.send_header("content-type", "application/x-protobuf")
            self.end_headers()

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Receiver)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    monkeypatch.setenv("FI_BASE_URL", f"http://127.0.0.1:{server.server_port}")
    monkeypatch.setenv("FI_API_KEY", FI_KEYS[0])
    monkeypatch.setenv("FI_SECRET_KEY", FI_KEYS[1])
    monkeypatch.setenv("OTEL_EXPORTER_OTLP_TRACES_COMPRESSION", compression)
    for _, label, _, key_var, model_var in PROVIDERS.values():
        monkeypatch.setenv(key_var, key_for(label))
        monkeypatch.setenv(model_var, model_for(label))
    route_stub_hosts(monkeypatch)

    tutorial = PAGE.read_text().split("<Steps>")[1].split("</Steps>")[0]
    blocks = python_blocks(tutorial)
    assert len(blocks) == 3, "The tutorial's Python listings changed; update this test"
    namespace = {}
    try:
        # Execute the version-controlled tutorial under loopback-only networking.
        exec(compile("\n".join(blocks), str(PAGE), "exec"), namespace)  # noqa: S102
    finally:
        OpenAIInstrumentor().uninstrument()
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)

    labels = [label for _, label, _, _, _ in PROVIDERS.values()]
    results = namespace["results"]
    assert [(row["provider"], row["prompt"]) for row in results] == [
        (label, prompt) for label in labels for prompt in PROMPTS
    ]
    assert all(row["total_tokens"] == 12 for row in results)
    assert all(row["answer"] == f"{row['provider']} answers: {row['prompt']}" for row in results)

    assert exports, "No trace export reached the loopback receiver"
    spans = []
    for path, headers, message in exports:
        headers = {key.lower(): value for key, value in headers.items()}
        assert path == "/tracer/v1/traces"
        assert headers["content-type"] == "application/x-protobuf"
        assert headers.get("content-encoding") == (
            "gzip" if compression == "gzip" else None
        )
        assert headers["x-api-key"] == FI_KEYS[0]
        assert headers["x-secret-key"] == FI_KEYS[1]
        serialized = str(message)
        for credential in [*FI_KEYS, *(key_for(label) for label in labels)]:
            assert credential not in serialized
        for resource_spans in message.resource_spans:
            resource = {
                item.key: attribute_value(item.value)
                for item in resource_spans.resource.attributes
            }
            assert resource["project_name"] == "provider-comparison"
            for scope in resource_spans.scope_spans:
                spans.extend(scope.spans)

    # One span per call: nine calls, nine root spans, nine traces.
    assert len(spans) == len(labels) * len(PROMPTS)
    assert len({span.trace_id for span in spans}) == len(spans)
    seen = []
    for span in spans:
        assert not span.parent_span_id
        attrs = {item.key: attribute_value(item.value) for item in span.attributes}
        label = attrs["gen_ai.provider.name"]
        assert attrs["gen_ai.request.model"] == model_for(label)
        assert attrs["tag.tags"] == [RUN_TAG]
        seen.append(label)
    assert sorted(seen) == sorted(label for label in labels for _ in PROMPTS)
