"""The Python recipe on the docs page, run as written, against the local stand-in.

The documented-page CI leg installs only the page's pinned install line, then runs this file with
loopback networking only. The recipe's base URL keeps its real host: the test changes only the
scheme to http and routes the request to the stand-in through HTTP_PROXY (or, for a local server
recipe, sets the base-URL variable the recipe reads)."""
import importlib.metadata
import re

from conftest import (FI_API_KEY, FI_SECRET_KEY, MODEL, PROVIDER_KEY, SHARED_SCOPE, base_env, case, llm_spans,
                      page_pins, page_text, run_python, stand_in_requests, stand_in_route)


def snippet():
    blocks = re.findall(r"```python\n(.*?)```", page_text(), re.S)
    chosen = [b for b in blocks if case.BASE_URL in b and "chat.completions.create" in b]
    assert len(chosen) == 1, "the page must have exactly one runnable Python recipe"
    return chosen[0]


def project_name():
    (name,) = re.findall(r'project_name="([^"]+)"', snippet())
    return name


def run_snippet(code, env, tmp_path):
    script = tmp_path / "page_snippet.py"
    script.write_text(code)
    return run_python([str(script)], env, tmp_path)


def test_installed_versions_are_the_pages_pins():
    for pin in page_pins():
        name, version = pin.split("==")
        assert importlib.metadata.version(name) == version, pin


def test_the_recipe_runs_and_exports_one_shared_span_with_the_provider_label(stub, collector, tmp_path):
    base_url, extra = stand_in_route(stub)
    code = snippet().replace(case.BASE_URL, base_url) if case.ROUTE == "proxy" else snippet()
    env = base_env(collector)
    env.update(extra)
    result = run_snippet(code, env, tmp_path)
    assert result.returncode == 0, result.stderr[-2000:]
    assert "echo: " in result.stdout

    (request,) = stand_in_requests(stub)
    assert request["path"].endswith("/chat/completions")
    assert request["authorization"] == f"Bearer {PROVIDER_KEY}"
    assert request["body"]["model"] == MODEL
    if case.ROUTE == "proxy":
        assert request["proxied"] and request["host"] == case.BASE_URL.split("/")[2]

    (span,) = llm_spans(collector)
    assert span["_scope"] == SHARED_SCOPE
    assert span["name"] == "ChatCompletion"
    assert span.get("status", {}).get("code") in (None, "STATUS_CODE_OK", "STATUS_CODE_UNSET")
    attrs = span["_attrs"]
    assert attrs["gen_ai.provider.name"] == case.PROVIDER_LABEL
    assert attrs["gen_ai.request.model"] == MODEL
    assert int(attrs["gen_ai.usage.total_tokens"]) > 0
    assert span["_resource"]["project_name"] == project_name()
    assert span["_resource"]["project_type"] == "observe"


def test_the_recipe_as_written_dials_the_documented_host(collector, probe, tmp_path):
    if case.CONNECT_TARGET is None:  # local-server recipe: there is no public host to dial
        assert case.ROUTE == "env"
        return
    env = base_env(collector)
    env["HTTPS_PROXY"] = env["https_proxy"] = probe.url
    result = run_snippet(snippet(), env, tmp_path)
    assert result.returncode != 0  # the probe refuses the tunnel, so the request fails
    assert {p["target"] for p in probe.seen} == {case.CONNECT_TARGET}
    assert {p["method"] for p in probe.seen} == {"CONNECT"}
    (span,) = llm_spans(collector)
    assert span["status"]["code"] == "STATUS_CODE_ERROR"


def test_keys_go_only_where_they_belong(stub, collector, tmp_path):
    base_url, extra = stand_in_route(stub)
    code = snippet().replace(case.BASE_URL, base_url) if case.ROUTE == "proxy" else snippet()
    env = base_env(collector)
    env.update(extra)
    assert run_snippet(code, env, tmp_path).returncode == 0
    blob = repr(stand_in_requests(stub))
    assert FI_API_KEY not in blob and FI_SECRET_KEY not in blob
    assert collector.exports
    for export in collector.exports:
        assert export["headers"]["x-api-key"] == FI_API_KEY
        assert export["headers"]["x-secret-key"] == FI_SECRET_KEY
        assert PROVIDER_KEY.encode() not in export["body"]


def test_the_page_uses_placeholders_and_the_house_style():
    text = page_text()
    assert chr(0x2014) not in text, "the docs style guide forbids em dashes"
    assert f'{case.KEY_ENV}="YOUR_' in text
    assert not re.search(r"sk[-_][A-Za-z0-9]{16,}", text)
    assert "stand-in" not in text.lower()
    assert "OpenAIInstrumentor().instrument(tracer_provider=trace_provider)" in snippet()
    assert "trace_provider.force_flush()" in snippet() and "trace_provider.shutdown()" in snippet()
    for setting in ("hide_inputs=True", "hide_outputs=True", "hide_llm_invocation_parameters=True", "hide_error_details=True"):
        assert setting in text
    assert f"`{case.PROVIDER_LABEL}`" in text
    assert case.LEGACY_CLASS in text
