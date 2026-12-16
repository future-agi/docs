"""Run the AgentScope page's traceAI-agentscope block as a separate process against loopback peers.

Real AgentScope, OpenAI SDK, traceAI-agentscope and fi-instrumentation exporter; the model
endpoint and trace receiver are local stand-ins. No claim is made about the Future AGI backend or UI.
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
PAGE = HERE.parents[2] / "src/pages/docs/integrations/frameworks/agentscope.mdx"
MODEL_KEY = "synthetic-model-key"
ANSWER = "The example weather is sunny."
SECRET_TEXT = ["What is the weather in Paris?", "Always call get_weather", "It is 21 C and sunny", ANSWER]


def _block(title: str) -> str:
    match = re.search(r'```python title="' + re.escape(title) + r'"\n(.*?)```', PAGE.read_text(), re.S)
    assert match, f"the page has no python block titled {title}"
    return match.group(1)


def test_page_block_is_the_example_file():
    assert _block("quickstart_adapter.py") == (HERE / "quickstart_adapter.py").read_text()


@pytest.fixture()
def peers():
    model, collector = FakeOpenAI(MODEL_KEY), Collector()
    yield model, collector
    model.close()
    collector.close()


def test_adapter_exports_typed_native_spans_metadata_only(peers, tmp_path):
    model, collector = peers
    script = tmp_path / "quickstart_adapter.py"
    script.write_text(_block("quickstart_adapter.py"))
    env = {k: v for k, v in os.environ.items() if not k.startswith(("FI_", "OTEL_", "OPENAI"))}
    env.update(FI_API_KEY="synthetic-api", FI_SECRET_KEY="synthetic-secret", FI_BASE_URL=collector.url,
               OPENAI_API_KEY=MODEL_KEY, OPENAI_BASE_URL=model.url, OPENAI_MODEL="gpt-4o-mini")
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
    assert {s["resource"].get("project_name") for s in spans} == {"my-chatbot"}
    assert {s["resource"].get("project_type") for s in spans} == {"observe"}
    assert len({s["trace_id"] for s in spans}) == 1, "one reply is one trace"
    ids = {s["span_id"] for s in spans}
    assert len(ids) == len(spans), "a span was exported twice"
    assert all(s["parent_id"] in ids for s in spans if s["parent_id"])

    tree = [(s["name"], s["attributes"].get("fi.span.kind"), s["parent_id"]) for s in spans]
    kinds = [s["attributes"].get("fi.span.kind") for s in spans]
    assert kinds.count("AGENT") == 1, tree
    assert kinds.count("LLM") == 2, tree
    assert kinds.count("TOOL") == 1, tree
    assert all(s["attributes"].get("session.id") == "support-chat-42" for s in spans), tree
    llm = [s for s in spans if s["attributes"].get("fi.span.kind") == "LLM"]
    assert all(s["attributes"].get("gen_ai.usage.input_tokens") == 31 for s in llm), [s["attributes"] for s in llm]
    assert not any("gen_ai.usage.input_tokens" in s["attributes"] for s in spans
                   if s["attributes"].get("fi.span.kind") != "LLM"), "usage stays on model spans"

    exported = collector.raw_text()
    for text in SECRET_TEXT:
        assert text not in exported, f"metadata-only default exported {text!r}"
    assert MODEL_KEY not in exported
