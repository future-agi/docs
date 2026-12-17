"""Run the SageMaker page's Python block against a loopback SageMaker Runtime stand-in.

The real boto3 client signs and sends the request to the stand-in, and the
Future AGI exporter sends OTLP to a loopback receiver. No AWS or Future AGI
account is used and no other network is reached.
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

PAGE = Path(__file__).resolve().parents[3] / "src/pages/docs/integrations/providers/sagemaker.mdx"
INSTALL = 'pip install traceAI-sagemaker==0.1.0 "boto3>=1.34.0"'
ANSWER = [{"generated_text": "Paris", "details": {"generated_tokens": 3, "prefill": [{}, {}, {}, {}]}}]


class Server:
    def __init__(self, handler):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)


@pytest.fixture
def sagemaker():
    calls = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers.get("content-length") or 0))
            calls.append((self.path, {k.lower(): v for k, v in self.headers.items()}, body))
            out = json.dumps(ANSWER).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("x-Amzn-Invoked-Production-Variant", "AllTraffic")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

        def log_message(self, *args):
            pass

    server = Server(Handler)
    server.calls = calls
    yield server
    server.close()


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

    server = Server(Handler)
    server.exports = exports
    yield server
    server.close()


@pytest.fixture(autouse=True)
def isolated(monkeypatch, tmp_path):
    for name in list(os.environ):
        if name.startswith(("FI_", "OTEL_", "AWS_")):
            monkeypatch.delenv(name)
    monkeypatch.setenv("NO_PROXY", "127.0.0.1,localhost")
    connect = socket.socket.connect

    def loopback_only(sock, address):
        if sock.family in (socket.AF_INET, socket.AF_INET6):
            assert address[0] in ("127.0.0.1", "::1"), f"non-loopback connection to {address}"
        return connect(sock, address)

    monkeypatch.setattr(socket.socket, "connect", loopback_only)
    monkeypatch.setenv("AWS_CONFIG_FILE", str(tmp_path / "config"))
    monkeypatch.setenv("AWS_SHARED_CREDENTIALS_FILE", str(tmp_path / "credentials"))
    monkeypatch.setenv("AWS_EC2_METADATA_DISABLED", "true")


def python_block():
    blocks = re.findall(r"```python\n(.*?)```", PAGE.read_text(), re.DOTALL)
    assert len(blocks) == 1, "the page should have exactly one Python block"
    return blocks[0]


def test_page_install_command():
    assert INSTALL in PAGE.read_text()


def test_page_block_traces_the_endpoint_call(monkeypatch, sagemaker, receiver, capsys):
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "synthetic-access-key")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "synthetic-secret-key")
    monkeypatch.setenv("AWS_ENDPOINT_URL_SAGEMAKER_RUNTIME", sagemaker.url)
    monkeypatch.setenv("AWS_ENDPOINT_URL", sagemaker.url)
    monkeypatch.setenv("FI_API_KEY", "synthetic-fi-api-key")
    monkeypatch.setenv("FI_SECRET_KEY", "synthetic-fi-secret-key")
    monkeypatch.setenv("FI_BASE_URL", receiver.url)

    namespace = {}
    try:
        exec(compile(python_block(), str(PAGE), "exec"), namespace)  # noqa: S102
    finally:
        if "trace_provider" in namespace:
            namespace["trace_provider"].shutdown()
        from traceai_sagemaker import SageMakerInstrumentor

        SageMakerInstrumentor().uninstrument()

    # The caller still reads the whole body.
    assert "Paris" in capsys.readouterr().out

    (path, headers, body) = sagemaker.calls[0]
    assert len(sagemaker.calls) == 1
    assert path == "/endpoints/my-llm-endpoint/invocations"
    assert headers["authorization"].startswith("AWS4-HMAC-SHA256")
    assert json.loads(body)["parameters"] == {"max_new_tokens": 32}

    assert receiver.exports, "nothing was exported"
    spans = []
    for path, headers, message in receiver.exports:
        assert path == "/tracer/v1/traces"
        assert headers["x-api-key"] == "synthetic-fi-api-key"
        assert headers["x-secret-key"] == "synthetic-fi-secret-key"
        for resource_spans in message.resource_spans:
            resource = {a.key: a.value.string_value for a in resource_spans.resource.attributes}
            assert resource["project_name"] == "sagemaker-app"
            for scope in resource_spans.scope_spans:
                spans.extend(scope.spans)
    (span,) = spans
    assert span.name == "sagemaker.invoke_endpoint"
    attrs = {a.key: a.value for a in span.attributes}
    assert attrs["gen_ai.span.kind"].string_value == "LLM"
    assert attrs["gen_ai.provider.name"].string_value == "aws.sagemaker"
    assert attrs["gen_ai.request.model"].string_value == "my-llm-endpoint"
    assert attrs["aws.sagemaker.endpoint_name"].string_value == "my-llm-endpoint"
    assert attrs["aws.sagemaker.invoked_variant"].string_value == "AllTraffic"
    assert "What is the capital of France?" in attrs["input.value"].string_value
    assert json.loads(attrs["gen_ai.request.parameters"].string_value) == {"max_new_tokens": 32}
    assert attrs["output.value"].string_value == "Paris"
    assert attrs["gen_ai.usage.input_tokens"].int_value == 4
    assert attrs["gen_ai.usage.output_tokens"].int_value == 3
    assert attrs["gen_ai.usage.total_tokens"].int_value == 7

    exported = "".join(str(message) for _, _, message in receiver.exports)
    for secret in ("synthetic-access-key", "synthetic-secret-key", "synthetic-fi-api-key", "synthetic-fi-secret-key"):
        assert secret not in exported
