"""Run the RAG retrieval tracing cookbook against loopback stubs.

The page's own Python blocks run in a fresh interpreter for each variant. A stub
OpenAI-compatible server answers the embedding and chat requests, and a stub
OTLP/HTTP receiver at FI_BASE_URL collects the exported spans. No external
service is contacted.
"""

import gzip
import json
import math
import os
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from opentelemetry.proto.collector.trace.v1.trace_service_pb2 import (
    ExportTraceServiceRequest,
)
from opentelemetry.proto.trace.v1.trace_pb2 import Span as ProtoSpan

HERE = Path(__file__).resolve().parent
RUNNER = HERE / "run_page.py"
PAGE = HERE.parents[2] / "src/pages/docs/cookbook/quickstart/rag-retrieval-tracing.mdx"
NAVIGATION = HERE.parents[2] / "src/lib/navigation.ts"

CHAT_MODEL = "synthetic-chat-model"
EMBEDDING_MODEL = "synthetic-embedding-model"
STUB_ANSWER = (
    "Yes. Unused items can be sent back within 30 days of delivery, and the refund "
    "reaches your original payment method 5-7 business days after the warehouse "
    "receives them."
)
CHAT_USAGE = {"prompt_tokens": 182, "completion_tokens": 41, "total_tokens": 223}
# One distinctive phrase from each knowledge-base article on the page, plus the question.
PRIVATE_TEXT = (
    "prepaid return label",
    "warehouse receives your return",
    "Express shipping arrives",
    "battery wear or accidental damage",
    "reset link expires",
    "headphones",
)
VOCABULARY = ("return", "refund", "money", "ship", "deliver", "warranty", "battery", "password")
REDACTED = "__REDACTED__"


def stub_embedding(text):
    """A deterministic keyword vector, normalised so distance follows topic overlap."""
    counts = [float(text.lower().count(word)) for word in VOCABULARY]
    norm = math.sqrt(sum(count * count for count in counts))
    if norm == 0:
        return counts + [1.0]
    return [count / norm for count in counts] + [0.0]


class Server:
    def __init__(self, handler):
        self.requests = []
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.httpd.owner = self
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    @property
    def port(self):
        return self.httpd.server_port

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=5)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def read_body(self):
        raw = self.rfile.read(int(self.headers.get("content-length", "0")))
        if self.headers.get("content-encoding") == "gzip":
            raw = gzip.decompress(raw)
        return raw

    def reply(self, status, payload, content_type="application/json"):
        body = json.dumps(payload).encode() if payload is not None else b""
        self.send_response(status)
        self.send_header("content-type", content_type)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class OpenAIStub(Handler):
    def do_POST(self):
        body = json.loads(self.read_body())
        headers = {key.lower(): value for key, value in self.headers.items()}
        self.server.owner.requests.append((self.path, headers, body))
        if self.path.endswith("/embeddings"):
            texts = body["input"] if isinstance(body["input"], list) else [body["input"]]
            tokens = sum(len(text.split()) for text in texts)
            self.reply(
                200,
                {
                    "object": "list",
                    "model": body["model"],
                    "data": [
                        {"object": "embedding", "index": index, "embedding": stub_embedding(text)}
                        for index, text in enumerate(texts)
                    ],
                    "usage": {"prompt_tokens": tokens, "total_tokens": tokens},
                },
            )
        elif self.path.endswith("/chat/completions"):
            self.reply(
                200,
                {
                    "id": "chatcmpl-synthetic",
                    "object": "chat.completion",
                    "created": 1764633600,
                    "model": body["model"],
                    "choices": [
                        {
                            "index": 0,
                            "finish_reason": "stop",
                            "message": {"role": "assistant", "content": STUB_ANSWER},
                        }
                    ],
                    "usage": CHAT_USAGE,
                },
            )
        else:
            self.reply(404, {"error": {"message": f"unexpected path {self.path}"}})


class OTLPReceiver(Handler):
    def do_POST(self):
        message = ExportTraceServiceRequest.FromString(self.read_body())
        headers = {key.lower(): value for key, value in self.headers.items()}
        self.server.owner.requests.append((self.path, headers, message))
        self.send_response(200)
        self.send_header("content-type", "application/x-protobuf")
        self.send_header("content-length", "0")
        self.end_headers()


