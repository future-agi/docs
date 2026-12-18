"""Shared fixtures: the OpenAI-compatible stand-in, a recording OTLP collector, a refusing CONNECT
probe, and helpers that run code in a separate process the way a customer would."""
import gzip
import json
import os
import re
import subprocess
import sys
import threading
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from google.protobuf.json_format import MessageToDict
from opentelemetry.proto.collector.trace.v1 import trace_service_pb2

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "standin"))

import case  # noqa: E402
import connect_probe  # noqa: E402
import stub as stub_server  # noqa: E402

PAGE = ROOT.parents[2] / "src" / "pages" / "docs" / "integrations" / "providers" / f"{case.SLUG}.mdx"
PROVIDER_KEY = "test-provider-key-0001"
FI_API_KEY = "test-fi-api-key-0002"
FI_SECRET_KEY = "test-fi-secret-key-0003"
MODEL = "example-model-id"
SHARED_SCOPE = "traceai_openai"


class Collector:
    """Records every OTLP/HTTP trace export it receives."""

    def __init__(self):
        self.exports = []
        self.lock = threading.Lock()
        collector = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *args):
                pass

            def do_POST(self):
                body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
                with collector.lock:
                    collector.exports.append(
                        {"path": self.path, "headers": {k.lower(): v for k, v in self.headers.items()}, "body": body}
                    )
                out = trace_service_pb2.ExportTraceServiceResponse().SerializeToString()
                self.send_response(200)
                self.send_header("Content-Type", "application/x-protobuf")
                self.send_header("Content-Length", str(len(out)))
                self.end_headers()
                self.wfile.write(out)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()

    def spans(self):
        found = []
        for e in self.exports:
            body = e["body"]
            if e["headers"].get("content-encoding") == "gzip":
                body = gzip.decompress(body)
            msg = trace_service_pb2.ExportTraceServiceRequest()
            msg.ParseFromString(body)
            req = MessageToDict(msg, preserving_proto_field_name=True)
            for rs in req.get("resource_spans", []):
                resource = {a["key"]: _any(a["value"]) for a in rs.get("resource", {}).get("attributes", [])}
                for ss in rs.get("scope_spans", []):
                    scope = ss.get("scope", {}).get("name", "")
                    for sp in ss.get("spans", []):
                        sp = dict(sp)
                        sp["_resource"] = resource
                        sp["_scope"] = scope
                        sp["_attrs"] = {a["key"]: _any(a["value"]) for a in sp.get("attributes", [])}
                        found.append(sp)
        return found


def _any(value):
    for k in ("string_value", "int_value", "double_value", "bool_value"):
        if k in value:
            return value[k]
    return json.dumps(value)


def llm_spans(collector):
    return [s for s in collector.spans() if s["_attrs"].get("gen_ai.span.kind") == "LLM"]


def clean_env():
    drop = ("FI_", "OPENAI", "OTEL_", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY",
            "http_proxy", "https_proxy", "all_proxy", "no_proxy", case.KEY_ENV, case.MODEL_ENV)
    if case.BASE_URL_ENV:
        drop += (case.BASE_URL_ENV,)
    return {k: v for k, v in os.environ.items() if not k.startswith(drop)}


def base_env(collector):
    env = clean_env()
    env.update(
        {
            case.KEY_ENV: PROVIDER_KEY,
            case.MODEL_ENV: MODEL,
            "FI_API_KEY": FI_API_KEY,
            "FI_SECRET_KEY": FI_SECRET_KEY,
            "FI_BASE_URL": collector.url,
            "OTEL_EXPORTER_OTLP_TRACES_TIMEOUT": "3",
            "PYTHONDONTWRITEBYTECODE": "1",
            "NO_PROXY": "127.0.0.1,localhost",
        }
    )
    return env


def stand_in_route(stub):
    """(base_url, extra_env) that send the recipe's client to the stand-in. See case.ROUTE."""
    if case.ROUTE == "proxy":
        return case.BASE_URL.replace("https://", "http://", 1), {"HTTP_PROXY": stub.root, "http_proxy": stub.root}
    return stub.root + "/v1", {case.BASE_URL_ENV: stub.root + "/v1"}


def run_python(args, env, cwd, isolated=True):
    flags = ["-I"] if isolated else []
    return subprocess.run([sys.executable, *flags, *args], cwd=cwd, env=env, capture_output=True, text=True, timeout=180)


def stand_in_requests(stub):
    with urllib.request.urlopen(stub.root + "/__requests") as r:
        return json.load(r)


def page_text():
    return PAGE.read_text()


def page_pins():
    """The page's main install line, as a list of exact pins."""
    lines = re.findall(r"^pip install (traceAI-openai==\S+ fi-instrumentation-otel==\S+ openai==\S+)$", page_text(), re.M)
    assert len(lines) == 1, "the page must have exactly one pinned install line"
    return lines[0].split()


def migration_pins():
    lines = re.findall(r"^pip install (traceAI-openai==\S+ " + re.escape(case.LEGACY_PACKAGE) + r"==\S+)$", page_text(), re.M)
    assert len(lines) == 1, "the migration section must have exactly one pinned install line"
    return lines[0].split()


@pytest.fixture()
def stub():
    server = stub_server.serve(api_key=PROVIDER_KEY)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    server.root = f"http://127.0.0.1:{server.server_address[1]}"
    server.hostport = f"127.0.0.1:{server.server_address[1]}"
    yield server
    server.shutdown()


@pytest.fixture()
def collector():
    c = Collector()
    yield c
    c.close()


@pytest.fixture()
def probe():
    p = connect_probe.ConnectProbe().start()
    yield p
    p.shutdown()
