"""Run the watsonx.ai page's Python block against synthetic IBM Cloud responses.

The real ibm-watsonx-ai SDK builds every request; its httpx clients are answered
in-process, as in the traceAI-watsonx package tests. The Future AGI exporter sends
OTLP to a loopback receiver. No IBM or Future AGI account is used and no other
network is reached.

``requests`` is deliberately not patched: the exporter refuses to send Future AGI
keys over plain http (the loopback receiver) when a routing function of
``requests`` is replaced. The 1.x SDK releases the page installs send with httpx;
the loopback-only socket guard and the workflow's network namespace catch any
request that bypasses httpx.
"""

import base64
import gzip
import json
import os
import re
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import httpx
import pytest
from opentelemetry.proto.collector.trace.v1.trace_service_pb2 import (
    ExportTraceServiceRequest,
)

PAGE = Path(__file__).resolve().parents[3] / "src/pages/docs/integrations/providers/watsonx.mdx"
INSTALL = 'pip install traceAI-watsonx==0.1.0 "ibm-watsonx-ai>=1.3.0,<2"'
LLM = "ibm/granite-3-8b-instruct"
API_KEY = "synthetic-ibm-api-key"


# A synthetic IAM access token. The SDK reads the expiry ("exp", year 2100) from the
# payload with the standard base64 alphabet, so neither part contains "+", "/", "-" or "_".
HEADER = {"alg": "RS256", "typ": "JWT"}
CLAIMS = {"iat": 1764633600, "exp": 4102444800, "iam_id": "iam-synthetic", "sub": "synthetic", "account": {"bss": "synthetic"}}
TOKEN = ".".join(
    base64.b64encode(json.dumps(part).encode()).decode().rstrip("=") for part in (HEADER, CLAIMS)
) + ".c3ludGhldGlj"


class Wire:
    """Synthetic IBM Cloud IAM and watsonx.ai responses, recorded per request."""

    def __init__(self):
        self.urls = []
        self.token = TOKEN

    def __call__(self, request):
        url = str(request.url).split("?")[0]
        self.urls.append(url)
        if url.endswith("/identity/token"):
            now = int(time.time())
            return httpx.Response(200, json={
                "access_token": self.token, "refresh_token": "not_supported", "token_type": "Bearer",
                "expires_in": 3600, "expiration": now + 3600, "scope": "ibm openid",
            })
        if "/v2/projects/" in url:
            return httpx.Response(200, json={"entity": {"storage": {"type": "bmcos_object_storage"}}, "metadata": {"guid": "p"}})
        if url.endswith("foundation_model_specs"):
            return httpx.Response(200, json={"resources": [
                {"model_id": LLM, "functions": [{"id": "text_generation"}, {"id": "text_chat"}]},
            ]})
        if url.endswith("text/chat"):
            return httpx.Response(200, json={
                "id": "chat-synthetic", "model_id": LLM,
                "choices": [{"index": 0, "message": {"role": "assistant", "content": "Tokyo"}, "finish_reason": "stop"}],
                "usage": {"prompt_tokens": 4, "completion_tokens": 2, "total_tokens": 6},
            })
        return httpx.Response(404, json={"errors": [{"code": "not_found", "message": url}]})


@pytest.fixture
def wire(monkeypatch):
    wire = Wire()
    for cls in (httpx.Client, httpx.AsyncClient):
        original = cls.__init__

        def init(self, *args, __original=original, **kwargs):
            kwargs["transport"] = httpx.MockTransport(wire)
            __original(self, *args, **kwargs)

        monkeypatch.setattr(cls, "__init__", init)

    return wire


@pytest.fixture
def receiver():
    exports = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            raw = self.rfile.read(int(self.headers["content-length"]))
            if self.headers.get("content-encoding") == "gzip":
                raw = gzip.decompress(raw)
            headers = {k.lower(): v for k, v in self.headers.items()}
            exports.append((self.path, headers, ExportTraceServiceRequest.FromString(raw)))
            self.send_response(200)
            self.send_header("Content-Type", "application/x-protobuf")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    server.url = f"http://127.0.0.1:{server.server_port}"
    server.exports = exports
    yield server
    server.shutdown()
    server.server_close()
    thread.join(timeout=5)


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    for name in list(os.environ):
        if name.startswith(("FI_", "OTEL_", "WATSONX_", "WX_")):
            monkeypatch.delenv(name)
    monkeypatch.setenv("NO_PROXY", "127.0.0.1,localhost")
    connect = socket.socket.connect

    def loopback_only(sock, address):
        if sock.family in (socket.AF_INET, socket.AF_INET6):
            assert address[0] in ("127.0.0.1", "::1"), f"non-loopback connection to {address}"
        return connect(sock, address)

    monkeypatch.setattr(socket.socket, "connect", loopback_only)


def python_block():
    blocks = re.findall(r"```python\n(.*?)```", PAGE.read_text(), re.DOTALL)
    assert len(blocks) == 1, "the page should have exactly one Python block"
    return blocks[0]


def test_page_install_command():
    assert INSTALL in PAGE.read_text()


def test_page_block_traces_the_chat_call(monkeypatch, wire, receiver, capsys):
    monkeypatch.setenv("WATSONX_APIKEY", API_KEY)
    monkeypatch.setenv("WATSONX_URL", "https://us-south.ml.cloud.ibm.com")
    monkeypatch.setenv("WATSONX_PROJECT_ID", "p")
    monkeypatch.setenv("FI_API_KEY", "synthetic-fi-api-key")
    monkeypatch.setenv("FI_SECRET_KEY", "synthetic-fi-secret-key")
    monkeypatch.setenv("FI_BASE_URL", receiver.url)

    namespace = {}
    try:
        exec(compile(python_block(), str(PAGE), "exec"), namespace)  # noqa: S102
    finally:
        if "trace_provider" in namespace:
            namespace["trace_provider"].shutdown()
        from traceai_watsonx import WatsonxInstrumentor

        WatsonxInstrumentor().uninstrument()

    assert "Tokyo" in capsys.readouterr().out, wire.urls
    assert any(url.endswith("text/chat") for url in wire.urls), wire.urls

    assert receiver.exports, "nothing was exported"
    spans = []
    for path, headers, message in receiver.exports:
        assert path == "/tracer/v1/traces"
        assert headers["x-api-key"] == "synthetic-fi-api-key"
        assert headers["x-secret-key"] == "synthetic-fi-secret-key"
        for resource_spans in message.resource_spans:
            resource = {a.key: a.value.string_value for a in resource_spans.resource.attributes}
            assert resource["project_name"] == "watsonx-app"
            for scope in resource_spans.scope_spans:
                spans.extend(scope.spans)
    (span,) = spans
    assert span.name == "watsonx.chat"
    attrs = {a.key: a.value for a in span.attributes}
    assert attrs["gen_ai.span.kind"].string_value == "LLM"
    assert attrs["gen_ai.provider.name"].string_value == "ibm.watsonx.ai"
    assert attrs["gen_ai.request.model"].string_value == LLM
    assert "What is the capital of Japan?" in attrs["input.value"].string_value
    assert "Tokyo" in attrs["output.value"].string_value
    assert attrs["gen_ai.usage.input_tokens"].int_value == 4
    assert attrs["gen_ai.usage.output_tokens"].int_value == 2

    exported = "".join(str(message) for _, _, message in receiver.exports)
    for secret in (API_KEY, wire.token, "synthetic-fi-api-key", "synthetic-fi-secret-key"):
        assert secret not in exported
