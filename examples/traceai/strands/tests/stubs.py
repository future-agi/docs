"""Loopback test peers shared by the agent-framework examples. Not OpenAI, not Future AGI.

* ``FakeOpenAI``: an OpenAI-compatible Chat Completions endpoint. A request that offers tools and
  has no tool result yet gets one call to the first tool; any other request gets a text answer.
  ``stream: true`` answers with server-sent events and always ends with a usage chunk.
* ``Collector``: an OTLP/HTTP trace receiver that accepts protobuf or JSON, gzip or not, and
  records the path and headers of every request.

The same file is copied into each example's ``tests`` folder; the workflow checks the copies match.
"""

from __future__ import annotations

import gzip
import json
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from google.protobuf.json_format import MessageToDict
from opentelemetry.proto.collector.trace.v1 import trace_service_pb2

PROMPT_TOKENS = 31
COMPLETION_TOKENS = 7


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_for(predicate, timeout: float = 30.0, interval: float = 0.2) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(interval)
    return predicate()


class FakeOpenAI:
    def __init__(self, api_key: str, tool_arg: str = "Paris") -> None:
        self.api_key = api_key
        self.tool_arg = tool_arg
        self.requests: list[dict] = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *args):
                pass

            def do_POST(self):
                raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
                body = json.loads(raw or b"{}")
                outer.requests.append({"path": self.path, "body": body})
                if self.headers.get("Authorization") != f"Bearer {outer.api_key}":
                    return self._json(401, {"error": {"message": "bad key", "type": "invalid_request_error"}})
                if not self.path.endswith("/chat/completions"):
                    return self._json(404, {"error": {"message": "not found"}})
                outer._chat(self, body)

            def _json(self, status, payload):
                data = json.dumps(payload).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}/v1"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()

    def _chat(self, h, body: dict) -> None:
        messages = body.get("messages", [])
        tools = body.get("tools") or []
        tool_results = [m for m in messages if m.get("role") == "tool"]
        if tools and not tool_results:
            fn = tools[0]["function"]
            props = (fn.get("parameters") or {}).get("properties") or {}
            arg = next(iter(props), "value")
            call = {"id": "call_fake_0001", "type": "function",
                    "function": {"name": fn["name"], "arguments": json.dumps({arg: self.tool_arg})}}
            message = {"role": "assistant", "content": None, "tool_calls": [call]}
            finish = "tool_calls"
        else:
            message = {"role": "assistant", "content": "The example weather is sunny."}
            finish = "stop"
        usage = {"prompt_tokens": PROMPT_TOKENS, "completion_tokens": COMPLETION_TOKENS,
                 "total_tokens": PROMPT_TOKENS + COMPLETION_TOKENS}
        base = {"id": "chatcmpl-fake", "created": int(time.time()), "model": body.get("model", "gpt-4o-mini")}
        if not body.get("stream"):
            return h._json(200, {**base, "object": "chat.completion", "usage": usage,
                                 "choices": [{"index": 0, "message": message, "finish_reason": finish}]})

        h.send_response(200)
        h.send_header("Content-Type", "text/event-stream")
        h.send_header("Transfer-Encoding", "chunked")
        h.end_headers()

        def send(payload) -> None:
            text = payload if isinstance(payload, str) else json.dumps(payload)
            data = f"data: {text}\n\n".encode()
            h.wfile.write(f"{len(data):x}\r\n".encode() + data + b"\r\n")

        chunk = {**base, "object": "chat.completion.chunk"}
        send({**chunk, "choices": [{"index": 0, "delta": {"role": "assistant"}, "finish_reason": None}]})
        if "tool_calls" in message:
            call = message["tool_calls"][0]
            send({**chunk, "choices": [{"index": 0, "finish_reason": None, "delta": {"tool_calls": [
                {"index": 0, "id": call["id"], "type": "function",
                 "function": {"name": call["function"]["name"], "arguments": ""}}]}}]})
            send({**chunk, "choices": [{"index": 0, "finish_reason": None, "delta": {"tool_calls": [
                {"index": 0, "function": {"arguments": call["function"]["arguments"]}}]}}]})
        else:
            send({**chunk, "choices": [{"index": 0, "delta": {"content": message["content"]}, "finish_reason": None}]})
        send({**chunk, "choices": [{"index": 0, "delta": {}, "finish_reason": finish}]})
        send({**chunk, "choices": [], "usage": usage})
        send("[DONE]")
        h.wfile.write(b"0\r\n\r\n")