def any_value(value):
    field = value.WhichOneof("value")
    if field is None:
        return None
    if field == "array_value":
        return [any_value(item) for item in value.array_value.values]
    if field == "kvlist_value":
        return {item.key: any_value(item.value) for item in value.kvlist_value.values}
    return getattr(value, field)


def collect_spans(receiver):
    spans = []
    for _path, _headers, message in receiver.requests:
        for resource_spans in message.resource_spans:
            for scope_spans in resource_spans.scope_spans:
                for span in scope_spans.spans:
                    spans.append(
                        {
                            "name": span.name,
                            "kind": span.kind,
                            "trace_id": span.trace_id.hex(),
                            "span_id": span.span_id.hex(),
                            "parent_id": span.parent_span_id.hex(),
                            "attributes": {
                                item.key: any_value(item.value) for item in span.attributes
                            },
                        }
                    )
    return spans


@pytest.fixture
def stubs():
    openai_stub = Server(OpenAIStub)
    receiver = Server(OTLPReceiver)
    try:
        yield openai_stub, receiver
    finally:
        openai_stub.close()
        receiver.close()


def run_page(variant, stubs):
    openai_stub, receiver = stubs
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith(("FI_", "OTEL_", "OPENAI_"))
    }
    env.update(
        FI_API_KEY="synthetic-fi-api-key",
        FI_SECRET_KEY="synthetic-fi-secret-key",
        FI_BASE_URL=f"http://127.0.0.1:{receiver.port}",
        OPENAI_API_KEY="synthetic-openai-key",
        OPENAI_BASE_URL=f"http://127.0.0.1:{openai_stub.port}/v1",
        OPENAI_MODEL=CHAT_MODEL,
        OPENAI_EMBEDDING_MODEL=EMBEDDING_MODEL,
        ANONYMIZED_TELEMETRY="False",
        NO_PROXY="127.0.0.1,localhost",
        no_proxy="127.0.0.1,localhost",
    )
    result = subprocess.run(
        [sys.executable, "-I", str(RUNNER), variant],
        env=env,
        capture_output=True,
        text=True,
        timeout=600,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert STUB_ANSWER in result.stdout

    assert receiver.requests, "no spans were exported"
    for path, headers, _message in receiver.requests:
        assert path == "/tracer/v1/traces"
        assert headers["content-type"] == "application/x-protobuf"
    for path, headers, _body in openai_stub.requests:
        assert path in ("/v1/embeddings", "/v1/chat/completions")
        assert headers["authorization"] == "Bearer synthetic-openai-key"
        assert "x-api-key" not in headers
    return collect_spans(receiver)


def only(spans, name):
    matches = [span for span in spans if span["name"] == name]
    assert len(matches) == 1, (name, [span["name"] for span in spans])
    return matches[0]


def check_trace_shape(spans):
    """The question trace and the indexing trace, each under its app span."""
    assert len({span["trace_id"] for span in spans}) == 2, [
        (span["name"], span["trace_id"]) for span in spans
    ]

    root = only(spans, "answer-support-question")
    assert root["parent_id"] == ""
    assert root["attributes"]["gen_ai.span.kind"] == "CHAIN"
    question_trace = [span for span in spans if span["trace_id"] == root["trace_id"]]
    assert sorted(span["name"] for span in question_trace) == [
        "ChatCompletion",
        "CreateEmbeddingResponse",
        "answer-support-question",
        "chroma query",
    ]
    for span in question_trace:
        if span is not root:
            assert span["parent_id"] == root["span_id"], span["name"]

    index = only(spans, "index-support-articles")
    assert index["parent_id"] == ""
    index_trace = [span for span in spans if span["trace_id"] == index["trace_id"]]
    assert sorted(span["name"] for span in index_trace) == [
        "CreateEmbeddingResponse",
        "chroma add",
        "index-support-articles",
    ]
    for span in index_trace:
        if span is not index:
            assert span["parent_id"] == index["span_id"], span["name"]

    add = only(index_trace, "chroma add")["attributes"]
    assert add["db.vector.upsert.count"] == 5
    assert add["db.vector.upsert.dimensions"] == len(VOCABULARY) + 1
    assert add["db.vector.documents.count"] == 5
    assert add["db.vector.metadatas.count"] == 5

    query_span = only(question_trace, "chroma query")
    assert query_span["kind"] == ProtoSpan.SpanKind.SPAN_KIND_CLIENT
    query = query_span["attributes"]
    assert "gen_ai.span.kind" not in query
    assert query["db.system"] == "chroma"
    assert query["db.operation.name"] == "query"
    assert query["db.namespace"] == "support-articles"
    assert query["db.vector.collection.name"] == "support-articles"
    assert query["db.vector.query.top_k"] == 2
    assert query["db.vector.query.type"] == "embedding"
    assert query["db.vector.query.embedding_count"] == 1
    assert json.loads(query["db.vector.query.include"]) == ["documents", "distances"]
    assert query["db.vector.results.count"] == 2
    assert json.loads(query["db.vector.results.ids"]) == ["refund-timing", "returns-window"]
    assert len(json.loads(query["db.vector.results.scores"])) == 2

    chat = only(question_trace, "ChatCompletion")["attributes"]
    assert chat["gen_ai.span.kind"] == "LLM"
    assert chat["gen_ai.request.model"] == CHAT_MODEL
    assert chat["gen_ai.usage.input_tokens"] == CHAT_USAGE["prompt_tokens"]
    assert chat["gen_ai.usage.output_tokens"] == CHAT_USAGE["completion_tokens"]
    assert chat["gen_ai.usage.total_tokens"] == CHAT_USAGE["total_tokens"]

    for span in spans:
        if span["name"] == "CreateEmbeddingResponse":
            attributes = span["attributes"]
            assert attributes["gen_ai.span.kind"] == "EMBEDDING"
            assert attributes["gen_ai.usage.input_tokens"] > 0
            assert attributes["gen_ai.usage.total_tokens"] > 0

    return root, chat


def all_values(spans):
    return [
        (span["name"], key, json.dumps(value))
        for span in spans
        for key, value in span["attributes"].items()
    ]


def test_default_run_puts_retrieval_and_generation_in_one_trace(stubs):
    spans = run_page("default", stubs)
    root, chat = check_trace_shape(spans)

    assert "headphones" in root["attributes"]["input.value"]
    assert root["attributes"]["output.value"] == STUB_ANSWER
    # Without TraceConfig, the retrieved article text is in the chat prompt.
    assert "prepaid return label" in chat["gen_ai.input.messages"]
    values = " ".join(value for _name, _key, value in all_values(spans))
    for phrase in PRIVATE_TEXT:
        assert phrase in values, phrase


def test_trace_config_keeps_article_text_out_of_every_span(stubs):
    spans = run_page("private", stubs)
    root, chat = check_trace_shape(spans)

    for name, key, value in all_values(spans):
        for phrase in PRIVATE_TEXT:
            assert phrase not in value, (name, key, phrase)

    assert root["attributes"]["input.value"] == REDACTED
    assert root["attributes"]["output.value"] == STUB_ANSWER
    assert chat["input.value"] == REDACTED
    assert not [key for key in chat if key.startswith("gen_ai.input.messages")]
    embedding_text = [
        value
        for span in spans
        if span["name"] == "CreateEmbeddingResponse"
        for key, value in span["attributes"].items()
        if key.endswith(".embedding.text")
    ]
    assert embedding_text and set(embedding_text) == {REDACTED}


def test_page_pins_match_tested_packages():
    page = PAGE.read_text(encoding="utf-8")
    for pin in (
        "traceAI-chromadb==0.2.0",
        "traceAI-openai==0.1.16",
        "fi-instrumentation-otel==1.5.2",
    ):
        assert f'"{pin}"' in page, pin
        assert pin in (HERE / "requirements.txt").read_text(encoding="utf-8"), pin
    assert "/docs/cookbook/quickstart/rag-retrieval-tracing" in NAVIGATION.read_text(
        encoding="utf-8"
    )
