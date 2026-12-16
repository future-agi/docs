"""Run the page's Python Strands example as a separate process against loopback peers.

Real Strands, OpenAI SDK, traceai-strands and fi-instrumentation exporter; the model endpoint
and the trace receiver are local stand-ins. No claim is made about the Future AGI backend or UI.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

from stubs import Collector, FakeOpenAI

HERE = Path(__file__).resolve().parents[1]
PAGE = HERE.parents[2] / "src/pages/docs/integrations/traceai/strands.mdx"
PROMPT = "What is the weather in Paris?"
ANSWER = "The example weather is sunny."
MODEL_KEY = "synthetic-model-key"


def _block(lang: str, title: str) -> str:
    match = re.search(r"```" + lang + r' title="' + re.escape(title) + r'"\n(.*?)```', PAGE.read_text(), re.S)
    assert match, f"the page has no {lang} block titled {title}"
    return match.group(1)


@pytest.mark.parametrize("lang,title", [("python", "agent.py"), ("javascript", "tracing.mjs"), ("javascript", "app.mjs")])
def test_page_blocks_are_the_example_files(lang, title):
    assert _block(lang, title) == (HERE / title).read_text()


@pytest.fixture()
def peers():
    model, collector = FakeOpenAI(MODEL_KEY), Collector()
    yield model, collector
    model.close()
    collector.close()


def test_python_agent_exports_native_tree_through_the_adapter(peers, tmp_path):
    model, collector = peers
    script = tmp_path / "agent.py"
    script.write_text(_block("python", "agent.py"))
    env = {k: v for k, v in os.environ.items() if not k.startswith(("FI_", "OTEL_", "OPENAI"))}
    env.update(FI_API_KEY="synthetic-api", FI_SECRET_KEY="synthetic-secret", FI_BASE_URL=collector.url,
               OPENAI_API_KEY=MODEL_KEY, OPENAI_BASE_URL=model.url)
    result = subprocess.run([sys.executable, str(script)], cwd=tmp_path, env=env,
                            capture_output=True, text=True, timeout=120)
    assert result.returncode == 0, result.stderr
    assert ANSWER in result.stdout
    assert len(model.requests) == 2

    requests = collector.requests()
    assert requests, "no trace export reached the receiver"
    for request in requests:
        assert request["path"] == "/tracer/v1/traces"
        assert request["headers"]["x-api-key"] == "synthetic-api"
        assert request["headers"]["x-secret-key"] == "synthetic-secret"

    spans = collector.spans()
    assert {s["resource"].get("project_name") for s in spans} == {"my-strands-agent"}
    assert {s["resource"].get("project_type") for s in spans} == {"observe"}
    assert len({s["trace_id"] for s in spans}) == 1, "one invocation is one trace"
    ids = {s["span_id"] for s in spans}
    assert len(ids) == len(spans), "a span was exported twice"
    assert all(s["parent_id"] in ids for s in spans if s["parent_id"])

    tree = [(s["name"], s["attributes"].get("gen_ai.span.kind"), s["parent_id"]) for s in spans]
    kinds = [s["attributes"].get("gen_ai.span.kind") for s in spans]
    assert kinds.count("AGENT") == 1, tree
    assert kinds.count("LLM") == 2, tree
    assert kinds.count("TOOL") == 1, tree
    assert "CHAIN" in kinds, tree
    assert all(s["name"].startswith("chat") for s in spans if s["attributes"].get("gen_ai.span.kind") == "LLM"), tree
    assert any(s["name"].startswith("execute_event_loop_cycle") for s in spans), tree

    with_usage = [s for s in spans if any(k.startswith("gen_ai.usage.") for k in s["attributes"])]
    assert with_usage, f"model spans carry token usage: {tree}"
    assert all(s["attributes"].get("gen_ai.span.kind") == "LLM" for s in with_usage), "usage only on model spans"

    exported = collector.raw_text()
    assert PROMPT not in exported, "content capture is off by default"
    assert ANSWER not in exported, "content capture is off by default"
    assert MODEL_KEY not in exported
