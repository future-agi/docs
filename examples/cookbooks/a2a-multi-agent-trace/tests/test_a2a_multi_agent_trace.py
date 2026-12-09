"""Run the cookbook's two agents as separate processes on loopback.

The remote agent and the client agent are the exact files the page shows. Both
export to a recording OTLP/HTTP receiver that stands in for Future AGI, using
synthetic credentials. The remote agent's model is a deterministic stub, so no
model provider or network access beyond loopback is needed.
"""

from __future__ import annotations

import gzip
import os
import re
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from opentelemetry.proto.collector.trace.v1.trace_service_pb2 import (
    ExportTraceServiceRequest,
    ExportTraceServiceResponse,
)

EXAMPLE = Path(__file__).resolve().parents[1]
REPO = EXAMPLE.parents[2]
PAGE = REPO / "src/pages/docs/cookbook/quickstart/a2a-multi-agent-trace.mdx"
QUESTION = "Summarize the latest release notes."
PROJECT = "a2a-multi-agent"
SYNTHETIC_API_KEY = "synthetic-fi-api-key-a2a"
SYNTHETIC_SECRET_KEY = "synthetic-fi-secret-key-a2a"
CLIENT_SPAN = "client-agent.plan"
ANSWER_SPAN = "remote-agent.answer"


class Receiver:
    """Records every OTLP/HTTP export, as the Future AGI collector would see it."""

    def __init__(self) -> None:
        self.exports: list[tuple[str, bytes]] = []
        self.lock = threading.Lock()
        receiver = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
                if (self.headers.get("Content-Encoding") or "").lower() == "gzip":
                    body = gzip.decompress(body)
                with receiver.lock:
                    receiver.exports.append((self.path, body))
                out = ExportTraceServiceResponse().SerializeToString()
                self.send_response(200)
                self.send_header("Content-Type", "application/x-protobuf")
                self.send_header("Content-Length", str(len(out)))
                self.end_headers()
                self.wfile.write(out)

            def log_message(self, *args):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def spans(self) -> list[dict]:
        with self.lock:
            exports = list(self.exports)
        found = []
        for _, body in exports:
            message = ExportTraceServiceRequest.FromString(body)
            for resource_spans in message.resource_spans:
                resource = attributes(resource_spans.resource.attributes)
                for scope_spans in resource_spans.scope_spans:
                    for span in scope_spans.spans:
                        found.append(
                            {
                                "name": span.name,
                                "kind": span.kind,
                                "trace_id": span.trace_id.hex(),
                                "span_id": span.span_id.hex(),
                                "parent_span_id": span.parent_span_id.hex(),
                                "attributes": attributes(span.attributes),
                                "resource": resource,
                                "scope": scope_spans.scope.name,
                                "status_message": span.status.message,
                                "events": len(span.events),
                            }
                        )
        return found

    def raw(self) -> bytes:
        with self.lock:
            return b"".join(body for _, body in self.exports)


def attributes(entries) -> dict:
    values = {}
    for entry in entries:
        which = entry.value.WhichOneof("value")
        values[entry.key] = getattr(entry.value, which) if which else None
    return values


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_for_port(port: int, process: subprocess.Popen, deadline: float) -> None:
    # A TCP connect, not an HTTP request, so the probe adds no server span.
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise AssertionError(f"remote agent exited early: {process.returncode}")
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.5):
                return
        except OSError:
            time.sleep(0.2)
    raise AssertionError("remote agent did not start listening")


def page_snippets() -> dict[str, str]:
    page = PAGE.read_text(encoding="utf-8")
    return dict(re.findall(r'```python title="([^"]+)"\n(.*?)\n```', page, re.S))


class PageSnippetsTest(unittest.TestCase):
    def test_page_shows_the_exact_example_files(self):
        snippets = page_snippets()
        self.assertEqual(set(snippets), {"remote_agent.py", "client_agent.py"})
        for name, source in snippets.items():
            self.assertEqual(
                source + "\n",
                (EXAMPLE / name).read_text(encoding="utf-8"),
                f"{name} on the page differs from the example file",
            )

    def test_page_pins_the_tested_versions(self):
        page = PAGE.read_text(encoding="utf-8")
        for pin in (EXAMPLE / "requirements.txt").read_text().split():
            self.assertIn(pin, page)


