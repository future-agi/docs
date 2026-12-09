"""Everything that differs between the OpenAI-compatible provider examples.

The tests, the stand-in and migration_app.py are the same in every provider folder; only this file
changes. Values are taken from the docs page and from the traceAI release named in the page.
"""

SLUG = "vllm"  # src/pages/docs/integrations/providers/<SLUG>.mdx
# The default base URL written in the page's Python recipe.
BASE_URL = "http://localhost:8000/v1"
# How the tests reach the local stand-in without editing the host:
#   "proxy": the recipe's https URL becomes http://<same host>, and HTTP_PROXY points at the
#            stand-in, so traceAI sees the real host while no request leaves the machine.
#   "env":   the recipe reads its base URL from BASE_URL_ENV; the test points it at the stand-in.
# A vLLM server is your own, so the recipe reads VLLM_BASE_URL and the stand-in plays the server.
ROUTE = "env"
BASE_URL_ENV = "VLLM_BASE_URL"
# gen_ai.provider.name the recipe sets with set_client_provider.
PROVIDER_LABEL = "vllm"
# No public host: the recipe talks to a server you run.
CONNECT_TARGET = None
KEY_ENV = "VLLM_API_KEY"
MODEL_ENV = "VLLM_MODEL"
# The provider-specific instrumentor the page's migration section covers.
LEGACY_PACKAGE = "traceAI-vllm"
LEGACY_MODULE = "traceai_vllm"
LEGACY_CLASS = "VLLMInstrumentor"
# Whether the recipe labels its client with traceai_openai.set_client_provider.
SET_CLIENT_PROVIDER = True


def legacy_kwargs(stand_in_hostport):
    """VLLMInstrumentor matches clients by base-URL substring (default "localhost:8000")."""
    return {"vllm_base_urls": [stand_in_hostport]}
