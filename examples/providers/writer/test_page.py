"""Run the Writer page's Python block with the Writer HTTP API answered in-process.

The real Writer SDK builds and sends the request; only the transport's ``send``
is answered locally. The Future AGI exporter sends OTLP to a loopback receiver.
No Writer or Future AGI account is used and no other network is reached.
"""

import gzip
import json
import os
import re
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from opentelemetry.proto.collector.trace.v1.trace_service_pb2 import (
    ExportTraceServiceRequest,
)

# Use the HTTP module the installed SDK is built on.
try:
    from writerai._base_client import httpx2 as httpx
except ImportError:
    from writerai._base_client import httpx

PAGE = Path(__file__).resolve().parents[3] / "src/pages/docs/integrations/providers/writer.mdx"
INSTALL = 'pip install traceAI-writer==0.1.0 "writer-sdk>=2.0.0,<4"'
ANSWER = {
    "id": "chat-synthetic",
    "object": "chat.completion",
    "created": 1,
    "model": "palmyra-x5",
    "choices": [
        {
            "index": 0,
            "finish_reason": "stop",
            "message": {"role": "assistant", "content": "Paris is the capital of France."},
        }
    ],
    "usage": {"prompt_tokens": 9, "completion_tokens": 7, "total_tokens": 16},
}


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
        if name.startswith(("FI_", "OTEL_", "WRITER_")):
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


def test_page_block_traces_the_chat_call(monkeypatch, receiver, capsys):
    sent = []

    def respond(self, request, **kwargs):
        sent.append(request)
        return httpx.Response(200, request=request, json=ANSWER)

    monkeypatch.setattr(httpx.Client, "send", respond)
    monkeypatch.setenv("WRITER_API_KEY", "synthetic-writer-key")
    monkeypatch.setenv("FI_API_KEY", "synthetic-fi-api-key")
    monkeypatch.setenv("FI_SECRET_KEY", "synthetic-fi-secret-key")
    monkeypatch.setenv("FI_BASE_URL", receiver.url)

    namespace = {}
    try:
        exec(compile(python_block(), str(PAGE), "exec"), namespace)  # noqa: S102
    finally:
        if "client" in namespace:
            namespace["client"].close()
        if "trace_provider" in namespace:
            namespace["trace_provider"].shutdown()
        from traceai_writer import WriterInstrumentor

        WriterInstrumentor().uninstrument()

    assert "Paris is the capital of France." in capsys.readouterr().out
    (request,) = sent
    assert request.url.path.endswith("/chat")
    assert request.headers["authorization"] == "Bearer synthetic-writer-key"
    assert json.loads(request.content)["model"] == "palmyra-x5"

    assert receiver.exports, "nothing was exported"
    spans = []
    for path, headers, message in receiver.exports:
        assert path == "/tracer/v1/traces"
        assert headers["x-api-key"] == "synthetic-fi-api-key"
        assert headers["x-secret-key"] == "synthetic-fi-secret-key"
        for resource_spans in message.resource_spans:
            resource = {a.key: a.value.string_value for a in resource_spans.resource.attributes}
            assert resource["project_name"] == "writer-app"
            for scope in resource_spans.scope_spans:
                spans.extend(scope.spans)
    (span,) = spans
    assert span.name == "writer.chat"
    attrs = {a.key: a.value for a in span.attributes}
    assert attrs["gen_ai.span.kind"].string_value == "LLM"
    assert attrs["gen_ai.provider.name"].string_value == "writer"
    assert attrs["gen_ai.request.model"].string_value == "palmyra-x5"
    assert attrs["gen_ai.response.id"].string_value == "chat-synthetic"
    assert "What is the capital of France?" in attrs["input.value"].string_value
    assert attrs["output.value"].string_value == "Paris is the capital of France."
    assert attrs["gen_ai.usage.input_tokens"].int_value == 9
    assert attrs["gen_ai.usage.output_tokens"].int_value == 7
    assert attrs["gen_ai.usage.total_tokens"].int_value == 16

    exported = "".join(str(message) for _, _, message in receiver.exports)
    for secret in ("synthetic-writer-key", "synthetic-fi-api-key", "synthetic-fi-secret-key"):
        assert secret not in exported