class CrossProcessTraceTest(unittest.TestCase):
    def setUp(self):
        self.receiver = Receiver()
        self.addCleanup(self.receiver.close)
        self.tmp = tempfile.TemporaryDirectory(prefix="a2a-cookbook-")
        self.addCleanup(self.tmp.cleanup)
        self.port = free_port()
        self.agent_url = f"http://127.0.0.1:{self.port}"

    def env(self, **extra: str) -> dict[str, str]:
        env = {
            "PATH": os.defpath,
            "HOME": self.tmp.name,
            "PYTHONDONTWRITEBYTECODE": "1",
            "FI_API_KEY": SYNTHETIC_API_KEY,
            "FI_SECRET_KEY": SYNTHETIC_SECRET_KEY,
            "FI_BASE_URL": self.receiver.url,
            "OTEL_EXPORTER_OTLP_TRACES_TIMEOUT": "5",
        }
        env.update(extra)
        return env

    def run_agents(self) -> str:
        server = subprocess.Popen(
            [sys.executable, "-I", str(EXAMPLE / "remote_agent.py")],
            cwd=self.tmp.name,
            env=self.env(REMOTE_AGENT_PORT=str(self.port)),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        server_output = ""
        try:
            wait_for_port(self.port, server, time.monotonic() + 60)
            client = subprocess.run(
                [sys.executable, "-I", str(EXAMPLE / "client_agent.py")],
                cwd=self.tmp.name,
                env=self.env(A2A_AGENT_URL=self.agent_url),
                capture_output=True,
                text=True,
                timeout=120,
            )
        finally:
            # Ctrl+C, as the page says: uvicorn re-raises SIGINT after its
            # graceful shutdown, and the exit runs register()'s flush.
            if server.poll() is None:
                server.send_signal(signal.SIGINT)
            try:
                server_output, _ = server.communicate(timeout=30)
            except subprocess.TimeoutExpired:
                server.kill()
                server_output, _ = server.communicate()
        self.assertEqual(
            client.returncode, 0, f"client failed:\n{client.stdout}\n{client.stderr}\n{server_output}"
        )
        self.assertIn("Answer: Summary of a 5-word request.", client.stdout)
        match = re.search(r"^Trace ID: ([0-9a-f]{32})$", client.stdout, re.M)
        self.assertIsNotNone(match, client.stdout)
        return match.group(1)

    def wait_for_spans(self, deadline: float) -> list[dict]:
        while True:
            spans = self.receiver.spans()
            kinds = [s["attributes"].get("gen_ai.span.kind") for s in spans]
            names = [s["name"] for s in spans]
            if (
                kinds.count("A2A_CLIENT") >= 1
                and kinds.count("A2A_SERVER") >= 2
                and ANSWER_SPAN in names
                and CLIENT_SPAN in names
            ):
                return spans
            if time.monotonic() > deadline:
                self.fail(f"spans did not arrive; received {names}")
            time.sleep(0.25)

    def test_one_trace_across_both_processes(self):
        printed_trace_id = self.run_agents()
        spans = self.wait_for_spans(time.monotonic() + 30)

        (plan,) = [s for s in spans if s["name"] == CLIENT_SPAN]
        (client,) = [s for s in spans if s["attributes"].get("gen_ai.span.kind") == "A2A_CLIENT"]
        servers = [s for s in spans if s["attributes"].get("gen_ai.span.kind") == "A2A_SERVER"]
        (answer,) = [s for s in spans if s["name"] == ANSWER_SPAN]

        # The client side: the native A2A SDK span under the application span.
        self.assertEqual(plan["trace_id"], printed_trace_id)
        self.assertEqual(client["trace_id"], printed_trace_id)
        self.assertEqual(client["parent_span_id"], plan["span_id"])
        self.assertEqual(client["name"], "a2a.client.transports.jsonrpc.JsonRpcTransport.send_message")
        self.assertEqual(client["scope"], "a2a-python-sdk")
        self.assertEqual(client["kind"], 3)  # SPAN_KIND_CLIENT
        self.assertEqual(client["attributes"]["rpc.system"], "a2a")
        self.assertEqual(client["attributes"]["rpc.method"], "send_message")
        self.assertEqual(client["attributes"]["gen_ai.a2a.message.role"], "user")
        self.assertEqual(client["attributes"]["gen_ai.a2a.message.parts.count"], 1)
        self.assertIs(client["attributes"]["gen_ai.a2a.streaming"], False)
        self.assertEqual(client["attributes"]["gen_ai.a2a.agent.url"], self.agent_url)
        self.assertEqual(
            client["attributes"]["gen_ai.a2a.propagated_trace_id"], printed_trace_id
        )

        # The remote side: exactly one server span continues the client span.
        joined = [s for s in servers if s["parent_span_id"] == client["span_id"]]
        self.assertEqual(len(joined), 1, servers)
        (joined,) = joined
        self.assertEqual(joined["trace_id"], printed_trace_id)
        self.assertEqual(joined["name"], "A2AServer.request")
        self.assertEqual(joined["kind"], 2)  # SPAN_KIND_SERVER
        self.assertEqual(joined["attributes"]["http.response.status_code"], 200)

        # Agent-card discovery carries no trace context: it is its own root.
        others = [s for s in servers if s is not joined]
        self.assertEqual(len(others), 1, servers)
        self.assertEqual(others[0]["parent_span_id"], "")
        self.assertNotEqual(others[0]["trace_id"], printed_trace_id)

        # The remote agent's own work is a child of the joined server span.
        self.assertEqual(answer["trace_id"], printed_trace_id)
        self.assertEqual(answer["parent_span_id"], joined["span_id"])

        # Both processes registered under the same Observe project.
        self.assertEqual({s["resource"].get("project_name") for s in spans}, {PROJECT})
        self.assertEqual({s["resource"].get("project_type") for s in spans}, {"observe"})

        # Privacy: no message or answer text, and no exception details, on the wire.
        wire = self.receiver.raw()
        for marker in (QUESTION, "Summary of a", SYNTHETIC_API_KEY, SYNTHETIC_SECRET_KEY):
            self.assertNotIn(marker.encode(), wire)
            for span in spans:
                self.assertNotIn(marker, repr(span))
        for span in (client, joined):
            self.assertEqual(span["status_message"], "")
            self.assertEqual(span["events"], 0)
        self.assertEqual({path for path, _ in self.receiver.exports}, {"/tracer/v1/traces"})


if __name__ == "__main__":
    unittest.main()
