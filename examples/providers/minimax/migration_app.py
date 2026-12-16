#!/usr/bin/env python3
"""One chat completion with the shared and/or the provider-specific instrumentor enabled.

    python migration_app.py shared|legacy|both|both-legacy-first

This is the migration state the docs page describes: an application that still enables the
provider-specific instrumentor (case.LEGACY_CLASS) while it adds traceAI-openai's OpenAIInstrumentor.
Run it in a fresh process per mode. Environment:

  APP_BASE_URL       base URL for the OpenAI client
  <case.KEY_ENV>     provider API key (goes to the OpenAI client only)
  <case.MODEL_ENV>   model id
  STAND_IN_HOSTPORT  host:port of the local server (used only by case.legacy_kwargs)
  FI_API_KEY, FI_SECRET_KEY, FI_BASE_URL, FI_PROJECT_NAME   Future AGI tracing
"""
import importlib
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import case  # noqa: E402
from fi_instrumentation import register  # noqa: E402
from fi_instrumentation.fi_types import ProjectType  # noqa: E402
from openai import OpenAI  # noqa: E402


def main(mode):
    trace_provider = register(project_type=ProjectType.OBSERVE, project_name=os.environ["FI_PROJECT_NAME"])

    def shared():
        from traceai_openai import OpenAIInstrumentor

        OpenAIInstrumentor().instrument(tracer_provider=trace_provider)

    def legacy():
        module = importlib.import_module(case.LEGACY_MODULE)
        instrumentor = getattr(module, case.LEGACY_CLASS)(**case.legacy_kwargs(os.environ.get("STAND_IN_HOSTPORT", "")))
        instrumentor.instrument(tracer_provider=trace_provider)

    steps = {
        "shared": [shared],
        "legacy": [legacy],
        "both": [shared, legacy],
        "both-legacy-first": [legacy, shared],
    }[mode]
    for step in steps:
        step()

    try:
        with OpenAI(api_key=os.environ[case.KEY_ENV], base_url=os.environ["APP_BASE_URL"]) as client:
            if case.SET_CLIENT_PROVIDER and mode != "legacy":
                from traceai_openai import set_client_provider

                set_client_provider(client, provider=case.PROVIDER_LABEL)
            response = client.chat.completions.create(
                model=os.environ[case.MODEL_ENV],
                messages=[{"role": "user", "content": f"migration check {mode}"}],
            )
            print(f"RESULT {response.choices[0].message.content}")
    finally:
        trace_provider.force_flush()
        trace_provider.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1]))
