"""Run the published Python vector-database examples against a loopback OTLP receiver.

The page's ChromaDB, Qdrant and LanceDB examples use in-memory or local backends,
so they run without a database server, Future AGI credentials or outbound network.
Each example runs unchanged in its own interpreter and working directory.

Select one example with VDB_SECTION (ChromaDB, Qdrant or LanceDB); by default all
three run. CI installs one database per job so client dependencies never mix.
"""

import gzip
import os
import re
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from opentelemetry.proto.collector.trace.v1.trace_service_pb2 import (
    ExportTraceServiceRequest,
)

ROOT = Path(__file__).resolve().parents[3]
PAGE = ROOT / "src/pages/docs/integrations/traceai/vector-databases.mdx"
PROJECT = "vector-search"


def page_block(section: str, tab: str, language: str) -> str:
    """Return the single code block of `language` in one tab of one page section."""
    text = PAGE.read_text(encoding="utf-8")
    parts = text.split(f"\n## {section}\n", 1)
    assert len(parts) == 2, f"Missing section: {section}"
    body = parts[1].split("\n## ", 1)[0]
    tabs = body.split(f'<Tab title="{tab}">', 1)
    assert len(tabs) == 2, f"Missing {tab} tab in {section}"
    tab_body = tabs[1].split("</Tab>", 1)[0]
    blocks = re.findall(rf"^```{language}\n(.*?)^```$", tab_body, re.S | re.M)
    assert len(blocks) == 1, f"Expected one {language} block in {section}/{tab}"
    return blocks[0]


def attribute_value(value):
    kind = value.WhichOneof("value")
    return getattr(value, kind) if kind else None


class Receiver:
    def __init__(self):
        self.requests = []
        receiver = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = self.rfile.read(int(self.headers.get("Content-Length", "0")))
                if (self.headers.get("Content-Encoding") or "").lower() == "gzip":
                    body = gzip.decompress(body)
                receiver.requests.append(
                    (self.path, {k.lower(): v for k, v in self.headers.items()}, body)
                )
                self.send_response(200)
                self.send_header("Content-Type", "application/x-protobuf")
                self.send_header("Content-Length", "0")
                self.end_headers()

            def log_message(self, *unused):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *unused):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)

    @property
    def url(self):
        return f"http://127.0.0.1:{self.server.server_port}"

    def spans(self):
        collected = []
        for path, headers, body in self.requests:
            assert path == "/tracer/v1/traces", path
            assert headers.get("x-api-key") == "synthetic-api"
            assert headers.get("x-secret-key") == "synthetic-secret"
            request = ExportTraceServiceRequest.FromString(body)
            for resource_spans in request.resource_spans:
                resource = {
                    a.key: attribute_value(a.value)
                    for a in resource_spans.resource.attributes
                }
                assert resource.get("project_name") == PROJECT
                for scope in resource_spans.scope_spans:
                    for span in scope.spans:
                        attributes = {
                            a.key: attribute_value(a.value) for a in span.attributes
                        }
                        collected.append((span.name, attributes))
        return collected

    def raw(self):
        return b"".join(body for _, _, body in self.requests)


def run_example(section, tmp_path):
    code = page_block(section, "Python", "python")
    script = tmp_path / "example.py"
    script.write_text(code, encoding="utf-8")
    home = tmp_path / "home"
    home.mkdir()
    with Receiver() as receiver:
        environment = {
            "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
            "HOME": str(home),
            "FI_BASE_URL": receiver.url,
            "FI_API_KEY": "synthetic-api",
            "FI_SECRET_KEY": "synthetic-secret",
            "NO_PROXY": "127.0.0.1,localhost",
            # Chroma's product telemetry is unrelated to tracing; keep it off the network.
            "ANONYMIZED_TELEMETRY": "False",
        }
        completed = subprocess.run(
            [sys.executable, "-I", str(script)],
            cwd=tmp_path,
            env=environment,
            capture_output=True,
            text=True,
            timeout=300,
        )
        assert completed.returncode == 0, completed.stdout + completed.stderr
        return receiver.spans(), receiver.raw(), completed.stdout


def named(spans, name):
    return [attributes for span_name, attributes in spans if span_name == name]


SECTIONS = [
    section
    for section in ("ChromaDB", "Qdrant", "LanceDB")
    if os.environ.get("VDB_SECTION") in (None, "", section)
]


@pytest.mark.parametrize("section", SECTIONS)
def test_published_example_exports_metadata_only(section, tmp_path):
    spans, raw, stdout = run_example(section, tmp_path)
    names = [name for name, _ in spans]

    if section == "ChromaDB":
        assert "['guide']" in stdout
        add = named(spans, "chroma add")
        query = named(spans, "chroma query")
        assert len(add) == 1 and len(query) == 1, names
        assert add[0]["db.system"] == "chroma"
        assert add[0]["db.vector.collection.name"] == "sample-documents"
        assert add[0]["db.vector.upsert.count"] == 2
        assert add[0]["db.vector.upsert.dimensions"] == 3
        assert query[0]["db.vector.query.top_k"] == 1
        assert query[0]["db.vector.query.type"] == "embedding"
        assert query[0]["db.vector.results.count"] == 1
        private = (b"Getting started guide", b"Frequently asked questions")
    elif section == "Qdrant":
        assert "[1]" in stdout
        upsert = named(spans, "qdrant upsert")
        query = named(spans, "qdrant query")
        assert len(upsert) == 1 and len(query) == 1, names
        assert upsert[0]["db.system"] == "qdrant"
        assert upsert[0]["db.vector.collection.name"] == "documents"
        assert upsert[0]["db.vector.upsert.count"] == 2
        assert query[0]["db.vector.query.top_k"] == 1
        assert query[0]["db.vector.results.count"] == 1
        assert "db.vector.results.scores" in query[0]
        private = (b"Getting started guide", b"Frequently asked questions")
    else:
        assert "[1, 2]" in stdout
        create = named(spans, "lancedb create_table")
        search = named(spans, "lancedb search")
        assert len(create) == 1, names
        # to_list() must not add spans for the to_arrow()/to_batches() calls it makes.
        assert len(search) == 1, names
        assert create[0]["db.system"] == "lancedb"
        assert create[0]["db.vector.collection.name"] == "documents"
        assert search[0]["db.vector.collection.name"] == "documents"
        assert search[0]["db.vector.search.output_format"] == "to_list"
        assert search[0]["db.vector.query.top_k"] == 2
        assert search[0]["db.vector.results.count"] == 2
        private = (b"violet flower", b"blue sea")

    for text in private:
        assert text not in raw, f"Document text was exported: {text!r}"
