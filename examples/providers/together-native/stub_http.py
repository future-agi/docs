"""Loopback-only helpers for the provider guides: in-process provider replies and a local OTLP receiver.

No vendor credentials are used and no request leaves the machine. The workflow also runs these tests in a
network namespace that has only the loopback interface.
"""

import contextlib
import gzip
import importlib
import json
import re
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from opentelemetry.proto.collector.trace.v1.trace_service_pb2 import ExportTraceServiceRequest

ROOT = Path(__file__).resolve().parents[3]
FI_KEY = "your-futureagi-api-key"
FI_SECRET = "your-futureagi-secret-key"


def page_text(page):
    return (ROOT / page).read_text()


def blocks(page, opener):
    """Code blocks whose opening fence line is exactly ``opener`` (for example '```python Python')."""
    return re.findall(r"^" + re.escape(opener) + r"\n(.*?)^```", page_text(page), re.DOTALL | re.MULTILINE)


def isolate(monkeypatch, *prefixes):
    """Clear tracing and provider settings and refuse any non-loopback connection."""
    import os

    for name in list(os.environ):
        if name.startswith(("FI_", "OTEL_", *prefixes)):
            monkeypatch.delenv(name)
    monkeypatch.setenv("NO_PROXY", "127.0.0.1,localhost")
    connect = socket.socket.connect

    def local_only(sock, address):
        if sock.family in (socket.AF_INET, socket.AF_INET6):
            assert address[0] in ("127.0.0.1", "::1"), "Non-loopback network is forbidden"
        return connect(sock, address)

    monkeypatch.setattr(socket.socket, "connect", local_only)


def answer(monkeypatch, respond, seen=None):
    """Answer requests made through httpx or httpx2 clients in-process.

    ``respond(method, url, body)`` returns ``(status, headers, content)``; ``body`` is the decoded JSON request
    body or None. Requests are appended to ``seen`` as ``(method, url, body)``. Loopback requests, such as a
    trace export to the local receiver, are sent normally.
    """
    for name in ("httpx", "httpx2"):
        try:
            module = importlib.import_module(name)
        except ImportError:
            continue

        def reply(request, _module=module):
            raw = request.read()
            body = json.loads(raw) if raw else None
            if seen is not None:
                seen.append((request.method, str(request.url), body))
            status, headers, content = respond(request.method, str(request.url), body)
            return _module.Response(status, headers=headers, content=content, request=request)

        def local(request):
            return request.url.host in ("127.0.0.1", "localhost", "::1")

        def send(self, request, *args, _reply=reply, _send=module.Client.send, **kwargs):
            return _send(self, request, *args, **kwargs) if local(request) else _reply(request)

        async def send_async(self, request, *args, _reply=reply, _send=module.AsyncClient.send, **kwargs):
            return await _send(self, request, *args, **kwargs) if local(request) else _reply(request)

        monkeypatch.setattr(module.Client, "send", send)
        monkeypatch.setattr(module.AsyncClient, "send", send_async)


def json_reply(payload, status=200):
    return status, {"content-type": "application/json"}, json.dumps(payload).encode()


def sse_reply(events, done=True):
    text = "".join(f"data: {json.dumps(event)}\n\n" for event in events)
    if done:
        text += "data: [DONE]\n\n"
    return 200, {"content-type": "text/event-stream"}, text.encode()


@contextlib.contextmanager
def otlp_receiver(monkeypatch):
    """Point FI_BASE_URL at a loopback receiver and collect (path, headers, ExportTraceServiceRequest)."""
    exports = []

    class Receiver(BaseHTTPRequestHandler):
        def do_POST(self):
            raw = self.rfile.read(int(self.headers["content-length"]))
            if self.headers.get("content-encoding") == "gzip":
                raw = gzip.decompress(raw)
            exports.append((self.path, {k.lower(): v for k, v in self.headers.items()},
                            ExportTraceServiceRequest.FromString(raw)))
            self.send_response(200)
            self.send_header("content-type", "application/x-protobuf")
            self.end_headers()

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Receiver)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    monkeypatch.setenv("FI_BASE_URL", f"http://127.0.0.1:{server.server_port}")
    monkeypatch.setenv("FI_API_KEY", FI_KEY)
    monkeypatch.setenv("FI_SECRET_KEY", FI_SECRET)
    try:
        yield exports
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


def _value(any_value):
    kind = any_value.WhichOneof("value")
    return getattr(any_value, kind) if kind else None


def exported_spans(exports):
    """[(resource attributes, span name, span attributes, status code)] from every export."""
    out = []
    for _path, _headers, message in exports:
        for resource_spans in message.resource_spans:
            resource = {a.key: _value(a.value) for a in resource_spans.resource.attributes}
            for scope in resource_spans.scope_spans:
                for span in scope.spans:
                    attributes = {a.key: _value(a.value) for a in span.attributes}
                    out.append((resource, span.name, attributes, span.status.code))
    return out


def check_export_headers(exports):
    for path, headers, _message in exports:
        assert path == "/tracer/v1/traces"
        assert headers["content-type"] == "application/x-protobuf"
        assert headers["x-api-key"] == FI_KEY
        assert headers["x-secret-key"] == FI_SECRET


def run_page(page, opener, namespace=None):
    """Execute the page's Python blocks, in order, as one script."""
    code = "\n".join(blocks(page, opener))
    assert code.strip(), f"No {opener!r} blocks in {page}"
    namespace = {} if namespace is None else namespace
    # Execute the version-controlled guide under loopback-only networking.
    exec(compile(code, str(ROOT / page), "exec"), namespace)  # noqa: S102
    return namespace


def text_values(attributes):
    return " ".join(str(v) for v in attributes.values())
