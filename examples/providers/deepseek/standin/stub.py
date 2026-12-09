#!/usr/bin/env python3
"""Local STAND-IN for an OpenAI-compatible chat completions API.

This is not the provider. It is a small HTTP server that answers `POST .../chat/completions` with
the OpenAI response shape, so the tests can run the docs recipe without a provider account, a key
or network access. The reply echoes the last user message; the token counts are word counts.

It also works as a plain HTTP proxy target: a client configured with `http://api.example.com/v1`
and `HTTP_PROXY=http://127.0.0.1:<port>` sends the absolute URL in the request line. The stand-in
answers it locally and records the host the client asked for, so a test can check what traceAI does
with the real provider host while nothing leaves the machine.

Every request is recorded (host, path, Authorization value, body) and served at GET /__requests.
"""
import argparse
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit


def _text(message):
    content = message.get("content")
    if isinstance(content, list):
        return " ".join(p.get("text", "") for p in content if isinstance(p, dict))
    return content or ""


class Stub:
    def __init__(self, api_key):
        self.api_key = api_key
        self.requests = []
        self.lock = threading.Lock()


def make_handler(stub):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *args):
            pass

        def _target(self):
            parts = urlsplit(self.path)
            if parts.scheme:  # absolute-form request line: the client is using us as its proxy
                return parts.hostname, parts.path
            return (self.headers.get("Host") or "").split(":")[0], parts.path

        def _json(self, status, payload):
            data = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if self.path == "/__requests":
                with stub.lock:
                    return self._json(200, stub.requests)
            if self.path == "/healthz":
                return self._json(200, {"ok": True})
            self._json(404, {"error": {"message": "not found"}})

        def do_POST(self):
            raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            try:
                body = json.loads(raw or b"{}")
            except ValueError:
                body = {"_unparsed": raw.decode("utf-8", "replace")}
            host, path = self._target()
            with stub.lock:
                stub.requests.append(
                    {
                        "host": host,
                        "path": path,
                        "proxied": bool(urlsplit(self.path).scheme),
                        "authorization": self.headers.get("Authorization"),
                        "body": body,
                    }
                )
            if not path.rstrip("/").endswith("/chat/completions"):
                return self._json(404, {"error": {"message": f"no route {path}", "type": "not_found"}})
            if self.headers.get("Authorization") != f"Bearer {stub.api_key}":
                return self._json(401, {"error": {"message": "invalid api key", "type": "authentication_error"}})
            messages = body.get("messages") or []
            last = _text(messages[-1]) if messages else ""
            content = f"echo: {last}"
            prompt_tokens = sum(len(_text(m).split()) for m in messages) or 1
            completion_tokens = len(content.split())
            self._json(
                200,
                {
                    "id": f"chatcmpl-standin-{int(time.time() * 1000)}",
                    "object": "chat.completion",
                    "created": int(time.time()),
                    "model": body.get("model") or "",
                    "choices": [
                        {"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "stop"}
                    ],
                    "usage": {
                        "prompt_tokens": prompt_tokens,
                        "completion_tokens": completion_tokens,
                        "total_tokens": prompt_tokens + completion_tokens,
                    },
                },
            )

    return Handler


def serve(host="127.0.0.1", port=0, api_key="stand-in-key"):
    stub = Stub(api_key)
    server = ThreadingHTTPServer((host, port), make_handler(stub))
    server.stub = stub
    return server


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8791)
    ap.add_argument("--api-key", default="stand-in-key")
    a = ap.parse_args()
    server = serve(a.host, a.port, a.api_key)
    print(f"STAND-IN (not the provider) on http://{a.host}:{server.server_address[1]}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
