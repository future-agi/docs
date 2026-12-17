"""Run the page's Agno example as a separate process against loopback peers.

Real Agno, OpenAI SDK, traceai-agno and OTLP exporter; the model endpoint and the trace
receiver are local stand-ins. No claim is made about the Future AGI backend or UI.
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
PAGE = HERE.parents[2] / "src/pages/docs/integrations/traceai/agno.mdx"
PROMPT = "What is the weather in Paris?"
ANSWER = "The example weather is sunny."
MODEL_KEY = "synthetic-model-key"


def _block(title: str) -> str:
    match = re.search(r'```python title="' + re.escape(title) + r'"\n(.*?)```', PAGE.read_text(), re.S)
    assert match, f"the page has no python block titled {title}"
    return match.group(1)


@pytest.fixture()
def peers():
    model, collector = FakeOpenAI(MODEL_KEY), Collector()
    yield model, collector
    model.close()
    collector.close()


def test_page_block_is_the_example_file():
    assert _block("agent.py") == (HERE / "agent.py").read_text()


def test_agent_exports_one_openinference_tree(peers, tmp_path):
    model, collector = peers
    script = tmp_path / "agent.py"
    script.write_text(_block("agent.py"))
    env = {k: v for k, v in os.environ.items() if not k.startswith(("FI_", "OTEL_", "OPENAI", "OPENINFERENCE_"))}
    env.update(FI_API_KEY="synthetic-api", FI_SECRET_KEY="synthetic-secret", FI_BASE_URL=collector.url,
               OPENAI_API_KEY=MODEL_KEY, OPENAI_BASE_URL=model.url)
    result = subprocess.run([sys.executable, str(script)], cwd=tmp_path, env=env,
                            capture_output=True, text=True, timeout=120)
    assert result.returncode == 0, result.stderr
    assert ANSWER in result.stdout
    assert len(model.requests) == 2, "one model call asks for the tool, one writes the answer"

    requests = collector.requests()
    assert requests, "no trace export reached the receiver"
    for request in requests:
        assert request["path"] == "/tracer/v1/traces"
        assert request["headers"]["x-api-key"] == "synthetic-api"
        assert request["headers"]["x-secret-key"] == "synthetic-secret"

    spans = collector.spans()
    assert {s["resource"].get("project_name") for s in spans} == {"agno-agent"}
    assert {s["resource"].get("project_type") for s in spans} == {"observe"}
    assert {s["resource"].get("semantic_convention") for s in spans} == {"openinference"}
    assert len({s["trace_id"] for s in spans}) == 1, "one run is one trace"
    ids = {s["span_id"] for s in spans}
    assert len(ids) == len(spans), "a span was exported twice"
    assert all(s["parent_id"] in ids for s in spans if s["parent_id"])

    tree = [(s["name"], s["attributes"].get("openinference.span.kind"), s["parent_id"]) for s in spans]
    kinds = [s["attributes"].get("openinference.span.kind") for s in spans]
    assert kinds.count("AGENT") == 1, tree
    assert kinds.count("LLM") == 2, tree
    assert kinds.count("TOOL") == 1, tree
    agent = next(s for s in spans if s["attributes"].get("openinference.span.kind") == "AGENT")
    assert not agent["parent_id"], tree
    llm = [s for s in spans if s["attributes"].get("openinference.span.kind") == "LLM"]
    assert all(s["attributes"].get("llm.token_count.prompt") == 31 for s in llm), [s["attributes"] for s in llm]

    exported = collector.raw_text()
    assert PROMPT not in exported, "TraceConfig(hide_inputs=True) must hide the prompt"
    assert ANSWER not in exported, "TraceConfig(hide_outputs=True) must hide the answer"
    assert "synthetic-model-key" not in exported