def _any(value: dict):
    if "intValue" in value:  # protobuf JSON carries 64-bit integers as strings
        return int(value["intValue"])
    for key in ("stringValue", "doubleValue", "boolValue"):
        if key in value:
            return value[key]
    return json.dumps(value)


def _attrs(items) -> dict:
    return {a["key"]: _any(a.get("value", {})) for a in items or []}


_KINDS = {0: "SPAN_KIND_UNSPECIFIED", 1: "SPAN_KIND_INTERNAL", 2: "SPAN_KIND_SERVER", 3: "SPAN_KIND_CLIENT",
          4: "SPAN_KIND_PRODUCER", 5: "SPAN_KIND_CONSUMER", None: "SPAN_KIND_UNSPECIFIED"}


def _hex(value: str) -> str:
    """OTLP/JSON carries IDs as hex; protobuf-to-dict gives base64. Normalise to hex."""
    if not value:
        return ""
    if len(value) in (16, 32) and all(c in "0123456789abcdefABCDEF" for c in value):
        return value.lower()
    import base64

    return base64.b64decode(value).hex()


class Collector:
    def __init__(self) -> None:
        self.exports: list[dict] = []
        self.lock = threading.Lock()
        outer = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *args):
                pass

            def do_POST(self):
                body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
                headers = {k.lower(): v for k, v in self.headers.items()}
                with outer.lock:
                    outer.exports.append({"path": self.path, "headers": headers, "body": body})
                if "json" in headers.get("content-type", ""):
                    out, kind = b"{}", "application/json"
                else:
                    out = trace_service_pb2.ExportTraceServiceResponse().SerializeToString()
                    kind = "application/x-protobuf"
                self.send_response(200)
                self.send_header("Content-Type", kind)
                self.send_header("Content-Length", str(len(out)))
                self.end_headers()
                self.wfile.write(out)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()

    def requests(self) -> list[dict]:
        decoded = []
        with self.lock:
            exports = list(self.exports)
        for export in exports:
            body = export["body"]
            if export["headers"].get("content-encoding") == "gzip":
                body = gzip.decompress(body)
            if "json" in export["headers"].get("content-type", ""):
                payload = json.loads(body)
            else:
                message = trace_service_pb2.ExportTraceServiceRequest()
                message.ParseFromString(body)
                payload = MessageToDict(message)
            decoded.append({"path": export["path"], "headers": export["headers"], "payload": payload})
        return decoded

    def spans(self) -> list[dict]:
        found = []
        for request in self.requests():
            for rs in request["payload"].get("resourceSpans", []):
                resource = _attrs(rs.get("resource", {}).get("attributes"))
                for ss in rs.get("scopeSpans", []):
                    for span in ss.get("spans", []):
                        found.append({
                            "name": span.get("name", ""),
                            "kind": _KINDS.get(span.get("kind"), span.get("kind")),
                            "trace_id": _hex(span.get("traceId", "")),
                            "span_id": _hex(span.get("spanId", "")),
                            "parent_id": _hex(span.get("parentSpanId", "")),
                            "status": span.get("status", {}),
                            "attributes": _attrs(span.get("attributes")),
                            "resource": resource,
                            "scope": ss.get("scope", {}).get("name", ""),
                        })
        return found

    def raw_text(self) -> str:
        """Every request body as text, decompressed, for a content-marker search."""
        parts = []
        for request in self.requests():
            parts.append(json.dumps(request["payload"], ensure_ascii=False))
        return "\n".join(parts)
