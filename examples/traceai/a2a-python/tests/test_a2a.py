"""Run the page's A2A server and client as two processes, exporting to a loopback OTLP receiver.

Real a2a-sdk, traceAI-a2a, Starlette, uvicorn and fi-instrumentation exporter. No model call is
made and no claim is made about the Future AGI backend or UI.
"""

from __future__ import annotations

import os
import re
import signal
import subprocess
import sys
import urllib.request
from pathlib import Path

import pytest

from stubs import Collector, free_port, wait_for

HERE = Path(__file__).resolve().parents[1]
PAGE = HERE.parents[2] / "src/pages/docs/integrations/traceai/a2a-python.mdx"
PROMPT = "Summarize the latest release notes."
REPLY = "The release adds faster exports."


def _block(title: str) -> str:
    match = re.search(r'```python title="' + re.escape(title) + r'"\n(.*?)```', PAGE.read_text(), re.S)
    assert match, f"the page has no python block titled {title}"
    return match.group(1)


@pytest.mark.parametrize("title", ["server.py", "client.py"])
def test_page_blocks_are_the_example_files(title):
    assert _block(title) == (HERE / title).read_text()


@pytest.fixture()
def collector():
    c = Collector()
    yield c
    c.close()


def _env(collector: Collector, port: int) -> dict:
    env = {k: v for k, v in os.environ.items() if not k.startswith(("FI_", "OTEL_", "A2A_"))}
    env.update(FI_API_KEY="synthetic-api", FI_SECRET_KEY="synthetic-secret", FI_BASE_URL=collector.url,
               A2A_PORT=str(port), A2A_AGENT_URL=f"http://127.0.0.1:{port}")
    return env


def _card_ready(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/.well-known/agent-card.json", timeout=2) as response:
            return response.status == 200
    except OSError:
        return False


def test_client_and_server_processes_join_one_trace(collector, tmp_path):
    port = free_port()
    for title in ("server.py", "client.py"):
        (tmp_path / title).write_text(_block(title))
    env = _env(collector, port)
    log = (tmp_path / "server.log").open("w")
    server = subprocess.Popen([sys.executable, "server.py"], cwd=tmp_path, env=env, stdout=log, stderr=subprocess.STDOUT)
    try:
        assert wait_for(lambda: server.poll() is not None or _card_ready(port), timeout=60)
        assert server.poll() is None, (tmp_path / "server.log").read_text()
        for _ in range(2):  # two requests: each must join its own caller's trace
            client = subprocess.run([sys.executable, "client.py"], cwd=tmp_path, env=env,
                                    capture_output=True, text=True, timeout=120)
            assert client.returncode == 0, client.stderr
            assert REPLY in client.stdout
    finally:
        server.send_signal(signal.SIGINT)
        try:
            server.wait(timeout=30)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()
        log.close()

    def joined():
        spans = collector.spans()
        return sum(s["name"] == "summarize_release_notes" for s in spans) == 2 and sum(
            s["attributes"].get("rpc.method") == "send_message" for s in spans) == 2

    assert wait_for(joined, timeout=30), (tmp_path / "server.log").read_text()
    for request in collector.requests():
        assert request["path"] == "/tracer/v1/traces"
        assert request["headers"]["x-api-key"] == "synthetic-api"
        assert request["headers"]["x-secret-key"] == "synthetic-secret"

    spans = collector.spans()
    assert {s["resource"].get("project_name") for s in spans} == {"agent-workflows"}
    by_id = {s["span_id"]: s for s in spans}
    tree = [(s["name"], s["kind"], s["trace_id"][:8], s["span_id"][:8], s["parent_id"][:8]) for s in spans]

    calls = [s for s in spans if s["attributes"].get("rpc.method") == "send_message"]
    assert len(calls) == 2, tree
    assert len({c["trace_id"] for c in calls}) == 2, "each client run starts its own trace"
    for call in calls:
        assert call["kind"] == "SPAN_KIND_CLIENT"
        assert call["scope"] == "a2a-python-sdk"
        assert call["attributes"].get("rpc.system") == "a2a"
        assert call["attributes"].get("gen_ai.span.kind") == "A2A_CLIENT"
        assert call["attributes"].get("gen_ai.a2a.message.role") == "user"
        assert call["attributes"].get("gen_ai.a2a.message.parts.count") == 1
        assert call["attributes"].get("gen_ai.a2a.streaming") is False

        trace = [s for s in spans if s["trace_id"] == call["trace_id"]]
        requests_in_trace = [s for s in trace if s["name"] == "A2AServer.request"]
        assert len(requests_in_trace) == 1, tree
        request_span = requests_in_trace[0]
        assert request_span["kind"] == "SPAN_KIND_SERVER"
        assert request_span["attributes"].get("gen_ai.span.kind") == "A2A_SERVER"
        assert request_span["parent_id"] == call["span_id"], "the server continues the client's span"

        work_in_trace = [s for s in trace if s["name"] == "summarize_release_notes"]
        assert len(work_in_trace) == 1, tree
        ancestors, cursor = [], work_in_trace[0]
        while cursor["parent_id"] in by_id:
            cursor = by_id[cursor["parent_id"]]
            ancestors.append(cursor["span_id"])
        assert request_span["span_id"] in ancestors, f"the agent's work is under its request span: {tree}"
        assert call["span_id"] in ancestors

    exported = collector.raw_text()
    assert PROMPT not in exported, "the adapter does not capture message bodies"
    assert REPLY not in exported, "the adapter does not capture message bodies"
