"""The migration section of the docs page: one span per call with both instrumentors enabled.

The migration CI leg installs the page's main install line plus its migration install line (the
pinned traceAI-openai and provider-specific package), then runs this file with loopback networking
only. A legacy-only control run shows the provider-specific instrumentor does trace this setup, so
the single-span assertions can fail."""
import importlib.metadata

import pytest

from conftest import ROOT, SHARED_SCOPE, base_env, case, migration_pins, run_python, stand_in_requests, stand_in_route


def run_mode(mode, stub, collector, tmp_path):
    base_url, extra = stand_in_route(stub)
    env = base_env(collector)
    env.update(extra)
    env.update({"APP_BASE_URL": base_url, "FI_PROJECT_NAME": f"{case.SLUG}-migration", "STAND_IN_HOSTPORT": stub.hostport})
    result = run_python([str(ROOT / "migration_app.py"), mode], env, tmp_path, isolated=False)
    assert result.returncode == 0, result.stderr[-2000:]
    assert f"RESULT echo: migration check {mode}" in result.stdout
    assert len(stand_in_requests(stub)) == 1
    return collector.spans()


def by_scope(spans):
    out = {}
    for s in spans:
        out.setdefault(s["_scope"], []).append(s)
    return out


def test_installed_versions_are_the_migration_pins():
    for pin in migration_pins():
        name, version = pin.split("==")
        assert importlib.metadata.version(name) == version, pin


def test_control_the_provider_specific_instrumentor_traces_this_setup_on_its_own(stub, collector, tmp_path):
    scopes = by_scope(run_mode("legacy", stub, collector, tmp_path))
    assert len(scopes.get(case.LEGACY_MODULE, [])) == 1, scopes.keys()
    assert SHARED_SCOPE not in scopes


def test_shared_only_gives_one_span_with_the_provider_label(stub, collector, tmp_path):
    spans = run_mode("shared", stub, collector, tmp_path)
    (span,) = spans
    assert span["_scope"] == SHARED_SCOPE and span["name"] == "ChatCompletion"
    assert span["_attrs"]["gen_ai.provider.name"] == case.PROVIDER_LABEL


@pytest.mark.parametrize("mode", ["both", "both-legacy-first"])
def test_both_enabled_gives_one_span_owned_by_the_shared_instrumentor(mode, stub, collector, tmp_path):
    spans = run_mode(mode, stub, collector, tmp_path)
    assert len(spans) == 1, [(s["_scope"], s["name"]) for s in spans]
    (span,) = spans
    assert span["_scope"] == SHARED_SCOPE and span["name"] == "ChatCompletion"
    assert span["_attrs"]["gen_ai.provider.name"] == case.PROVIDER_LABEL
