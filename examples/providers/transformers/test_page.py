"""Run the Transformers page's Python block on the CPU with a pre-downloaded model.

The workflow downloads the page's model into ``HF_HOME`` first and runs this test
with ``HF_HUB_OFFLINE=1`` and loopback-only networking. The pipeline runs the real
model; the Future AGI exporter sends OTLP to a loopback receiver. No Future AGI
account is used and no other network is reached.
"""

import gzip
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

PAGE = Path(__file__).resolve().parents[3] / "src/pages/docs/integrations/providers/transformers.mdx"
INSTALL = "pip install traceAI-transformers==0.1.0 torch"
PROMPT = "Explain what a tokenizer does in one sentence."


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
    assert os.environ.get("HF_HUB_OFFLINE") == "1", "run with the model pre-downloaded and HF_HUB_OFFLINE=1"
    for name in list(os.environ):
        if name.startswith(("FI_", "OTEL_")):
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


def test_page_block_traces_the_pipeline_call(monkeypatch, receiver, capsys):
    monkeypatch.setenv("FI_API_KEY", "synthetic-fi-api-key")
    monkeypatch.setenv("FI_SECRET_KEY", "synthetic-fi-secret-key")
    monkeypatch.setenv("FI_BASE_URL", receiver.url)

    namespace = {}
    try:
        exec(compile(python_block(), str(PAGE), "exec"), namespace)  # noqa: S102
    finally:
        if "trace_provider" in namespace:
            namespace["trace_provider"].shutdown()
        from traceai_transformers import TransformersInstrumentor

        TransformersInstrumentor().uninstrument()

    # The pipeline answered the chat: its last message is the model's reply, which the page prints.
    answer = namespace["result"][0]["generated_text"][-1]
    assert answer["role"] == "assistant" and answer["content"].strip()
    assert answer["content"] in capsys.readouterr().out

    assert receiver.exports, "nothing was exported"
    spans = []
    for path, headers, message in receiver.exports:
        assert path == "/tracer/v1/traces"
        assert headers["x-api-key"] == "synthetic-fi-api-key"
        assert headers["x-secret-key"] == "synthetic-fi-secret-key"
        for resource_spans in message.resource_spans:
            resource = {a.key: a.value.string_value for a in resource_spans.resource.attributes}
            assert resource["project_name"] == "local-transformers"
            for scope in resource_spans.scope_spans:
                spans.extend(scope.spans)
    (span,) = spans
    assert span.name == "transformers.text-generation"
    attrs = {a.key: a.value for a in span.attributes}
    assert attrs["gen_ai.span.kind"].string_value == "LLM"
    assert attrs["gen_ai.provider.name"].string_value == "huggingface"
    assert attrs["transformers.task"].string_value == "text-generation"
    assert attrs["gen_ai.request.model"].string_value == "llama"
    # Content capture is off by default: no prompt and no output leave the process.
    assert "input.value" not in attrs
    assert "output.value" not in attrs
    exported = "".join(str(message) for _, _, message in receiver.exports)
    assert PROMPT not in exported
    for secret in ("synthetic-fi-api-key", "synthetic-fi-secret-key"):
        assert secret not in exported
